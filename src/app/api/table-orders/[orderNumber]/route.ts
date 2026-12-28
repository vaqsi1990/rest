import { NextResponse } from "next/server";
import { getTableOrderByNumberAndToken } from "@/lib/store";

export async function GET(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const { searchParams } = new URL(request.url);
  const qrToken = searchParams.get("token")?.trim() ?? "";

  if (!orderNumber || !qrToken) {
    return NextResponse.json({ error: "missing_params" }, { status: 400 });
  }

  try {
    const order = await getTableOrderByNumberAndToken(orderNumber, qrToken);
    if (!order) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    console.error("Failed to fetch table order status:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
