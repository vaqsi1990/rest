import { NextResponse } from "next/server";
import { hashPassword, requireAdminApi } from "@/lib/admin-auth";
import {
  createWaiterAccount,
  DuplicateWaiterUsernameError,
  listWaiterAccounts,
} from "@/lib/store";

const USERNAME_RE = /^[a-z0-9._-]{2,40}$/;

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const waiters = await listWaiterAccounts();
  return NextResponse.json({ waiters });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: {
    username?: unknown;
    fullName?: unknown;
    password?: unknown;
    isActive?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const username =
    typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const fullName =
    typeof body.fullName === "string" ? body.fullName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);

  if (!USERNAME_RE.test(username)) {
    return NextResponse.json(
      {
        error: "invalid_username",
        message: "Username must be 2–40 chars (a–z, 0–9, ., _, -).",
      },
      { status: 400 }
    );
  }
  if (fullName.length < 2 || fullName.length > 80) {
    return NextResponse.json(
      { error: "invalid_name", message: "Full name must be 2–80 characters." },
      { status: 400 }
    );
  }
  if (password.length < 4 || password.length > 128) {
    return NextResponse.json(
      {
        error: "invalid_password",
        message: "Password must be at least 4 characters.",
      },
      { status: 400 }
    );
  }

  try {
    const waiter = await createWaiterAccount({
      username,
      fullName,
      passwordHash: hashPassword(password),
      isActive,
    });
    return NextResponse.json({ waiter }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateWaiterUsernameError) {
      return NextResponse.json(
        { error: "duplicate_username", message: error.message },
        { status: 409 }
      );
    }
    console.error("Failed to create waiter account:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
