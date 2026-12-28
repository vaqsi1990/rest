import { NextResponse } from "next/server";
import { clearServingSessionCookie } from "@/lib/admin-auth";

export async function POST() {
  await clearServingSessionCookie();
  return NextResponse.json({ ok: true });
}
