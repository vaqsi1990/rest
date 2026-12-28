import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import {
  createTableOrder,
  getTableByToken,
  listMenuItems,
  type TableOrderItemInput,
} from "@/lib/store";

type OrderPayload = {
  qrToken?: unknown;
  guestName?: unknown;
  notes?: unknown;
  locale?: unknown;
  items?: unknown;
};

function parseItems(
  raw: unknown
): { menuItemId: number; quantity: number }[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 40) return null;

  const merged = new Map<number, number>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const obj = entry as { menuItemId?: unknown; quantity?: unknown };
    const menuItemId = Number(obj.menuItemId);
    const quantity = Number(obj.quantity);
    if (
      !Number.isInteger(menuItemId) ||
      menuItemId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 20
    ) {
      return null;
    }
    merged.set(menuItemId, Math.min(20, (merged.get(menuItemId) ?? 0) + quantity));
  }

  return Array.from(merged.entries()).map(([menuItemId, quantity]) => ({
    menuItemId,
    quantity,
  }));
}

export async function POST(request: Request) {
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

  const table = await getTableByToken(qrToken);
  if (!table) {
    return NextResponse.json({ error: "table_not_found" }, { status: 404 });
  }
  if (!table.isActive) {
    return NextResponse.json({ error: "table_inactive" }, { status: 403 });
  }

  const requestedItems = parseItems(body.items);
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
    const { items: availableMenu } = await listMenuItems({
      onlyAvailable: true,
    });
    const byId = new Map(availableMenu.map((m) => [m.id, m]));

    const resolvedItems: TableOrderItemInput[] = [];
    for (const req of requestedItems) {
      const match = byId.get(req.menuItemId);
      if (!match) {
        return NextResponse.json(
          { error: "menu_item_unavailable" },
          { status: 400 }
        );
      }
      resolvedItems.push({
        menuItemId: match.id,
        slug: match.slug,
        itemNameEn: match.nameEn,
        itemNameKa: match.nameKa,
        itemNameRu: match.nameRu,
        unitPriceGel: match.priceGel,
        quantity: req.quantity,
      });
    }

    const order = await createTableOrder({
      tableId: table.id,
      tableCode: table.code,
      tableName: table.name,
      guestName,
      notes,
      locale,
      status: "new",
      items: resolvedItems,
    });

    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch (error) {
    console.error("Failed to create table order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
