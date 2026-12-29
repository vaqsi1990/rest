import { after, NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { getPublicSettings, loadOrderMenuItems } from "@/lib/menu";
import { formatQuantityLabel } from "@/lib/menu-helpers";
import { escapeHtml, sendTelegramAlert } from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { parseRequestedLines, resolveOrderLines } from "@/lib/resolve-order-items";
import { createTableOrder } from "@/lib/store";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`takeaway:${ip}`, 6, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let settings;
  try {
    settings = await getPublicSettings();
  } catch (error) {
    console.error("Failed to load settings:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
  if (!settings.takeawayEnabled) {
    return NextResponse.json({ error: "takeaway_disabled" }, { status: 403 });
  }

  let body: {
    guestName?: unknown;
    guestPhone?: unknown;
    notes?: unknown;
    locale?: unknown;
    items?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const guestName =
    typeof body.guestName === "string" ? body.guestName.trim().slice(0, 120) : "";
  const guestPhone =
    typeof body.guestPhone === "string" ? body.guestPhone.trim().slice(0, 40) : "";
  if (guestName.length < 2 || guestPhone.length < 5) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const requestedItems = parseRequestedLines(body.items, false);
  if (!requestedItems) {
    return NextResponse.json({ error: "invalid_items" }, { status: 400 });
  }

  const notes =
    typeof body.notes === "string" && body.notes.trim().length > 0
      ? body.notes.trim().slice(0, 500)
      : null;
  const rawLocale = typeof body.locale === "string" ? body.locale : "ka";
  const locale = (routing.locales as readonly string[]).includes(rawLocale)
    ? rawLocale
    : routing.defaultLocale;

  try {
    const availableMenu = await loadOrderMenuItems();
    const resolved = resolveOrderLines(requestedItems, availableMenu, true);
    if (!resolved.ok) {
      return NextResponse.json(resolved, { status: 400 });
    }

    const order = await createTableOrder({
      orderType: "TAKEAWAY",
      tableId: null,
      tableCode: "TAKEAWAY",
      tableName: "Pickup Order",
      guestName,
      guestPhone,
      notes,
      locale,
      serviceChargePercent: 0,
      items: resolved.lines,
    });

    const linesText = order.items
      .map((it) => {
        const qty = formatQuantityLabel(it.quantity, it.pricingUnit, "pcs");
        const v = it.variantLabelEn ? ` (${escapeHtml(it.variantLabelEn)})` : "";
        return `• ${qty} ${escapeHtml(it.itemNameEn)}${v}`;
      })
      .join("\n");

    after(async () => {
      await sendTelegramAlert(
        `🛍 <b>New TAKEAWAY Order</b>\nOrder: <code>${escapeHtml(order.orderNumber)}</code>\nGuest: ${escapeHtml(guestName)} · ${escapeHtml(guestPhone)}\n${linesText}${notes ? `\nNote: <i>${escapeHtml(notes)}</i>` : ""}\nTotal: <b>${order.totalGel} ₾</b>`
      );
    });

    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch (error) {
    console.error("Failed to create takeaway order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
