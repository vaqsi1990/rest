import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getKitchenSession } from "@/lib/admin-auth";
import { emitOrderEvent } from "@/lib/order-events";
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

  const updated = await updateMenuItem(id, {
    isAvailable: Boolean(body.isAvailable),
  });
  if (!updated) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  revalidateTag("menu", { expire: 0 });
  revalidatePath("/[locale]", "layout");
  emitOrderEvent({ type: "menu_updated", status: updated.isAvailable ? "AVAILABLE" : "SOLD_OUT" });

  return NextResponse.json({
    item: {
      id: updated.id,
      nameEn: updated.nameEn,
      category: updated.category,
      station: updated.station,
      isAvailable: updated.isAvailable,
    },
  });
}
