import { after, NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { verifyTablePin } from "@/lib/admin-auth";
import { getPublicSettings, loadOrderMenuItems, loadTableByToken } from "@/lib/menu";
import { formatQuantityLabel } from "@/lib/menu-helpers";
import { escapeHtml, sendTelegramAlert } from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { parseRequestedLines, resolveOrderLines } from "@/lib/resolve-order-items";
import { createTableOrder } from "@/lib/store";

type OrderPayload = {
  qrToken?: unknown;
  pin?: unknown;
  guestName?: unknown;
  notes?: unknown;
  locale?: unknown;
  items?: unknown;
};

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`table-order:${ip}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSeconds: rl.retryAfterSeconds },
      { status: 429 }
    );
  }

  let body: OrderPayload;
  try {
    body = (await request.json()) as OrderPayload;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const qrToken = typeof body.qrToken === "string" ? body.qrToken.trim() : "";
  if (!qrToken) {
    return NextResponse.json({ error: "missing_table_token" }, { status: 400 });
  }

  let table;
  try {
    table = await loadTableByToken(qrToken);
  } catch (error) {
    console.error("Failed to load table:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
  if (!table) {
    return NextResponse.json({ error: "table_not_found" }, { status: 404 });
  }
  if (!table.isActive) {
    return NextResponse.json({ error: "table_inactive" }, { status: 403 });
  }

  const pinCheck = await verifyTablePin(
    request,
    table,
    typeof body.pin === "string" ? body.pin : ""
  );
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

  const requestedItems = parseRequestedLines(body.items, false);
  if (!requestedItems) {
    return NextResponse.json({ error: "invalid_items" }, { status: 400 });
  }

  const guestName =
    typeof body.guestName === "string" && body.guestName.trim().length > 0
      ? body.guestName.trim().slice(0, 120)
      : null;
  const notes =
    typeof body.notes === "string" && body.notes.trim().length > 0
      ? body.notes.trim().slice(0, 500)
      : null;
  const rawLocale = typeof body.locale === "string" ? body.locale : "ka";
  const locale = (routing.locales as readonly string[]).includes(rawLocale)
    ? rawLocale
    : routing.defaultLocale;

  try {
    const [availableMenu, settings] = await Promise.all([
      loadOrderMenuItems(),
      getPublicSettings(),
    ]);

    const resolved = resolveOrderLines(requestedItems, availableMenu, true);
    if (!resolved.ok) {
      return NextResponse.json(resolved, { status: 400 });
    }

    const order = await createTableOrder({
      orderType: "DINE_IN",
      tableId: table.id,
      tableCode: table.code,
      tableName: table.name,
      guestName,
      notes,
      locale,
      serviceChargePercent: settings.serviceChargePercent,
      items: resolved.lines,
    });

    // Fire-and-forget Telegram alert
    const linesText = order.items
      .map((it) => {
        const qty = formatQuantityLabel(it.quantity, it.pricingUnit, "pcs");
        const v = it.variantLabelEn ? ` (${escapeHtml(it.variantLabelEn)})` : "";
        const m =
          it.selectedModifiers.length > 0
            ? ` [${it.selectedModifiers.map((x) => escapeHtml(x.labelEn)).join(", ")}]`
            : "";
        return `• ${qty} ${escapeHtml(it.itemNameEn)}${v}${m}`;
      })
      .join("\n");

    after(async () => {
      await sendTelegramAlert(
        `🛎 <b>New QR Order · Table ${escapeHtml(order.tableCode)}</b>\nOrder: <code>${escapeHtml(order.orderNumber)}</code>\n${linesText}${
          order.notes ? `\nNote: <i>${escapeHtml(order.notes)}</i>` : ""
        }\nTotal: <b>${order.totalGel} ₾</b>${order.serviceChargePercent > 0 ? ` (incl. ${order.serviceChargePercent}% service)` : ""}`
      );
    });

    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch (error) {
    console.error("Failed to create table order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
