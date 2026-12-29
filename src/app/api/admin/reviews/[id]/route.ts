import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { deleteGuestReview, updateGuestReview } from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: { isPublished?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.isPublished !== "boolean") {
    return NextResponse.json({ error: "invalid_is_published" }, { status: 400 });
  }

  try {
    const updated = await updateGuestReview(id, {
      isPublished: body.isPublished,
    });
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    revalidateTag("reviews", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ review: updated });
  } catch (error) {
    console.error("Failed to update guest review:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}

export async function DELETE(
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
    const ok = await deleteGuestReview(id);
    if (!ok) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    revalidateTag("reviews", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete guest review:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
