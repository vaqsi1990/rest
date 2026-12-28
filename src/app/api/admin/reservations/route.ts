import { NextResponse } from "next/server";
import { RESERVATION_STATUSES, type ReservationStatus } from "@/db/schema";
import { routing } from "@/i18n/routing";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  parseRequestedLines,
  resolveOrderLines,
} from "@/lib/resolve-order-items";
import {
  createReservation,
  getStorageMode,
  listMenuItems,
  listReservations,
} from "@/lib/store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const reservations = await listReservations();
  return NextResponse.json({ reservations, storage: getStorageMode() });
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

  const guestName =
    typeof body.guestName === "string" ? body.guestName.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const guests = Number(body.guests);
  const reservationDate =
    typeof body.reservationDate === "string"
      ? body.reservationDate.trim()
      : "";
  const notes =
    typeof body.notes === "string" && body.notes.trim().length > 0
      ? body.notes.trim().slice(0, 500)
      : null;
  const tableNumber =
    typeof body.tableNumber === "string" && body.tableNumber.trim().length > 0
      ? body.tableNumber.trim().slice(0, 30)
      : null;
  const internalNotes =
    typeof body.internalNotes === "string" &&
    body.internalNotes.trim().length > 0
      ? body.internalNotes.trim().slice(0, 1000)
      : null;
  const rawLocale = typeof body.locale === "string" ? body.locale : "ka";
  const locale = (routing.locales as readonly string[]).includes(rawLocale)
    ? rawLocale
    : routing.defaultLocale;
  const rawStatus =
    typeof body.status === "string" ? body.status : "confirmed";
  const status: ReservationStatus = (
    RESERVATION_STATUSES as readonly string[]
  ).includes(rawStatus)
    ? (rawStatus as ReservationStatus)
    : "confirmed";

  const requestedItems = parseRequestedLines(body.items, true);
  if (requestedItems === null) {
    return NextResponse.json({ error: "invalid_menu_items" }, { status: 400 });
  }

  if (
    guestName.length < 2 ||
    guestName.length > 120 ||
    email.length < 5 ||
    email.length > 160 ||
    !EMAIL_RE.test(email) ||
    phone.length < 5 ||
    phone.length > 40 ||
    !Number.isInteger(guests) ||
    guests < 1 ||
    guests > 100 ||
    reservationDate.length < 8 ||
    reservationDate.length > 30
  ) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  let lines: Extract<ReturnType<typeof resolveOrderLines>, { ok: true }>["lines"] = [];
  if (requestedItems.length > 0) {
    const { items: allItems } = await listMenuItems();
    const resolved = resolveOrderLines(requestedItems, allItems, false);
    if (!resolved.ok) {
      return NextResponse.json(resolved, { status: 400 });
    }
    lines = resolved.lines;
  }

  try {
    const reservation = await createReservation({
      guestName,
      email,
      phone,
      guests,
      reservationDate,
      notes,
      locale,
      status,
      tableNumber,
      internalNotes,
      items: lines,
    });
    return NextResponse.json({ reservation }, { status: 201 });
  } catch (error) {
    console.error("Failed to create admin reservation:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
