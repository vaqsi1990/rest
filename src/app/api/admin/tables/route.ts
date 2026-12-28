import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  createTable,
  DuplicateTableCodeError,
  getStorageMode,
  listTables,
} from "@/lib/store";

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const tables = await listTables();
  return NextResponse.json({ tables, storage: getStorageMode() });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const code =
    typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const seats = body.seats === undefined ? 4 : Number(body.seats);
  const isActive = body.isActive === undefined ? true : Boolean(body.isActive);
  const rawPin = typeof body.tablePin === "string" ? body.tablePin.trim() : "";
  if (rawPin && (rawPin.length < 4 || rawPin.length > 12)) {
    return NextResponse.json({ error: "invalid_pin" }, { status: 400 });
  }
  const tablePin = rawPin || null;

  if (
    code.length < 1 ||
    code.length > 30 ||
    name.length < 1 ||
    name.length > 80 ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 50
  ) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  try {
    const table = await createTable({ code, name, seats, tablePin, isActive });
    revalidateTag("tables", { expire: 0 });
    return NextResponse.json({ table }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateTableCodeError) {
      return NextResponse.json({ error: "duplicate_code" }, { status: 409 });
    }
    console.error("Failed to create table:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
