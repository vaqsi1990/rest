import { NextResponse } from "next/server";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { deleteTableOrder, updateTableOrderStatus } from "@/lib/store";

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: { status?: unknown };
  try {
    body = (await request.json()) as { status?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (
    typeof body.status !== "string" ||
    !(ORDER_STATUSES as readonly string[]).includes(body.status)
  ) {
    return NextResponse.json({ error: "invalid_status" }, { status: 400 });
  }

  try {
    const order = await updateTableOrderStatus(id, body.status as OrderStatus);
    if (!order) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    console.error("Failed to update table order:", error);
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
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  try {
    const deleted = await deleteTableOrder(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete table order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
