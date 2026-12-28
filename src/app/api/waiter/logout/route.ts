import { NextResponse } from "next/server";
import { clearWaiterSessionCookie } from "@/lib/admin-auth";

export async function POST() {
  await clearWaiterSessionCookie();
  return NextResponse.json({ ok: true });
}
