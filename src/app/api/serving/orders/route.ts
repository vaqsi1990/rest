import { NextResponse } from "next/server";
import { getServingSession } from "@/lib/admin-auth";
import { getStorageMode, listTableOrders } from "@/lib/store";

export async function GET() {
  const session = await getServingSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const orders = await listTableOrders();
  return NextResponse.json({
    orders,
    staff: session,
    storage: getStorageMode(),
  });
}
