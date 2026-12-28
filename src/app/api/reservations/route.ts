import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { createReservation, getSettings } from "@/lib/store";

type ReservationPayload = {
  guestName?: unknown;
  email?: unknown;
  phone?: unknown;
  guests?: unknown;
  reservationDate?: unknown;
  notes?: unknown;
  locale?: unknown;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    });

    return NextResponse.json({ ok: true, reservation: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to create reservation:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
