import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getKitchenSession } from "@/lib/admin-auth";
import { updateMenuItem } from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getKitchenSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: { isAvailable?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.isAvailable !== "boolean") {
    return NextResponse.json({ error: "invalid_is_available" }, { status: 400 });
  }

  try {
    const updated = await updateMenuItem(id, {
      isAvailable: body.isAvailable,
    });
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    revalidateTag("menu", { expire: 0 });
    revalidatePath("/[locale]", "layout");

    return NextResponse.json({
      item: {
        id: updated.id,
        nameEn: updated.nameEn,
        nameKa: updated.nameKa,
        category: updated.category,
        station: updated.station,
        isAvailable: updated.isAvailable,
      },
    });
  } catch (error) {
    console.error("Failed to toggle menu availability:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
