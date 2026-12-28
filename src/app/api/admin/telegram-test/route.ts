import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { sendTelegramAlert } from "@/lib/notifications";

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: { token?: unknown; chatId?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const token = typeof body.token === "string" ? body.token.trim() : undefined;
  const chatId =
    typeof body.chatId === "string" ? body.chatId.trim() : undefined;

  const result = await sendTelegramAlert(
    "✅ <b>Telegram alerts connected!</b>\nYou will receive live notifications for new QR orders, takeaway orders, bookings, waiter calls, and guest feedback.",
    { token, chatId }
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error || "telegram_failed",
        message:
          result.error === "telegram_not_configured"
            ? "Please enter both Bot Token and Chat ID first."
            : `Telegram API error: ${result.error}`,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
