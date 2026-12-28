import { NextResponse } from "next/server";
import {
  createKitchenSessionCookie,
  verifyKitchenPassword,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (!password || !verifyKitchenPassword(password)) {
    return NextResponse.json({ error: "invalid_password" }, { status: 401 });
  }

  await createKitchenSessionCookie();
  return NextResponse.json({ ok: true });
}
