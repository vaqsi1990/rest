import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import {
  createReservation,
  getSettings,
  listMenuItems,
  type ReservationItemInput,
} from "@/lib/store";

type ReservationPayload = {
  guestName?: unknown;
  email?: unknown;
  phone?: unknown;
  guests?: unknown;
  reservationDate?: unknown;
  notes?: unknown;
  locale?: unknown;
  items?: unknown;
};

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
    const nextQty = Math.min(20, (merged.get(menuItemId) ?? 0) + quantity);
    merged.set(menuItemId, nextQty);
  }

  return Array.from(merged.entries()).map(([menuItemId, quantity]) => ({
    menuItemId,
    quantity,
  }));
}

export async function POST(request: Request) {
  let body: ReservationPayload;
  try {
    body = (await request.json()) as ReservationPayload;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const settings = await getSettings();
  if (!settings.reservationsOpen) {
    return NextResponse.json(
      { error: "reservations_closed" },
      { status: 403 }
    );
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
  const rawLocale = typeof body.locale === "string" ? body.locale : "ka";
  const locale = (routing.locales as readonly string[]).includes(rawLocale)
    ? rawLocale
    : routing.defaultLocale;

  const requestedItems = parseRequestedItems(body.items);
  if (requestedItems === null) {
    return NextResponse.json({ error: "invalid_menu_items" }, { status: 400 });
  }

  const maxGuests = Math.min(50, Math.max(1, settings.maxPartySize));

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
    guests > maxGuests ||
    reservationDate.length < 8 ||
    reservationDate.length > 30
  ) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const resolvedItems: ReservationItemInput[] = [];
  if (requestedItems.length > 0) {
    try {
      const { items: allowedItems } = await listMenuItems({
        onlyAvailable: true,
        onlyPreorder: true,
      });
      const byId = new Map(allowedItems.map((item) => [item.id, item]));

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
    } catch (error) {
      console.error("Failed to validate menu items:", error);
      return NextResponse.json({ error: "database_error" }, { status: 500 });
    }
  }

  try {
    const created = await createReservation({
      guestName,
      email,
      phone,
      guests,
      reservationDate,
      notes,
      locale,
      status: "pending",
      items: resolvedItems,
    });

    return NextResponse.json({ ok: true, reservation: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to create reservation:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
