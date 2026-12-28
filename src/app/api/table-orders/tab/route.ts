import { NextResponse } from "next/server";
import { computeServiceCharge } from "@/lib/menu-helpers";
import {
  getRawSettings,
  getTableByToken,
  listActiveUnpaidOrdersForTable,
} from "@/lib/store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qrToken = searchParams.get("token")?.trim() ?? "";
  const pin = searchParams.get("pin")?.trim() ?? "";

  if (!qrToken) {
    return NextResponse.json({ error: "missing_token" }, { status: 400 });
  }

  const table = await getTableByToken(qrToken);
  if (!table || !table.isActive) {
    return NextResponse.json({ error: "table_not_found" }, { status: 404 });
  }

  if (table.tablePin && pin !== table.tablePin) {
    return NextResponse.json({ pinRequired: true, orders: [] });
  }

  const [orders, settings] = await Promise.all([
    listActiveUnpaidOrdersForTable(table.id),
    getRawSettings(),
  ]);

  const subtotal = orders.reduce((acc, o) => acc + Number(o.subtotalGel), 0);
  const feePct = orders[0]?.serviceChargePercent ?? settings.serviceChargePercent;
  const serviceFee = orders.reduce(
    (acc, o) => acc + Number(o.serviceChargeGel),
    0
  );
  const grandTotal = orders.reduce((acc, o) => acc + Number(o.totalGel), 0);
  const fallbackTotals = computeServiceCharge(subtotal, feePct);

  return NextResponse.json({
    pinRequired: false,
    orders,
    summary: {
      subtotalGel: subtotal.toFixed(2),
      serviceChargePercent: feePct,
      serviceChargeGel:
        orders.length > 0 ? serviceFee.toFixed(2) : fallbackTotals.serviceChargeGel,
      totalGel: grandTotal.toFixed(2),
    },
  });
}
