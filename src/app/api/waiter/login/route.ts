import { NextResponse } from "next/server";
import {
  createWaiterSessionCookie,
  verifyDummyPassword,
  verifyPasswordHash,
} from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getWaiterAccountByUsername } from "@/lib/store";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`waiter-login:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const username =
    typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!username || !password) {
    return NextResponse.json({ error: "missing_credentials" }, { status: 400 });
  }
  if (password.length > 128) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const userRl = await checkRateLimit(
    `waiter-login:user:${username.slice(0, 60)}`,
    10,
    15 * 60 * 1000
  );
  if (!userRl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: userRl.retryAfterSeconds },
      { status: 429 }
    );
  }

  const account = await getWaiterAccountByUsername(username);
  if (!account || !account.isActive) {
    verifyDummyPassword(password);
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  if (!verifyPasswordHash(password, account.passwordHash)) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  await createWaiterSessionCookie(account.id, account.fullName);
  return NextResponse.json({
    ok: true,
    waiter: {
      id: account.id,
      username: account.username,
      fullName: account.fullName,
    },
  });
}
