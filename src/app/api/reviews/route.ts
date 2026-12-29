import { after, NextResponse } from "next/server";
import { verifyTablePin } from "@/lib/admin-auth";
import { loadTableByToken } from "@/lib/menu";
import { escapeHtml, sendTelegramAlert } from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createGuestReview, verifyOrderBelongsToTable } from "@/lib/store";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`review:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  let body: {
    qrToken?: unknown;
    pin?: unknown;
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

  try {
    const table = await loadTableByToken(qrToken);
    if (!table || !table.isActive) {
      return NextResponse.json({ error: "table_not_found" }, { status: 404 });
    }

    const providedPin =
      (typeof body.pin === "string" ? body.pin : "") ||
      (request.headers.get("x-table-pin") ?? "");
    const pinCheck = await verifyTablePin(request, table, providedPin);
    if (!pinCheck.ok) {
      return NextResponse.json(
        {
          error: pinCheck.error,
          ...(pinCheck.retryAfterSeconds
            ? { retryAfterSeconds: pinCheck.retryAfterSeconds }
            : {}),
        },
        { status: pinCheck.status }
      );
    }

    if (orderId !== null) {
      const ownsOrder = await verifyOrderBelongsToTable(orderId, table.id);
      if (!ownsOrder) {
        return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
      }
    }

    const created = await createGuestReview({
      orderId,
      tableCode: table.code,
      guestName,
      rating,
      comment,
    });

    if (rating <= 3) {
      after(async () => {
        await sendTelegramAlert(
          `⚠️ <b>Private Guest Feedback (${rating}/5 ⭐)</b>\nTable: ${escapeHtml(table.code)}${guestName ? `\nGuest: ${escapeHtml(guestName)}` : ""}${comment ? `\nComment: <i>${escapeHtml(comment)}</i>` : ""}`
        );
      });
    }

    return NextResponse.json({ ok: true, review: created }, { status: 201 });
  } catch (error) {
    console.error("Failed to create guest review:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
