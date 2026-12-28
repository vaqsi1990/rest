import { NextResponse } from "next/server";
import { getPublicSettings, loadTableByToken } from "@/lib/menu";
import { computeServiceCharge } from "@/lib/menu-helpers";
import {
  checkRateLimit,
  getClientIp,
  isRateLimitBlocked,
} from "@/lib/rate-limit";
import {
  getTableTabVersionTag,
  listActiveUnpaidOrdersForTable,
} from "@/lib/store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const qrToken = searchParams.get("token")?.trim() ?? "";
  const pin = request.headers.get("x-table-pin")?.trim() ?? "";

  if (!qrToken) {
    return NextResponse.json({ error: "missing_token" }, { status: 400 });
  }

  const table = await loadTableByToken(qrToken);
  if (!table || !table.isActive) {
    return NextResponse.json({ error: "table_not_found" }, { status: 404 });
  }

  if (table.tablePin) {
    if (!pin) {
      return NextResponse.json({ pinRequired: true, orders: [] });
    }
    const pinKey = `table-pin:${getClientIp(request)}:${table.id}`;
    if (await isRateLimitBlocked(pinKey, 10, 15 * 60 * 1000)) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    if (pin !== table.tablePin) {
      const rl = await checkRateLimit(pinKey, 10, 15 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
          { status: 429 }
        );
      }
      return NextResponse.json({ pinRequired: true, orders: [] });
    }
  }

  const etag = await getTableTabVersionTag(table.id);
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "no-cache",
      },
    });
  }

  const orders = await listActiveUnpaidOrdersForTable(table.id);
  const feePct =
    orders.length > 0
      ? orders[0].serviceChargePercent
      : (await getPublicSettings()).serviceChargePercent;

  const subtotal = orders.reduce((acc, o) => acc + Number(o.subtotalGel), 0);
  const serviceFee = orders.reduce(
    (acc, o) => acc + Number(o.serviceChargeGel),
    0
  );
  const grandTotal = orders.reduce((acc, o) => acc + Number(o.totalGel), 0);
  const fallbackTotals = computeServiceCharge(subtotal, feePct);

  return NextResponse.json(
    {
      pinRequired: false,
      orders,
      summary: {
        subtotalGel: subtotal.toFixed(2),
        serviceChargePercent: feePct,
        serviceChargeGel:
          orders.length > 0
            ? serviceFee.toFixed(2)
            : fallbackTotals.serviceChargeGel,
        totalGel: grandTotal.toFixed(2),
      },
    },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "no-cache",
      },
    }
  );
}
