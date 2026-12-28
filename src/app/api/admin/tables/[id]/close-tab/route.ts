import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { closeTableTab } from "@/lib/store";

export async function POST(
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

  let body: { paymentMethod?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const paymentMethod = body.paymentMethod === "card" ? "card" : "cash";
  const count = await closeTableTab(id, paymentMethod);
  return NextResponse.json({ ok: true, closedOrders: count, paymentMethod });
}
