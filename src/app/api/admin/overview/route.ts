import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getSettings,
  getStorageMode,
  listMenuItems,
  listReservations,
  listTableOrders,
  listTables,
} from "@/lib/store";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const [{ items: menuItems }, reservations, tables, orders, settings] =
    await Promise.all([
      listMenuItems(),
      listReservations(),
      listTables(),
      listTableOrders(),
      getSettings(),
    ]);

  return NextResponse.json({
    storage: getStorageMode(),
    menuItems,
    reservations,
    tables,
    orders,
    settings,
  });
}
