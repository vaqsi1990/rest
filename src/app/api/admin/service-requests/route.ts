import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getServiceRequestsVersionTag,
  listServiceRequests,
} from "@/lib/store";

export async function GET(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const etag = await getServiceRequestsVersionTag();
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    });
  }

  const serviceRequests = await listServiceRequests();
  return NextResponse.json(
    { serviceRequests },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    }
  );
}
