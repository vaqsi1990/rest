import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getStorageMode, listTableOrders } from "@/lib/store";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const orders = await listTableOrders();
  return NextResponse.json({ orders, storage: getStorageMode() });
}
