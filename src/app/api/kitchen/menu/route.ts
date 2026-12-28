import { NextResponse } from "next/server";
import { getKitchenSession } from "@/lib/admin-auth";
import { listMenuItems } from "@/lib/store";

export async function GET() {
  const session = await getKitchenSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { items } = await listMenuItems();
  return NextResponse.json({
    items: items.map((m) => ({
      id: m.id,
      nameEn: m.nameEn,
      nameKa: m.nameKa,
      category: m.category,
      station: m.station,
      isAvailable: m.isAvailable,
    })),
  });
}
