import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getSettings, getStorageMode, updateSettings } from "@/lib/store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const settings = await getSettings();
  return NextResponse.json({ settings, storage: getStorageMode() });
}

export async function PATCH(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};

  for (const field of [
    "restaurantName",
    "phone",
    "addressEn",
    "addressKa",
    "addressRu",
    "hoursEn",
    "hoursKa",
    "hoursRu",
  ] as const) {
    if (body[field] !== undefined) {
      const val = typeof body[field] === "string" ? body[field].trim() : "";
      if (!val) {
        return NextResponse.json(
          { error: `invalid_${field}` },
          { status: 400 }
        );
      }
      patch[field] = val;
    }
  }

  if (body.email !== undefined) {
    const val =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(val) || val.length > 160) {
      return NextResponse.json({ error: "invalid_email" }, { status: 400 });
    }
    patch.email = val;
  }

  if (body.maxPartySize !== undefined) {
    const n = Number(body.maxPartySize);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      return NextResponse.json(
        { error: "invalid_max_party_size" },
        { status: 400 }
      );
    }
    patch.maxPartySize = n;
  }

  if (body.reservationsOpen !== undefined) {
    patch.reservationsOpen = Boolean(body.reservationsOpen);
  }

  try {
    const settings = await updateSettings(patch);
    revalidateTag("settings", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Failed to update settings:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
