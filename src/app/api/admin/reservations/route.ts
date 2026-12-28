import { NextResponse } from "next/server";
import { RESERVATION_STATUSES, type ReservationStatus } from "@/db/schema";
import { routing } from "@/i18n/routing";
import { requireAdminApi } from "@/lib/admin-auth";
import { cartLineKey } from "@/lib/menu-helpers";
import {
  createReservation,
  getStorageMode,
  listMenuItems,
  listReservations,
  type ReservationItemInput,
} from "@/lib/store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ParsedRequestedItem = {
  menuItemId: number;
  variantKey: string | null;
  quantity: number;
};

function parseRequestedItems(raw: unknown): ParsedRequestedItem[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 50) return null;

  const merged = new Map<string, ParsedRequestedItem>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const obj = entry as {
      menuItemId?: unknown;
      variantKey?: unknown;
      quantity?: unknown;
    };
    const menuItemId = Number(obj.menuItemId);
    const quantity = Number(obj.quantity);
    const variantKey =
      typeof obj.variantKey === "string" && obj.variantKey.trim().length > 0
        ? obj.variantKey.trim().slice(0, 64)
        : null;
    if (
      !Number.isInteger(menuItemId) ||
      menuItemId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 500
    ) {
      return null;
    }
    const key = cartLineKey(menuItemId, variantKey);
    const prev = merged.get(key);
    merged.set(key, {
      menuItemId,
      variantKey,
      quantity: Math.min(500, (prev?.quantity ?? 0) + quantity),
    });
  }

  return Array.from(merged.values());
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
      if (
        req.quantity < match.minQuantity ||
        req.quantity > match.maxQuantity
      ) {
        return NextResponse.json(
          {
            error: "invalid_quantity",
            minQuantity: match.minQuantity,
            maxQuantity: match.maxQuantity,
          },
          { status: 400 }
        );
      }

      let unitPriceGel = match.priceGel;
      let variantKey: string | null = null;
      let variantLabelEn: string | null = null;
      let variantLabelKa: string | null = null;
      let variantLabelRu: string | null = null;

      if (match.variants.length > 0) {
        const chosen = req.variantKey
          ? match.variants.find((v) => v.key === req.variantKey)
          : match.variants[0];
        if (!chosen) {
          return NextResponse.json(
            { error: "invalid_variant" },
            { status: 400 }
          );
        }
        unitPriceGel = chosen.priceGel;
        variantKey = chosen.key;
        variantLabelEn = chosen.labelEn;
        variantLabelKa = chosen.labelKa;
        variantLabelRu = chosen.labelRu;
      } else if (req.variantKey) {
        return NextResponse.json(
          { error: "invalid_variant" },
          { status: 400 }
        );
      }

      resolvedItems.push({
        menuItemId: match.id,
        slug: match.slug,
        itemNameEn: match.nameEn,
        itemNameKa: match.nameKa,
        itemNameRu: match.nameRu,
        variantKey,
        variantLabelEn,
        variantLabelKa,
        variantLabelRu,
        pricingUnit: match.pricingUnit,
        unitPriceGel,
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
