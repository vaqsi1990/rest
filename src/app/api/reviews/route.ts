import { NextResponse } from "next/server";
import { escapeHtml, sendTelegramAlert } from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createGuestReview, getTableByToken } from "@/lib/store";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`review:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let body: {
    qrToken?: unknown;
    orderId?: unknown;
    guestName?: unknown;
    rating?: unknown;
    comment?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const qrToken = typeof body.qrToken === "string" ? body.qrToken.trim() : "";
  const rating = Number(body.rating);
  if (!qrToken || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const table = await getTableByToken(qrToken);
  if (!table) {
    return NextResponse.json({ error: "table_not_found" }, { status: 404 });
  }

  const guestName =
    typeof body.guestName === "string" && body.guestName.trim().length > 0
      ? body.guestName.trim().slice(0, 80)
      : null;
  const comment =
    typeof body.comment === "string" && body.comment.trim().length > 0
      ? body.comment.trim().slice(0, 600)
      : null;
  const orderId =
    typeof body.orderId === "number" &&
    Number.isInteger(body.orderId) &&
    body.orderId > 0
      ? body.orderId
      : null;

  const created = await createGuestReview({
    orderId,
    tableCode: table.code,
    guestName,
    rating,
    comment,
  });

  if (rating <= 3) {
    void sendTelegramAlert(
      `⚠️ <b>Private Guest Feedback (${rating}/5 ⭐)</b>\nTable: ${escapeHtml(table.code)}${guestName ? `\nGuest: ${escapeHtml(guestName)}` : ""}${comment ? `\nComment: <i>${escapeHtml(comment)}</i>` : ""}`
    );
  }

  return NextResponse.json({ ok: true, review: created }, { status: 201 });
}
