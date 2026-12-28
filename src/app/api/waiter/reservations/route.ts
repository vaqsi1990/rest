import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { listReservations } from "@/lib/store";
import { isUpcomingOrTodayReservation } from "@/lib/waiter-helpers";

export async function GET() {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const all = await listReservations(150);
  const now = new Date();
  const reservations = all.filter((r) =>
    isUpcomingOrTodayReservation(r.reservationDate, now)
  );
  return NextResponse.json(
    { reservations },
    { headers: { "Cache-Control": "no-cache" } }
  );
}
