import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { getRestaurantDateYMD } from "@/lib/menu-helpers";
import {
  listActiveWaiterOrders,
  listServiceRequests,
  listTables,
  listUpcomingReservations,
} from "@/lib/store";
import { computeWaiterTablesSummary } from "@/lib/waiter-helpers";

export async function GET() {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const todayYmd = getRestaurantDateYMD(now) ?? now.toISOString().slice(0, 10);

  const [tables, orders, serviceRequests, reservations] = await Promise.all([
    listTables(),
    listActiveWaiterOrders(),
    listServiceRequests(),
    listUpcomingReservations(todayYmd, 150),
  ]);
  const summaries = computeWaiterTablesSummary(
    tables,
    orders,
    serviceRequests,
    reservations,
    now
  );

  return NextResponse.json(
    { tables: summaries },
    { headers: { "Cache-Control": "private, no-cache" } }
  );
}
