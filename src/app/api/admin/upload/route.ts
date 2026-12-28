import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { UTApi } from "uploadthing/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { saveMediaAsset } from "@/lib/store";

const MAX_BYTES_DB = 1.5 * 1024 * 1024; // 1.5 MB fallback for Postgres media_assets
const MAX_BYTES_UPLOADTHING = 4 * 1024 * 1024; // 4 MB when UploadThing is configured

function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "missing_file" }, { status: 400 });
  }

  const useUploadThing = Boolean(process.env.UPLOADTHING_TOKEN?.trim());
  const maxBytes = useUploadThing ? MAX_BYTES_UPLOADTHING : MAX_BYTES_DB;
  if (file.size <= 0 || file.size > maxBytes) {
    return NextResponse.json(
      {
        error: "file_too_large",
        message: useUploadThing
          ? "Image must be 4 MB or smaller."
          : "Image must be 1.5 MB or smaller.",
      },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const detectedMime = detectImageMime(buffer);
    if (!detectedMime) {
      return NextResponse.json(
        {
          error: "invalid_type",
          message: "Only valid JPEG, PNG, and WebP images are allowed.",
        },
        { status: 400 }
      );
    }

    if (process.env.UPLOADTHING_TOKEN?.trim()) {
      const ext =
        detectedMime === "image/png"
          ? "png"
          : detectedMime === "image/webp"
            ? "webp"
            : "jpg";
      const utapi = new UTApi();
      const utFile = new File([buffer], `dish-${randomUUID()}.${ext}`, {
        type: detectedMime,
      });
      const uploaded = await utapi.uploadFiles(utFile);
      if (uploaded.error || !uploaded.data) {
        console.error("UploadThing upload failed:", uploaded.error);
        return NextResponse.json({ error: "upload_failed" }, { status: 500 });
      }
      return NextResponse.json(
        { url: uploaded.data.ufsUrl || uploaded.data.url },
        { status: 201 }
      );
    }

    const id = randomUUID();
    await saveMediaAsset({
      id,
      mimeType: detectedMime,
      dataBase64: buffer.toString("base64"),
    });

    return NextResponse.json({ url: `/api/media/${id}` }, { status: 201 });
  } catch (error) {
    console.error("Upload failed:", error);
    return NextResponse.json({ error: "upload_failed" }, { status: 500 });
  }
}
