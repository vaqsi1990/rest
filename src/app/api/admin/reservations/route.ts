import { NextResponse } from "next/server";
import { RESERVATION_STATUSES, type ReservationStatus } from "@/db/schema";
import { routing } from "@/i18n/routing";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  createReservation,
  getStorageMode,
  listMenuItems,
  listReservations,
  type ReservationItemInput,
} from "@/lib/store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseRequestedItems(
  raw: unknown
): { menuItemId: number; quantity: number }[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 30) return null;

  const merged = new Map<number, number>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const obj = entry as { menuItemId?: unknown; quantity?: unknown };
    const menuItemId = Number(obj.menuItemId);
    const quantity = Number(obj.quantity);
    if (
      !Number.isInteger(menuItemId) ||
      menuItemId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 20
    ) {
      return null;
    }
    merged.set(menuItemId, Math.min(20, (merged.get(menuItemId) ?? 0) + quantity));
  }

  return Array.from(merged.entries()).map(([menuItemId, quantity]) => ({
    menuItemId,
    quantity,
  }));
}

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

  const requestedItems = parseRequestedItems(body.items);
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
    guests > 50 ||
    reservationDate.length < 8 ||
    reservationDate.length > 30
  ) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const resolvedItems: ReservationItemInput[] = [];
  if (requestedItems.length > 0) {
    const { items: allItems } = await listMenuItems();
    const byId = new Map(allItems.map((item) => [item.id, item]));
    for (const req of requestedItems) {
      const match = byId.get(req.menuItemId);
      if (!match) {
        return NextResponse.json(
          { error: "invalid_menu_items" },
          { status: 400 }
        );
      }
      resolvedItems.push({
        menuItemId: match.id,
        slug: match.slug,
        itemNameEn: match.nameEn,
        itemNameKa: match.nameKa,
        itemNameRu: match.nameRu,
        unitPriceGel: match.priceGel,
        quantity: req.quantity,
      });
    }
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
      items: resolvedItems,
    });
    return NextResponse.json({ reservation }, { status: 201 });
  } catch (error) {
    console.error("Failed to create admin reservation:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
