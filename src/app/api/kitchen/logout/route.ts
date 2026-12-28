import { NextResponse } from "next/server";
import { clearKitchenSessionCookie } from "@/lib/admin-auth";

export async function POST() {
  await clearKitchenSessionCookie();
  return NextResponse.json({ ok: true });
}
