import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { logWaiterActivity, updateTableInternalNote } from "@/lib/store";
import { sanitizeTableForWaiter } from "@/lib/waiter-helpers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: { internalNote?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const note =
    typeof body.internalNote === "string" &&
    body.internalNote.trim().length > 0
      ? body.internalNote.trim().slice(0, 500)
      : null;

  try {
    const updated = await updateTableInternalNote(id, note);
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    revalidateTag("tables", { expire: 0 });
    await logWaiterActivity({
      waiterId: session.waiterId,
      waiterName: session.staffName,
      actionType: "TABLE_NOTE_UPDATED",
      tableCode: updated.code,
      reference: `TABLE-${updated.id}`,
      details: note ?? "Cleared internal table note",
    });

    return NextResponse.json({ table: sanitizeTableForWaiter(updated) });
  } catch (error) {
    console.error("Failed to update table internal note:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
