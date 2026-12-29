import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { getPublicSettings, loadOrderMenuItems } from "@/lib/menu";

export async function GET() {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const [items, settings] = await Promise.all([
    loadOrderMenuItems(),
    getPublicSettings(),
  ]);

  return NextResponse.json(
    {
      items,
      serviceChargePercent: settings.serviceChargePercent,
    },
    { headers: { "Cache-Control": "private, no-cache" } }
  );
}
