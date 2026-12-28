import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getSettings,
  getStorageMode,
  listMenuItems,
  listReservations,
} from "@/lib/store";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const [{ items: menuItems }, reservations, settings] = await Promise.all([
    listMenuItems(),
    listReservations(),
    getSettings(),
  ]);

  return NextResponse.json({
    storage: getStorageMode(),
    menuItems,
    reservations,
    settings,
  });
}
