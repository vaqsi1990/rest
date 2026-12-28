import type { AppLocale } from "@/i18n/routing";

export const PRICING_UNITS = ["portion", "piece"] as const;
export type PricingUnit = (typeof PRICING_UNITS)[number];

export const MENU_STATIONS = ["kitchen", "bar"] as const;
export type MenuStation = (typeof MENU_STATIONS)[number];

export const DIETARY_TAGS = [
  "vegetarian",
  "vegan",
  "gluten_free",
  "spicy",
  "nuts",
  "dairy",
  "pork",
  "signature",
] as const;
export type DietaryTag = (typeof DIETARY_TAGS)[number];

export const SERVICE_REQUEST_TYPES = [
  "CALL_WAITER",
  "REQUEST_BILL_CASH",
  "REQUEST_BILL_CARD",
] as const;
export type ServiceRequestType = (typeof SERVICE_REQUEST_TYPES)[number];

export type MenuItemVariant = {
  key: string;
  labelEn: string;
  labelKa: string;
  labelRu: string;
  priceGel: string;
};

export type MenuItemModifier = {
  key: string;
  labelEn: string;
  labelKa: string;
  labelRu: string;
  priceDeltaGel: string;
};

export type SelectedOrderModifier = {
  key: string;
  labelEn: string;
  labelKa: string;
  labelRu: string;
  priceDeltaGel: string;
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
  imageUrl: string | null;
  station: MenuStation;
  dietaryTags: DietaryTag[];
  modifiers: MenuItemModifier[];
  availableFrom: string | null;
  availableUntil: string | null;
  isFeatured: boolean;
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
};

export const GROUP_ORDER = [
  "starters",
  "mains",
  "desserts",
  "non_alcohol_drinks",
  "alcohol_drinks",
] as const;
export type MenuGroupKey = (typeof GROUP_ORDER)[number];

export function normalizeCategory(category: string): MenuGroupKey {
  if (
    category === "starters" ||
    category === "mains" ||
    category === "desserts" ||
    category === "non_alcohol_drinks" ||
    category === "alcohol_drinks"
  ) {
    return category;
  }
  if (category === "drinks") {
    return "non_alcohol_drinks";
  }
  return "mains";
}

export function isNextImageOptimizable(src: string): boolean {
  if (!src) return false;
  if (src.startsWith("/")) return true;
  try {
    const parsed = new URL(src);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "utfs.io" ||
      host === "lh3.googleusercontent.com" ||
      host.endsWith(".ufs.sh")
    );
  } catch {
    return false;
  }
}

export function formatCategoryLabel(category: string): string {
  switch (category) {
    case "all":
      return "All";
    case "starters":
      return "Starters";
    case "mains":
      return "Mains";
    case "desserts":
      return "Desserts";
    case "non_alcohol_drinks":
      return "Non-Alcoholic Drinks";
    case "alcohol_drinks":
      return "Alcoholic Drinks";
    default:
      return category;
  }
}

export function normalizePricingUnit(raw: unknown): PricingUnit {
  return raw === "piece" ? "piece" : "portion";
}

export function normalizeStation(raw: unknown): MenuStation {
  return raw === "bar" ? "bar" : "kitchen";
}

export function sanitizeDietaryTags(raw: unknown): DietaryTag[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(DIETARY_TAGS);
  const out = new Set<DietaryTag>();
  for (const item of raw) {
    if (typeof item === "string" && allowed.has(item)) {
      out.add(item as DietaryTag);
    }
  }
  return Array.from(out);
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
  variantKey?: string | null,
  modifierKeys?: string[]
): string {
  const sortedMods = modifierKeys
    ? [...new Set(modifierKeys.filter(Boolean))].sort().join(",")
    : "";
  return `${menuItemId}::${variantKey ?? ""}::${sortedMods}`;
}

export function formatPrice(priceGel: string | number): string {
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
        return `${formatPrice(min)} ${currency}${suffix}`;
      }
      return `${formatPrice(min)}–${formatPrice(max)} ${currency}${suffix}`;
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

function slugifyOptionKey(raw: string, prefix: string, index: number): string {
  const base = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || `${prefix}-${index + 1}`;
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
    const base = slugifyOptionKey(rawKey || labelEn, "option", i);
    let key = base;
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${base}-${suffix++}`.slice(0, 64);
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

export function normalizeModifiersInput(raw: unknown): MenuItemModifier[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 20) return null;

  const result: MenuItemModifier[] = [];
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
    const deltaRaw =
      obj.priceDeltaGel === undefined || obj.priceDeltaGel === ""
        ? 0
        : Number(obj.priceDeltaGel);

    if (
      !labelEn ||
      !labelKa ||
      !labelRu ||
      !Number.isFinite(deltaRaw) ||
      deltaRaw < 0 ||
      deltaRaw > 9999
    ) {
      return null;
    }

    const rawKey = typeof obj.key === "string" ? obj.key : "";
    const base = slugifyOptionKey(rawKey || labelEn, "mod", i);
    let key = base;
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${base}-${suffix++}`.slice(0, 64);
    }
    usedKeys.add(key);

    result.push({
      key,
      labelEn,
      labelKa,
      labelRu,
      priceDeltaGel: deltaRaw.toFixed(2),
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
    const labelKa =
      typeof obj.labelKa === "string" ? obj.labelKa.trim() : labelEn;
    const labelRu =
      typeof obj.labelRu === "string" ? obj.labelRu.trim() : labelEn;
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

export function sanitizeStoredModifiers(raw: unknown): MenuItemModifier[] {
  if (!Array.isArray(raw)) return [];
  const out: MenuItemModifier[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const key = typeof obj.key === "string" ? obj.key.trim() : "";
    const labelEn = typeof obj.labelEn === "string" ? obj.labelEn.trim() : "";
    const labelKa =
      typeof obj.labelKa === "string" ? obj.labelKa.trim() : labelEn;
    const labelRu =
      typeof obj.labelRu === "string" ? obj.labelRu.trim() : labelEn;
    const deltaNum = Number(obj.priceDeltaGel ?? 0);
    if (key && labelEn && Number.isFinite(deltaNum) && deltaNum >= 0) {
      out.push({
        key,
        labelEn,
        labelKa,
        labelRu,
        priceDeltaGel: deltaNum.toFixed(2),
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

export function normalizeTimeHHMM(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return null;
  const [h, m] = trimmed.split(":").map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return trimmed;
}

export function isDishCurrentlyAvailable(
  item: { availableFrom?: string | null; availableUntil?: string | null },
  now: Date = new Date()
): boolean {
  const from = item.availableFrom;
  const until = item.availableUntil;
  if (!from || !until) return true;
  if (!/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(until)) return true;
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const cur = `${hh}:${mm}`;
  if (from <= until) {
    return cur >= from && cur <= until;
  }
  // Overnight window (e.g., 20:00 - 02:00)
  return cur >= from || cur <= until;
}

export function computeServiceCharge(
  subtotal: number,
  percent: number
): { subtotalGel: string; serviceChargeGel: string; totalGel: string } {
  const safeSub = Number.isFinite(subtotal) && subtotal > 0 ? subtotal : 0;
  const safePct =
    Number.isFinite(percent) && percent > 0 ? Math.min(30, percent) : 0;
  const fee = Math.round(safeSub * safePct) / 100;
  return {
    subtotalGel: safeSub.toFixed(2),
    serviceChargeGel: fee.toFixed(2),
    totalGel: (safeSub + fee).toFixed(2),
  };
}
