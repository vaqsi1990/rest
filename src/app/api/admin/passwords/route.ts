import { NextResponse } from "next/server";
import {
  createAdminSessionCookie,
  hashPassword,
  requireAdminApi,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import {
  deleteSessionsByRole,
  updateStaffPasswordHash,
} from "@/lib/store";

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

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
  if (
    !currentAdminPassword ||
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
    typeof body.newAdminPassword === "string"
      ? body.newAdminPassword.trim()
      : "";
  const newKitchen =
    typeof body.newKitchenPassword === "string"
      ? body.newKitchenPassword.trim()
      : "";

  if (!newAdmin && !newKitchen) {
    return NextResponse.json(
      {
        error: "nothing_to_update",
        message: "Enter a new admin or kitchen password.",
      },
      { status: 400 }
    );
  }

  if (newAdmin && newAdmin.length < 6) {
    return NextResponse.json(
      {
        error: "admin_password_too_short",
        message: "Admin password must be at least 6 characters.",
      },
      { status: 400 }
    );
  }

  if (newKitchen && newKitchen.length < 4) {
    return NextResponse.json(
      {
        error: "kitchen_password_too_short",
        message: "Kitchen password must be at least 4 characters.",
      },
      { status: 400 }
    );
  }

  if (newAdmin) {
    await updateStaffPasswordHash("admin", hashPassword(newAdmin));
    // Revoke all old admin sessions, then keep this admin signed in
    await deleteSessionsByRole("admin");
    await createAdminSessionCookie("Administrator");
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
}
