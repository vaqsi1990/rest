import { NextResponse } from "next/server";
import {
  createServingSessionCookie,
  verifyServingPassword,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  let body: { password?: unknown; staffName?: unknown };
  try {
    body = (await request.json()) as {
      password?: unknown;
      staffName?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const staffName =
    typeof body.staffName === "string" ? body.staffName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (staffName.length < 2 || staffName.length > 80) {
    return NextResponse.json(
      { error: "invalid_staff_name" },
      { status: 400 }
    );
  }

  if (!password || !verifyServingPassword(password)) {
    return NextResponse.json({ error: "invalid_password" }, { status: 401 });
  }

  await createServingSessionCookie(staffName);
  return NextResponse.json({ ok: true, staffName, role: "server" });
}
