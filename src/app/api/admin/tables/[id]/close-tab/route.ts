import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { closeTableTabAtomic, NoUnpaidOrdersError } from "@/lib/store";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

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
  try {
    const result = await closeTableTabAtomic(id, paymentMethod, {
      actorName: session.staffName,
      actorRole: "admin",
    });
    return NextResponse.json({
      ok: true,
      closedOrders: result.count,
      totalGel: result.totalGel,
      paymentMethod,
    });
  } catch (error) {
    if (error instanceof NoUnpaidOrdersError) {
      return NextResponse.json({
        ok: true,
        closedOrders: 0,
        paymentMethod,
      });
    }
    console.error("Failed to close table tab:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
