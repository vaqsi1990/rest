import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { getOrdersVersionTag, listTableOrders } from "@/lib/store";

export async function GET(request: Request) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const etag = await getOrdersVersionTag();
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": "no-cache" },
    });
  }

  const orders = await listTableOrders({ limit: 150, includeHistory: false });
  const readyOrders = orders
    .filter((o) => o.status === "READY")
    .sort((a, b) =>
      (a.readyAt ?? a.createdAt).localeCompare(b.readyAt ?? b.createdAt)
    );
  const activeOrders = orders.filter(
    (o) => o.status !== "SERVED" && o.status !== "CANCELLED"
  );

  return NextResponse.json(
    { readyOrders, activeOrders },
    { headers: { ETag: etag, "Cache-Control": "no-cache" } }
  );
}
