import { after, NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { getPublicSettings, loadPreorderMenuItems } from "@/lib/menu";
import {
  extractLocalHour,
  parseRestaurantLocalDateMs,
} from "@/lib/menu-helpers";
import {
  escapeHtml,
  sendBookingEmail,
  sendTelegramAlert,
} from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  parseRequestedLines,
  resolveOrderLines,
} from "@/lib/resolve-order-items";
import { CapacityExceededError, createReservation } from "@/lib/store";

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
const ISO_LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function isValidLocalIsoDate(raw: string): boolean {
  const m = ISO_LOCAL_DATE_RE.exec(raw);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return false;
  const d = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`reservation:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  let body: ReservationPayload;
  try {
    body = (await request.json()) as ReservationPayload;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  try {
    const settings = await getPublicSettings();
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

    const requestedItems = parseRequestedLines(body.items, true);
    if (requestedItems === null) {
      return NextResponse.json({ error: "invalid_menu_items" }, { status: 400 });
    }

    const maxGuests = Math.min(100, Math.max(1, settings.maxPartySize));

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
      !isValidLocalIsoDate(reservationDate)
    ) {
      return NextResponse.json({ error: "validation_error" }, { status: 400 });
    }

    const parsedMs = parseRestaurantLocalDateMs(reservationDate);
    if (Number.isNaN(parsedMs)) {
      return NextResponse.json({ error: "validation_error" }, { status: 400 });
    }
    if (parsedMs < Date.now() - 5 * 60 * 1000) {
      return NextResponse.json({ error: "past_date" }, { status: 400 });
    }

    const hour = extractLocalHour(reservationDate);
    if (
      hour === null ||
      (settings.openingHour < settings.closingHour &&
        (hour < settings.openingHour || hour >= settings.closingHour))
    ) {
      return NextResponse.json(
        {
          error: "outside_hours",
          openingHour: settings.openingHour,
          closingHour: settings.closingHour,
        },
        { status: 400 }
      );
    }

    let resolvedItems: ReturnType<typeof resolveOrderLines>;
    if (requestedItems.length > 0) {
      const allowedItems = await loadPreorderMenuItems();
      resolvedItems = resolveOrderLines(requestedItems, allowedItems, false);
      if (!resolvedItems.ok) {
        return NextResponse.json(resolvedItems, { status: 400 });
      }
    } else {
      resolvedItems = { ok: true, lines: [] };
    }

    const created = await createReservation(
      {
        guestName,
        email,
        phone,
        guests,
        reservationDate,
        notes,
        locale,
        status: "pending",
        items: resolvedItems.lines,
      },
      { totalSeats: settings.totalSeats, windowHours: 2 }
    );

    after(async () => {
      await Promise.allSettled([
        sendTelegramAlert(
          `📅 <b>New Reservation Request</b>\nGuest: <b>${escapeHtml(guestName)}</b> (${guests} guests)\nWhen: ${escapeHtml(reservationDate)}\nPhone: ${escapeHtml(phone)}${notes ? `\nNotes: <i>${escapeHtml(notes)}</i>` : ""}${
            created.items.length > 0 ? `\nPre-order: <b>${created.totalGel} ₾</b>` : ""
          }`
        ),
        sendBookingEmail({
          to: email,
          subject: `${settings.restaurantName} — Reservation Request Received`,
          html: `<p>Dear ${escapeHtml(guestName)},</p><p>Thank you for your reservation request for <strong>${guests} guest(s)</strong> on <strong>${escapeHtml(reservationDate)}</strong>.</p><p>Our team will confirm your table shortly.</p><p>— ${escapeHtml(settings.restaurantName)}</p>`,
        }),
      ]);
    });

    return NextResponse.json({ ok: true, reservation: created }, { status: 201 });
  } catch (error) {
    if (error instanceof CapacityExceededError) {
      return NextResponse.json({ error: "slot_full" }, { status: 409 });
    }
    console.error("Failed to create reservation:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
