import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { regenerateTableQr } from "@/lib/store";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  try {
    const table = await regenerateTableQr(id);
    if (!table) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateTag("tables", { expire: 0 });
    return NextResponse.json({ table });
  } catch (error) {
    console.error("Failed to regenerate table QR:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
