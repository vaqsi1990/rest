import { after, NextResponse } from "next/server";
import { RESERVATION_STATUSES, type ReservationStatus } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPublicSettings } from "@/lib/menu";
import { escapeHtml, sendBookingEmail } from "@/lib/notifications";
import {
  deleteReservation,
  updateReservation,
  type ReservationInput,
} from "@/lib/store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  const patch: Partial<ReservationInput> = {};

  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !(RESERVATION_STATUSES as readonly string[]).includes(body.status)
    ) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }
    patch.status = body.status as ReservationStatus;
  }

  if (body.tableNumber !== undefined) {
    patch.tableNumber =
      typeof body.tableNumber === "string" && body.tableNumber.trim().length > 0
        ? body.tableNumber.trim().slice(0, 30)
        : null;
  }

  if (body.internalNotes !== undefined) {
    patch.internalNotes =
      typeof body.internalNotes === "string" &&
      body.internalNotes.trim().length > 0
        ? body.internalNotes.trim().slice(0, 1000)
        : null;
  }

  if (body.notes !== undefined) {
    patch.notes =
      typeof body.notes === "string" && body.notes.trim().length > 0
        ? body.notes.trim().slice(0, 500)
        : null;
  }

  if (body.guestName !== undefined) {
    const v = typeof body.guestName === "string" ? body.guestName.trim() : "";
    if (v.length < 2 || v.length > 120) {
      return NextResponse.json({ error: "invalid_name" }, { status: 400 });
    }
    patch.guestName = v;
  }

  if (body.email !== undefined) {
    const v =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (v.length < 5 || v.length > 160 || !EMAIL_RE.test(v)) {
      return NextResponse.json({ error: "invalid_email" }, { status: 400 });
    }
    patch.email = v;
  }

  if (body.phone !== undefined) {
    const v = typeof body.phone === "string" ? body.phone.trim() : "";
    if (v.length < 5 || v.length > 40) {
      return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
    }
    patch.phone = v;
  }

  if (body.guests !== undefined) {
    const n = Number(body.guests);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      return NextResponse.json({ error: "invalid_guests" }, { status: 400 });
    }
    patch.guests = n;
  }

  if (body.reservationDate !== undefined) {
    const v =
      typeof body.reservationDate === "string"
        ? body.reservationDate.trim()
        : "";
    if (v.length < 8 || v.length > 30) {
      return NextResponse.json({ error: "invalid_date" }, { status: 400 });
    }
    patch.reservationDate = v;
  }

  try {
    const reservation = await updateReservation(id, patch);
    if (!reservation) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (patch.status === "confirmed" || patch.status === "cancelled") {
      const nextStatus = patch.status;
      after(async () => {
        const settings = await getPublicSettings();
        const subj =
          nextStatus === "confirmed"
            ? `${settings.restaurantName} — Reservation Confirmed`
            : `${settings.restaurantName} — Reservation Cancelled`;
        const bodyHtml =
          nextStatus === "confirmed"
            ? `<p>Dear ${escapeHtml(reservation.guestName)},</p><p>Your reservation for <strong>${reservation.guests} guest(s)</strong> on <strong>${escapeHtml(reservation.reservationDate)}</strong> is confirmed${reservation.tableNumber ? ` (Table ${escapeHtml(reservation.tableNumber)})` : ""}.</p><p>We look forward to welcoming you — ${escapeHtml(settings.restaurantName)}</p>`
            : `<p>Dear ${escapeHtml(reservation.guestName)},</p><p>Your reservation for <strong>${escapeHtml(reservation.reservationDate)}</strong> has been cancelled.</p><p>— ${escapeHtml(settings.restaurantName)}</p>`;
        await sendBookingEmail({ to: reservation.email, subject: subj, html: bodyHtml });
      });
    }
    return NextResponse.json({ reservation });
  } catch (error) {
    console.error("Failed to update reservation:", error);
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
    const deleted = await deleteReservation(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete reservation:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
