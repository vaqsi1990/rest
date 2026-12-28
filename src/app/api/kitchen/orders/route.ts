import { NextResponse } from "next/server";
import { getKitchenSession } from "@/lib/admin-auth";
import {
  getOrdersVersionTag,
  getStorageMode,
  listTableOrders,
} from "@/lib/store";

export async function GET(request: Request) {
  const session = await getKitchenSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const etag = await getOrdersVersionTag();
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "no-cache",
      },
    });
  }

  const orders = await listTableOrders({ limit: 80, includeHistory: false });
  return NextResponse.json(
    {
      orders,
      staff: session,
      storage: getStorageMode(),
    },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "no-cache",
      },
    }
  );
}
