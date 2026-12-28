import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getSettings,
  listGuestReviews,
  listMenuItems,
  listReservations,
  listServiceRequests,
  listTableOrders,
  listTables,
} from "@/lib/store";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const [
    { items: menuItems },
    reservations,
    tables,
    orders,
    serviceRequests,
    reviews,
    settings,
  ] = await Promise.all([
    listMenuItems(),
    listReservations(200),
    listTables(),
    listTableOrders({ limit: 250, includeHistory: true }),
    listServiceRequests(),
    listGuestReviews(false),
    getSettings(),
  ]);

  return NextResponse.json({
    menuItems,
    reservations,
    tables,
    orders,
    serviceRequests,
    reviews,
    settings,
  });
}
