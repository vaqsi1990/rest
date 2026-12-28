import type { AppLocale } from "@/i18n/routing";

export const PRICING_UNITS = ["portion", "piece"] as const;
export type PricingUnit = (typeof PRICING_UNITS)[number];

export type MenuItemVariant = {
  key: string;
  labelEn: string;
  labelKa: string;
  labelRu: string;
  priceGel: string;
};

export type LocalizedMenuItem = {
  slug: string;
  category: string;
  priceGel: string;
  pricingUnit: PricingUnit;
  minQuantity: number;
  maxQuantity: number;
  quickCounts: number[];
  variants: MenuItemVariant[];
  isFeatured: boolean;
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
};

export const GROUP_ORDER = ["starters", "mains", "desserts", "drinks"] as const;
export type MenuGroupKey = (typeof GROUP_ORDER)[number];

export function normalizeCategory(category: string): MenuGroupKey {
  if (
    category === "starters" ||
    category === "mains" ||
    category === "desserts" ||
    category === "drinks"
  ) {
    return category;
  }
  return "mains";
}

export function normalizePricingUnit(raw: unknown): PricingUnit {
  return raw === "piece" ? "piece" : "portion";
}

export function pickLocalizedText(
  locale: AppLocale,
  ka: string,
  ru: string,
  en: string
): string {
  if (locale === "ru") return ru;
  if (locale === "en") return en;
  return ka;
}

export function pickVariantLabel(
  locale: AppLocale,
  variant: { labelKa: string; labelRu: string; labelEn: string }
): string {
  return pickLocalizedText(
    locale,
    variant.labelKa,
    variant.labelRu,
    variant.labelEn
  );
}

export function cartLineKey(
  menuItemId: number,
  variantKey?: string | null
): string {
  return `${menuItemId}::${variantKey ?? ""}`;
}

export function formatPrice(priceGel: string): string {
  const n = Number(priceGel);
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function formatMenuItemPriceRange(
  item: Pick<LocalizedMenuItem, "priceGel" | "variants" | "pricingUnit">,
  currency: string,
  perPieceUnit: string
): string {
  const suffix = item.pricingUnit === "piece" ? ` / ${perPieceUnit}` : "";
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    const prices = item.variants
      .map((v) => Number(v.priceGel))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (prices.length > 0) {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      if (min === max) {
        return `${formatPrice(String(min))} ${currency}${suffix}`;
      }
      return `${formatPrice(String(min))}–${formatPrice(String(max))} ${currency}${suffix}`;
    }
  }
  return `${formatPrice(item.priceGel)} ${currency}${suffix}`;
}

export function getMinVariantPrice(
  variants: MenuItemVariant[],
  fallbackPriceGel: string
): string {
  const prices = variants
    .map((v) => Number(v.priceGel))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (prices.length === 0) {
    const f = Number(fallbackPriceGel);
    return Number.isFinite(f) && f > 0 ? f.toFixed(2) : "0.00";
  }
  return Math.min(...prices).toFixed(2);
}

function slugifyVariantKey(raw: string, index: number): string {
  const base = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || `option-${index + 1}`;
}

export function normalizeVariantsInput(raw: unknown): MenuItemVariant[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 12) return null;

  const result: MenuItemVariant[] = [];
  const usedKeys = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") return null;
    const obj = entry as Record<string, unknown>;
    const labelEn =
      typeof obj.labelEn === "string" ? obj.labelEn.trim().slice(0, 80) : "";
    const labelKa =
      typeof obj.labelKa === "string" ? obj.labelKa.trim().slice(0, 80) : "";
    const labelRu =
      typeof obj.labelRu === "string" ? obj.labelRu.trim().slice(0, 80) : "";
    const priceNum = Number(obj.priceGel);

    if (
      !labelEn ||
      !labelKa ||
      !labelRu ||
      !Number.isFinite(priceNum) ||
      priceNum <= 0 ||
      priceNum > 99999
    ) {
      return null;
    }

    const rawKey = typeof obj.key === "string" ? obj.key : "";
    let key = slugifyVariantKey(rawKey || labelEn, i);
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${slugifyVariantKey(rawKey || labelEn, i)}-${suffix++}`.slice(0, 64);
    }
    usedKeys.add(key);

    result.push({
      key,
      labelEn,
      labelKa,
      labelRu,
      priceGel: priceNum.toFixed(2),
    });
  }

  return result;
}

export function normalizeQuickCountsInput(
  raw: unknown,
  minQuantity: number,
  maxQuantity: number
): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  for (const entry of raw) {
    const n = Number(entry);
    if (Number.isInteger(n) && n >= minQuantity && n <= maxQuantity) {
      seen.add(n);
    }
  }
  return Array.from(seen)
    .sort((a, b) => a - b)
    .slice(0, 8);
}

export function sanitizeStoredVariants(raw: unknown): MenuItemVariant[] {
  if (!Array.isArray(raw)) return [];
  const out: MenuItemVariant[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const key = typeof obj.key === "string" ? obj.key.trim() : "";
    const labelEn = typeof obj.labelEn === "string" ? obj.labelEn.trim() : "";
    const labelKa = typeof obj.labelKa === "string" ? obj.labelKa.trim() : labelEn;
    const labelRu = typeof obj.labelRu === "string" ? obj.labelRu.trim() : labelEn;
    const priceNum = Number(obj.priceGel);
    if (key && labelEn && Number.isFinite(priceNum) && priceNum > 0) {
      out.push({
        key,
        labelEn,
        labelKa,
        labelRu,
        priceGel: priceNum.toFixed(2),
      });
    }
  }
  return out;
}

export function sanitizeStoredQuickCounts(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  for (const entry of raw) {
    const n = Number(entry);
    if (Number.isInteger(n) && n >= 1 && n <= 500) seen.add(n);
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function formatQuantityLabel(
  quantity: number,
  pricingUnit: PricingUnit | string | undefined,
  pieceLabel = "pcs"
): string {
  return pricingUnit === "piece" ? `${quantity} ${pieceLabel}` : `${quantity}×`;
}
