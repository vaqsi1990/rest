import { after, NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { getWaiterSession } from "@/lib/admin-auth";
import { getPublicSettings, loadOrderMenuItems } from "@/lib/menu";
import { formatQuantityLabel } from "@/lib/menu-helpers";
import { escapeHtml, sendTelegramAlert } from "@/lib/notifications";
import { parseRequestedLines, resolveOrderLines } from "@/lib/resolve-order-items";
import {
  createTableOrder,
  getOrdersVersionTag,
  getTableById,
  listActiveWaiterOrders,
  logWaiterActivity,
  resolveServiceRequestByWaiter,
  ServiceRequestConflictError,
} from "@/lib/store";

export async function GET(request: Request) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const etag = await getOrdersVersionTag();
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": "private, no-cache" },
    });
  }

  const orders = await listActiveWaiterOrders();
  const readyOrders = orders
    .filter((o) => o.status === "READY")
    .sort((a, b) =>
      (a.readyAt ?? a.createdAt).localeCompare(b.readyAt ?? b.createdAt)
    );
  const activeOrders = orders.filter(
    (o) => o.status !== "SERVED" && o.status !== "CANCELLED"
  );

  return NextResponse.json(
    { readyOrders, activeOrders },
    { headers: { ETag: etag, "Cache-Control": "private, no-cache" } }
  );
}

function resolveLineErrorMessage(
  resolved: Exclude<ReturnType<typeof resolveOrderLines>, { ok: true }>
): string {
  switch (resolved.error) {
    case "menu_item_unavailable":
      return "One or more selected items are currently unavailable.";
    case "dish_outside_schedule":
      return resolved.itemName
        ? `"${resolved.itemName}" is currently outside its serving hours.`
        : "Selected item is currently outside its serving hours.";
    case "invalid_quantity":
      return resolved.itemName
        ? `Invalid quantity for "${resolved.itemName}" (${resolved.minQuantity ?? 1}–${resolved.maxQuantity ?? 500}).`
        : "Invalid item quantity.";
    case "invalid_variant":
      return resolved.itemName
        ? `Invalid variant selected for "${resolved.itemName}".`
        : "Invalid variant selected.";
    case "invalid_modifier":
      return resolved.itemName
        ? `Invalid modifier selected for "${resolved.itemName}".`
        : "Invalid modifier selected.";
  }
}

export async function POST(request: Request) {
  const session = await getWaiterSession();
  if (!session || !session.waiterId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    tableId?: unknown;
    guestName?: unknown;
    notes?: unknown;
    locale?: unknown;
    items?: unknown;
    resolveRequestId?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const tableId = Number(body.tableId);
  if (!Number.isInteger(tableId) || tableId <= 0) {
    return NextResponse.json(
      { error: "invalid_table_id", message: "Please select a valid table." },
      { status: 400 }
    );
  }

  const table = await getTableById(tableId);
  if (!table) {
    return NextResponse.json(
      { error: "table_not_found", message: "Table not found." },
      { status: 404 }
    );
  }
  if (!table.isActive) {
    return NextResponse.json(
      { error: "table_inactive", message: "Table is inactive." },
      { status: 403 }
    );
  }

  const requestedItems = parseRequestedLines(body.items, false);
  if (!requestedItems) {
    return NextResponse.json(
      {
        error: "invalid_items",
        message: "Please select at least one valid item.",
      },
      { status: 400 }
    );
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

  const rawResolveId =
    body.resolveRequestId !== undefined && body.resolveRequestId !== null
      ? Number(body.resolveRequestId)
      : Number.NaN;
  const resolveRequestId =
    Number.isInteger(rawResolveId) && rawResolveId > 0 ? rawResolveId : null;

  try {
    const [availableMenu, settings] = await Promise.all([
      loadOrderMenuItems(),
      getPublicSettings(),
    ]);

    const resolved = resolveOrderLines(requestedItems, availableMenu, true);
    if (!resolved.ok) {
      return NextResponse.json(
        { ...resolved, message: resolveLineErrorMessage(resolved) },
        { status: 400 }
      );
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
      createdByName: session.staffName,
      createdByRole: "waiter",
      createdNote: "Order placed by waiter on behalf of table",
    });

    await logWaiterActivity({
      waiterId: session.waiterId,
      waiterName: session.staffName,
      actionType: "ORDER_CREATED",
      tableCode: order.tableCode,
      reference: order.orderNumber,
      details: `${order.items.length} item line(s) · ${order.totalGel} ₾`,
    });

    let resolvedRequest = false;
    if (resolveRequestId !== null) {
      try {
        const updatedReq = await resolveServiceRequestByWaiter(
          resolveRequestId,
          session.waiterId,
          session.staffName,
          {
            expectedTableId: table.id,
            expectedTableCode: table.code,
            expectedType: "CALL_WAITER",
          }
        );
        if (updatedReq) {
          resolvedRequest = true;
          await logWaiterActivity({
            waiterId: session.waiterId,
            waiterName: session.staffName,
            actionType: "REQUEST_RESOLVED",
            tableCode: updatedReq.tableCode,
            reference: `REQ-${updatedReq.id}`,
            details: `${updatedReq.type} · Resolved with order ${order.orderNumber}`,
          });
        }
      } catch (reqError) {
        if (!(reqError instanceof ServiceRequestConflictError)) {
          console.error(
            "Non-fatal error resolving service request after waiter order:",
            reqError
          );
        }
      }
    }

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
        `🍽 <b>New Waiter Order · Table ${escapeHtml(order.tableCode)}</b>\nWaiter: ${escapeHtml(session.staffName)}\nOrder: <code>${escapeHtml(order.orderNumber)}</code>\n${linesText}${
          order.notes ? `\nNote: <i>${escapeHtml(order.notes)}</i>` : ""
        }\nTotal: <b>${order.totalGel} ₾</b>${order.serviceChargePercent > 0 ? ` (incl. ${order.serviceChargePercent}% service)` : ""}`
      );
    });

    return NextResponse.json({ ok: true, order, resolvedRequest }, { status: 201 });
  } catch (error) {
    console.error("Failed to create waiter order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
