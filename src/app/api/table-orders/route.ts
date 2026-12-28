import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { cartLineKey } from "@/lib/menu-helpers";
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

type ParsedRequestedItem = {
  menuItemId: number;
  variantKey: string | null;
  quantity: number;
};

function parseItems(raw: unknown): ParsedRequestedItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 60) return null;

  const merged = new Map<string, ParsedRequestedItem>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const obj = entry as {
      menuItemId?: unknown;
      variantKey?: unknown;
      quantity?: unknown;
    };
    const menuItemId = Number(obj.menuItemId);
    const quantity = Number(obj.quantity);
    const variantKey =
      typeof obj.variantKey === "string" && obj.variantKey.trim().length > 0
        ? obj.variantKey.trim().slice(0, 64)
        : null;
    if (
      !Number.isInteger(menuItemId) ||
      menuItemId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 500
    ) {
      return null;
    }
    const key = cartLineKey(menuItemId, variantKey);
    const prev = merged.get(key);
    merged.set(key, {
      menuItemId,
      variantKey,
      quantity: Math.min(500, (prev?.quantity ?? 0) + quantity),
    });
  }

  return Array.from(merged.values());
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

      if (
        req.quantity < match.minQuantity ||
        req.quantity > match.maxQuantity
      ) {
        return NextResponse.json(
          {
            error: "invalid_quantity",
            minQuantity: match.minQuantity,
            maxQuantity: match.maxQuantity,
            itemName: match.nameEn,
          },
          { status: 400 }
        );
      }

      let unitPriceGel = match.priceGel;
      let variantKey: string | null = null;
      let variantLabelEn: string | null = null;
      let variantLabelKa: string | null = null;
      let variantLabelRu: string | null = null;

      if (match.variants.length > 0) {
        const chosen = req.variantKey
          ? match.variants.find((v) => v.key === req.variantKey)
          : match.variants[0];
        if (!chosen) {
          return NextResponse.json(
            { error: "invalid_variant" },
            { status: 400 }
          );
        }
        unitPriceGel = chosen.priceGel;
        variantKey = chosen.key;
        variantLabelEn = chosen.labelEn;
        variantLabelKa = chosen.labelKa;
        variantLabelRu = chosen.labelRu;
      } else if (req.variantKey) {
        return NextResponse.json(
          { error: "invalid_variant" },
          { status: 400 }
        );
      }

      resolvedItems.push({
        menuItemId: match.id,
        slug: match.slug,
        itemNameEn: match.nameEn,
        itemNameKa: match.nameKa,
        itemNameRu: match.nameRu,
        variantKey,
        variantLabelEn,
        variantLabelKa,
        variantLabelRu,
        pricingUnit: match.pricingUnit,
        unitPriceGel,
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
      items: resolvedItems,
    });

    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch (error) {
    console.error("Failed to create table order:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
