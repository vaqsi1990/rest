import {
  cartLineKey,
  isDishCurrentlyAvailable,
  type SelectedOrderModifier,
} from "./menu-helpers";
import type { MenuItemRecord } from "./store";

export type ParsedRequestedLine = {
  menuItemId: number;
  variantKey: string | null;
  modifierKeys: string[];
  quantity: number;
};

export function parseRequestedLines(
  raw: unknown,
  allowEmpty = false
): ParsedRequestedLine[] | null {
  if (allowEmpty && (raw === undefined || raw === null)) return [];
  if (!Array.isArray(raw) || raw.length > 60) return null;
  if (!allowEmpty && raw.length === 0) return null;

  const merged = new Map<string, ParsedRequestedLine>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const obj = entry as {
      menuItemId?: unknown;
      variantKey?: unknown;
      modifierKeys?: unknown;
      quantity?: unknown;
    };
    const menuItemId = Number(obj.menuItemId);
    const quantity = Number(obj.quantity);
    const variantKey =
      typeof obj.variantKey === "string" && obj.variantKey.trim().length > 0
        ? obj.variantKey.trim().slice(0, 64)
        : null;
    const modifierKeys = Array.isArray(obj.modifierKeys)
      ? Array.from(
          new Set(
            obj.modifierKeys
              .filter((k): k is string => typeof k === "string")
              .map((k) => k.trim())
              .filter(Boolean)
          )
        )
          .sort()
          .slice(0, 12)
      : [];

    if (
      !Number.isInteger(menuItemId) ||
      menuItemId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 500
    ) {
      return null;
    }

    const key = cartLineKey(menuItemId, variantKey, modifierKeys);
    const prev = merged.get(key);
    merged.set(key, {
      menuItemId,
      variantKey,
      modifierKeys,
      quantity: Math.min(500, (prev?.quantity ?? 0) + quantity),
    });
  }

  return Array.from(merged.values());
}

export type ResolvedLineResult =
  | {
      ok: true;
      lines: {
        menuItemId: number;
        slug: string;
        itemNameEn: string;
        itemNameKa: string;
        itemNameRu: string;
        variantKey: string | null;
        variantLabelEn: string | null;
        variantLabelKa: string | null;
        variantLabelRu: string | null;
        pricingUnit: MenuItemRecord["pricingUnit"];
        selectedModifiers: SelectedOrderModifier[];
        station: MenuItemRecord["station"];
        unitPriceGel: string;
        quantity: number;
      }[];
    }
  | {
      ok: false;
      error:
        | "menu_item_unavailable"
        | "dish_outside_schedule"
        | "invalid_quantity"
        | "invalid_variant"
        | "invalid_modifier";
      itemName?: string;
      minQuantity?: number;
      maxQuantity?: number;
    };

export function resolveOrderLines(
  requested: ParsedRequestedLine[],
  availableMenu: MenuItemRecord[],
  enforceSchedule = false
): ResolvedLineResult {
  const byId = new Map(availableMenu.map((m) => [m.id, m]));
  // First canonicalize default variant keys and merge duplicates before checking min/max quantities
  const merged = new Map<string, ParsedRequestedLine>();
  for (const req of requested) {
    const match = byId.get(req.menuItemId);
    if (!match) {
      return { ok: false, error: "menu_item_unavailable" };
    }
    const effectiveVariantKey =
      match.variants.length > 0
        ? req.variantKey ?? match.variants[0].key
        : req.variantKey;
    const key = cartLineKey(req.menuItemId, effectiveVariantKey, req.modifierKeys);
    const prev = merged.get(key);
    merged.set(key, {
      menuItemId: req.menuItemId,
      variantKey: effectiveVariantKey,
      modifierKeys: req.modifierKeys,
      quantity: Math.min(500, (prev?.quantity ?? 0) + req.quantity),
    });
  }

  const lines: Extract<ResolvedLineResult, { ok: true }>["lines"] = [];

  for (const req of merged.values()) {
    const match = byId.get(req.menuItemId);
    if (!match) {
      return { ok: false, error: "menu_item_unavailable" };
    }
    if (enforceSchedule && !isDishCurrentlyAvailable(match)) {
      return {
        ok: false,
        error: "dish_outside_schedule",
        itemName: match.nameEn,
      };
    }
    if (req.quantity < match.minQuantity || req.quantity > match.maxQuantity) {
      return {
        ok: false,
        error: "invalid_quantity",
        itemName: match.nameEn,
        minQuantity: match.minQuantity,
        maxQuantity: match.maxQuantity,
      };
    }

    let basePrice = Number(match.priceGel);
    let variantKey: string | null = null;
    let variantLabelEn: string | null = null;
    let variantLabelKa: string | null = null;
    let variantLabelRu: string | null = null;

    if (match.variants.length > 0) {
      const chosen = req.variantKey
        ? match.variants.find((v) => v.key === req.variantKey)
        : match.variants[0];
      if (!chosen) {
        return { ok: false, error: "invalid_variant", itemName: match.nameEn };
      }
      basePrice = Number(chosen.priceGel);
      variantKey = chosen.key;
      variantLabelEn = chosen.labelEn;
      variantLabelKa = chosen.labelKa;
      variantLabelRu = chosen.labelRu;
    } else if (req.variantKey) {
      return { ok: false, error: "invalid_variant", itemName: match.nameEn };
    }

    const selectedModifiers: SelectedOrderModifier[] = [];
    let modifiersDelta = 0;
    for (const modKey of req.modifierKeys) {
      const found = match.modifiers.find((m) => m.key === modKey);
      if (!found) {
        return { ok: false, error: "invalid_modifier", itemName: match.nameEn };
      }
      selectedModifiers.push({
        key: found.key,
        labelEn: found.labelEn,
        labelKa: found.labelKa,
        labelRu: found.labelRu,
        priceDeltaGel: found.priceDeltaGel,
      });
      modifiersDelta += Number(found.priceDeltaGel);
    }

    lines.push({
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
      selectedModifiers,
      station: match.station,
      unitPriceGel: (basePrice + modifiersDelta).toFixed(2),
      quantity: req.quantity,
    });
  }

  return { ok: true, lines };
}
