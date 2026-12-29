import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { getRestaurantDateYMD } from "@/lib/menu-helpers";
import { listUpcomingReservations } from "@/lib/store";

export async function GET() {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const todayYmd = getRestaurantDateYMD(now) ?? now.toISOString().slice(0, 10);
  const reservations = await listUpcomingReservations(todayYmd, 150);
  return NextResponse.json(
    { reservations },
    { headers: { "Cache-Control": "private, no-cache" } }
  );
}
