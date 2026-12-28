import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  deleteTable,
  DuplicateTableCodeError,
  updateTable,
  type TableInput,
} from "@/lib/store";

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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const patch: Partial<TableInput> = {};

  if (body.code !== undefined) {
    const v =
      typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (v.length < 1 || v.length > 30) {
      return NextResponse.json({ error: "invalid_code" }, { status: 400 });
    }
    patch.code = v;
  }

  if (body.name !== undefined) {
    const v = typeof body.name === "string" ? body.name.trim() : "";
    if (v.length < 1 || v.length > 80) {
      return NextResponse.json({ error: "invalid_name" }, { status: 400 });
    }
    patch.name = v;
  }

  if (body.seats !== undefined) {
    const n = Number(body.seats);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      return NextResponse.json({ error: "invalid_seats" }, { status: 400 });
    }
    patch.seats = n;
  }

  if (body.tablePin !== undefined) {
    const v = typeof body.tablePin === "string" ? body.tablePin.trim() : "";
    if (v && (v.length < 4 || v.length > 12)) {
      return NextResponse.json({ error: "invalid_pin" }, { status: 400 });
    }
    patch.tablePin = v || null;
  }

  if (body.isActive !== undefined) {
    patch.isActive = Boolean(body.isActive);
  }

  try {
    const table = await updateTable(id, patch);
    if (!table) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateTag("tables", { expire: 0 });
    return NextResponse.json({ table });
  } catch (error) {
    if (error instanceof DuplicateTableCodeError) {
      return NextResponse.json({ error: "duplicate_code" }, { status: 409 });
    }
    console.error("Failed to update table:", error);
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
    const deleted = await deleteTable(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateTag("tables", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete table:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
