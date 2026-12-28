import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import {
  listReservations,
  listServiceRequests,
  listTableOrders,
  listTables,
} from "@/lib/store";
import {
  computeWaiterTablesSummary,
  isUpcomingOrTodayReservation,
} from "@/lib/waiter-helpers";

export async function GET() {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const [tables, orders, serviceRequests, allReservations] = await Promise.all([
    listTables(),
    listTableOrders({ limit: 150, includeHistory: false }),
    listServiceRequests(),
    listReservations(150),
  ]);
  const now = new Date();
  const reservations = allReservations.filter((r) =>
    isUpcomingOrTodayReservation(r.reservationDate, now)
  );
  const summaries = computeWaiterTablesSummary(
    tables,
    orders,
    serviceRequests,
    reservations,
    now
  );

  return NextResponse.json(
    { tables: summaries },
    { headers: { "Cache-Control": "no-cache" } }
  );
}
