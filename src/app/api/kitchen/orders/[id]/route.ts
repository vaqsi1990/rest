import { NextResponse } from "next/server";
import { ORDER_STATUSES, type OrderStatus } from "@/db/schema";
import { requireKitchenApi } from "@/lib/admin-auth";
import { updateTableOrderStatus } from "@/lib/store";

const KITCHEN_ALLOWED_STATUSES = ORDER_STATUSES;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireKitchenApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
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
    !(KITCHEN_ALLOWED_STATUSES as readonly string[]).includes(body.status)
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
    console.error("Failed to update kitchen order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
