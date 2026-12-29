import { NextResponse } from "next/server";
import { getMediaAsset } from "@/lib/store";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let asset;
  try {
    asset = await getMediaAsset(id);
  } catch (error) {
    console.error("Failed to load media asset:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
  if (!asset) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const binary = Buffer.from(asset.dataBase64, "base64");
  return new NextResponse(binary, {
    status: 200,
    headers: {
      "Content-Type": asset.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
