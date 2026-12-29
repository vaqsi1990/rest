import { NextResponse } from "next/server";
import {
  createKitchenSessionCookie,
  verifyKitchenPassword,
} from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`kitchen-login:${ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  let body: { password?: unknown; staffName?: unknown };
  try {
    body = (await request.json()) as {
      password?: unknown;
      staffName?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const rawName =
    typeof body.staffName === "string" ? body.staffName.trim() : "";
  const staffName = rawName.length > 0 ? rawName.slice(0, 80) : "Kitchen Staff";
  const password = typeof body.password === "string" ? body.password : "";

  if (rawName.length > 0 && rawName.length < 2) {
    return NextResponse.json(
      { error: "invalid_staff_name" },
      { status: 400 }
    );
  }

  if (!password || password.length > 128 || !(await verifyKitchenPassword(password))) {
    return NextResponse.json({ error: "invalid_password" }, { status: 401 });
  }

  await createKitchenSessionCookie(staffName);
  return NextResponse.json({ ok: true, staffName, role: "kitchen" });
}
