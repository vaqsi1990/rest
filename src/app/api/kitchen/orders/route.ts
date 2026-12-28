import { NextResponse } from "next/server";
import { requireKitchenApi } from "@/lib/admin-auth";
import { getStorageMode, listTableOrders } from "@/lib/store";

export async function GET() {
  const denied = await requireKitchenApi();
  if (denied) return denied;

  const orders = await listTableOrders();
  return NextResponse.json({ orders, storage: getStorageMode() });
}
