import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getOrdersVersionTag,
  getStorageMode,
  listTableOrders,
} from "@/lib/store";

export async function GET(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const etag = await getOrdersVersionTag();
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    });
  }

  const orders = await listTableOrders({ limit: 250, includeHistory: true });
  return NextResponse.json(
    { orders, storage: getStorageMode() },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    }
  );
}
