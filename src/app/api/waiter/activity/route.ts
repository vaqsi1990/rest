import { NextResponse } from "next/server";
import { getWaiterSession } from "@/lib/admin-auth";
import { listWaiterActivity } from "@/lib/store";

export async function GET() {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const activity = await listWaiterActivity(session.waiterId, 100);
  return NextResponse.json(
    { activity },
    { headers: { "Cache-Control": "private, no-cache" } }
  );
}
