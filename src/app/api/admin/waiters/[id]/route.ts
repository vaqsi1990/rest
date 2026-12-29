import { NextResponse } from "next/server";
import { hashPassword, requireAdminApi } from "@/lib/admin-auth";
import { deleteWaiterAccount, updateWaiterAccount } from "@/lib/store";

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: { fullName?: unknown; password?: unknown; isActive?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const patch: { fullName?: string; passwordHash?: string; isActive?: boolean } = {};
  if (body.fullName !== undefined) {
    const v = typeof body.fullName === "string" ? body.fullName.trim() : "";
    if (v.length < 2 || v.length > 80) {
      return NextResponse.json(
        { error: "invalid_name", message: "Full name must be 2–80 characters." },
        { status: 400 }
      );
    }
    patch.fullName = v;
  }
  if (body.password !== undefined && body.password !== "") {
    if (
      typeof body.password !== "string" ||
      body.password.length < 4 ||
      body.password.length > 128
    ) {
      return NextResponse.json(
        { error: "invalid_password", message: "Password must be at least 4 characters." },
        { status: 400 }
      );
    }
    patch.passwordHash = hashPassword(body.password);
  }
  if (body.isActive !== undefined) {
    patch.isActive = Boolean(body.isActive);
  }

  try {
    const waiter = await updateWaiterAccount(id, patch);
    if (!waiter) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ waiter });
  } catch (error) {
    console.error("Failed to update waiter account:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  try {
    const deleted = await deleteWaiterAccount(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete waiter account:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
