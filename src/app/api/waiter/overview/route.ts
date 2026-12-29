import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { getRestaurantDateYMD } from "@/lib/menu-helpers";
import {
  getWaiterBoardVersionTag,
  listActiveWaiterOrders,
  listServiceRequests,
  listTables,
  listUpcomingReservations,
  listWaiterActivity,
} from "@/lib/store";
import {
  computeWaiterOverviewStats,
  computeWaiterTablesSummary,
} from "@/lib/waiter-helpers";

export async function GET(request: Request) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const etag = await getWaiterBoardVersionTag(session.waiterId);
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": "private, no-cache" },
    });
  }

  const now = new Date();
  const todayYmd = getRestaurantDateYMD(now) ?? now.toISOString().slice(0, 10);

  const [tables, orders, serviceRequests, reservations, activity] =
    await Promise.all([
      listTables(),
      listActiveWaiterOrders(),
      listServiceRequests(),
      listUpcomingReservations(todayYmd, 150),
      listWaiterActivity(session.waiterId, 80),
    ]);

  const tableSummaries = computeWaiterTablesSummary(
    tables,
    orders,
    serviceRequests,
    reservations,
    now
  );
  const stats = computeWaiterOverviewStats(
    tableSummaries,
    orders,
    serviceRequests,
    reservations,
    now
  );
  const readyOrders = orders
    .filter((o) => o.status === "READY")
    .sort((a, b) =>
      (a.readyAt ?? a.createdAt).localeCompare(b.readyAt ?? b.createdAt)
    );
  const activeOrders = orders.filter(
    (o) => o.status !== "SERVED" && o.status !== "CANCELLED"
  );

  return NextResponse.json(
    {
      waiter: {
        id: session.waiterId,
        fullName: session.staffName,
        role: session.role,
      },
      stats,
      tables: tableSummaries,
      readyOrders,
      activeOrders,
      serviceRequests,
      reservations,
      activity,
    },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    }
  );
}
