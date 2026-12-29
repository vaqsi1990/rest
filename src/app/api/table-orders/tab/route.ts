import { NextResponse } from "next/server";
import { verifyTablePin } from "@/lib/admin-auth";
import { getPublicSettings, loadTableByToken } from "@/lib/menu";
import { computeServiceCharge } from "@/lib/menu-helpers";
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

  try {
    const table = await loadTableByToken(qrToken);
    if (!table || !table.isActive) {
      return NextResponse.json({ error: "table_not_found" }, { status: 404 });
    }

    if (table.tablePin) {
      if (!pin) {
        return NextResponse.json(
          { pinRequired: true, orders: [] },
          { headers: { "Cache-Control": "private, no-cache", Vary: "x-table-pin" } }
        );
      }
      const pinCheck = await verifyTablePin(request, table, pin);
      if (!pinCheck.ok) {
        if (pinCheck.status === 429) {
          return NextResponse.json(
            {
              error: "rate_limited",
              ...(pinCheck.retryAfterSeconds
                ? { retryAfterSeconds: pinCheck.retryAfterSeconds }
                : {}),
            },
            { status: 429 }
          );
        }
        return NextResponse.json(
          { pinRequired: true, orders: [] },
          { headers: { "Cache-Control": "private, no-cache", Vary: "x-table-pin" } }
        );
      }
    }

    const etag = await getTableTabVersionTag(table.id);
    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "private, no-cache",
          Vary: "x-table-pin",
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
          "Cache-Control": "private, no-cache",
          Vary: "x-table-pin",
        },
      }
    );
  } catch (error) {
    console.error("Failed to fetch table tab:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
