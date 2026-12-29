import { NextResponse } from "next/server";
import {
  createAdminSessionCookie,
  getAdminSession,
  hashPassword,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { deleteSessionsByRole, updateStaffPasswordHash } from "@/lib/store";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    currentAdminPassword?: unknown;
    newAdminPassword?: unknown;
    newKitchenPassword?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const currentAdminPassword =
    typeof body.currentAdminPassword === "string"
      ? body.currentAdminPassword
      : "";
  const rl = await checkRateLimit(
    `admin-pw-change:${getClientIp(request)}`,
    10,
    15 * 60 * 1000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  if (
    !currentAdminPassword ||
    currentAdminPassword.length > 128 ||
    !(await verifyAdminPassword(currentAdminPassword))
  ) {
    return NextResponse.json(
      {
        error: "invalid_current_password",
        message: "Current admin password is incorrect.",
      },
      { status: 401 }
    );
  }

  const newAdmin =
    typeof body.newAdminPassword === "string" ? body.newAdminPassword : "";
  const newKitchen =
    typeof body.newKitchenPassword === "string" ? body.newKitchenPassword : "";

  if (!newAdmin && !newKitchen) {
    return NextResponse.json(
      {
        error: "nothing_to_update",
        message: "Enter a new admin or kitchen password.",
      },
      { status: 400 }
    );
  }

  if (newAdmin && (newAdmin.length < 6 || newAdmin.length > 128)) {
    return NextResponse.json(
      {
        error: "invalid_admin_password",
        message: "Admin password must be 6–128 characters.",
      },
      { status: 400 }
    );
  }

  if (newKitchen && (newKitchen.length < 4 || newKitchen.length > 128)) {
    return NextResponse.json(
      {
        error: "invalid_kitchen_password",
        message: "Kitchen password must be 4–128 characters.",
      },
      { status: 400 }
    );
  }

  try {
    if (newAdmin) {
      await updateStaffPasswordHash("admin", hashPassword(newAdmin));
      // Revoke all old admin sessions, then keep this admin signed in with their own staffName
      await deleteSessionsByRole("admin");
      await createAdminSessionCookie(session.staffName);
    }
    if (newKitchen) {
      await updateStaffPasswordHash("kitchen", hashPassword(newKitchen));
      // Immediately force all kitchen devices to re-authenticate
      await deleteSessionsByRole("kitchen");
    }

    return NextResponse.json({
      ok: true,
      updatedAdmin: Boolean(newAdmin),
      updatedKitchen: Boolean(newKitchen),
    });
  } catch (error) {
    console.error("Failed to update staff passwords:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
