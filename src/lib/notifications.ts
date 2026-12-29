import { getRawSettings } from "./store";

export async function sendTelegramAlert(
  message: string,
  override?: { token?: string; chatId?: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const settings =
      override?.token && override?.chatId ? null : await getRawSettings();
    const token = (
      override?.token?.trim() ||
      settings?.telegramBotToken?.trim() ||
      process.env.TELEGRAM_BOT_TOKEN?.trim() ||
      ""
    ).trim();
    const chatId = (
      override?.chatId?.trim() ||
      settings?.telegramChatId?.trim() ||
      process.env.TELEGRAM_CHAT_ID?.trim() ||
      ""
    ).trim();

    if (!token || !chatId) {
      return { ok: false, error: "telegram_not_configured" };
    }
    if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) {
      return { ok: false, error: "invalid_telegram_token" };
    }

    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `telegram_http_${res.status}:${body.slice(0, 120)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "telegram_error",
    };
  }
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendBookingEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() || "Reservations <onboarding@resend.dev>";
  if (!apiKey) {
    return { ok: false, skipped: true };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { ok: false, error: `resend_http_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "email_error",
    };
  }
}
