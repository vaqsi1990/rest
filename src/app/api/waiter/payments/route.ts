import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import {
  AlreadyPaidError,
  CancelledOrderPaymentError,
  closeTableTabAtomic,
  getTableById,
  logWaiterActivity,
  markOrderPaidAtomic,
  NoUnpaidOrdersError,
  type PaymentMethod,
} from "@/lib/store";

export async function POST(request: Request) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    mode?: unknown;
    orderId?: unknown;
    tableId?: unknown;
    paymentMethod?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const rawMethod =
    typeof body.paymentMethod === "string"
      ? body.paymentMethod.trim().toLowerCase()
      : "";
  if (rawMethod !== "cash" && rawMethod !== "card") {
    return NextResponse.json(
      { error: "invalid_payment_method" },
      { status: 400 }
    );
  }
  const paymentMethod: PaymentMethod = rawMethod;
  const actor = {
    waiterId: session.waiterId,
    actorName: session.staffName,
    actorRole: "waiter" as const,
  };

  try {
    if (body.mode === "order") {
      const orderId = Number(body.orderId);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
      }
      const order = await markOrderPaidAtomic(orderId, paymentMethod, actor);
      if (!order) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }

      await logWaiterActivity({
        waiterId: session.waiterId,
        waiterName: session.staffName,
        actionType: "PAYMENT_RECORDED",
        tableCode: order.tableCode,
        reference: order.orderNumber,
        details: `${paymentMethod.toUpperCase()} · ${order.totalGel} ₾`,
      });

      return NextResponse.json({ ok: true, order });
    }

    if (body.mode === "table") {
      const tableId = Number(body.tableId);
      if (!Number.isInteger(tableId) || tableId <= 0) {
        return NextResponse.json({ error: "invalid_table_id" }, { status: 400 });
      }
      const table = await getTableById(tableId);
      if (!table) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      const result = await closeTableTabAtomic(tableId, paymentMethod, actor);

      await logWaiterActivity({
        waiterId: session.waiterId,
        waiterName: session.staffName,
        actionType: "TABLE_CLOSED",
        tableCode: result.tableCode,
        reference: `TABLE-${tableId}`,
        details: `Closed ${result.count} order(s) · ${paymentMethod.toUpperCase()} · ${result.totalGel} ₾`,
      });

      return NextResponse.json({ ok: true, ...result });
    }

    return NextResponse.json({ error: "invalid_mode" }, { status: 400 });
  } catch (error) {
    if (error instanceof CancelledOrderPaymentError) {
      return NextResponse.json(
        { error: "order_cancelled", message: error.message },
        { status: 400 }
      );
    }
    if (error instanceof AlreadyPaidError) {
      return NextResponse.json(
        { error: "already_paid", message: error.message },
        { status: 409 }
      );
    }
    if (error instanceof NoUnpaidOrdersError) {
      return NextResponse.json(
        { error: "no_unpaid_orders", message: error.message },
        { status: 409 }
      );
    }
    console.error("Failed to record waiter payment:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
