import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { cartLineKey } from "@/lib/menu-helpers";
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

type ParsedRequestedItem = {
  menuItemId: number;
  variantKey: string | null;
  quantity: number;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
