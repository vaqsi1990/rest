import { NextResponse } from "next/server";
import { loadTableByToken } from "@/lib/menu";
import {
  checkRateLimit,
  getClientIp,
  isRateLimitBlocked,
} from "@/lib/rate-limit";
import { getTableOrderByNumberAndToken } from "@/lib/store";

export async function GET(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const { searchParams } = new URL(request.url);
  const qrToken = searchParams.get("token")?.trim() ?? "";

  if (!orderNumber || !qrToken) {
    return NextResponse.json({ error: "missing_params" }, { status: 400 });
  }

  try {
    const table = await loadTableByToken(qrToken);
    if (!table || !table.isActive) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (table.tablePin) {
      const providedPin = request.headers.get("x-table-pin")?.trim() ?? "";
      if (!providedPin) {
        return NextResponse.json({ error: "invalid_pin" }, { status: 403 });
      }
      const pinKey = `table-pin:${getClientIp(request)}:${table.id}`;
      if (await isRateLimitBlocked(pinKey, 10, 15 * 60 * 1000)) {
        return NextResponse.json({ error: "rate_limited" }, { status: 429 });
      }
      if (providedPin !== table.tablePin) {
        const rl = await checkRateLimit(pinKey, 10, 15 * 60 * 1000);
        if (!rl.allowed) {
          return NextResponse.json(
            { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
            { status: 429 }
          );
        }
        return NextResponse.json({ error: "invalid_pin" }, { status: 403 });
      }
    }

    const order = await getTableOrderByNumberAndToken(orderNumber, qrToken);
    if (!order) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json(
      { order },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to fetch table order status:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
