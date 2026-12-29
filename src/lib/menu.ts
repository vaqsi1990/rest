import { cacheTag } from "next/cache";
import {
  formatMenuItemPriceRange,
  formatPrice,
  GROUP_ORDER,
  normalizeCategory,
  pickLocalizedText,
  pickVariantLabel,
  type LocalizedMenuItem,
  type MenuGroupKey,
} from "./menu-helpers";
import {
  getPublicSettingsDirect,
  listGuestReviews,
  listMenuItems,
  listTables,
  type GuestReviewRecord,
  type MenuItemRecord,
  type PublicSettingsRecord,
  type TableRecord,
} from "./store";

export {
  formatMenuItemPriceRange,
  formatPrice,
  GROUP_ORDER,
  normalizeCategory,
  pickLocalizedText,
  pickVariantLabel,
  type LocalizedMenuItem,
  type MenuGroupKey,
};

export type LoadMenuResult = {
  items: LocalizedMenuItem[];
  dbStatus: "connected" | "fallback";
};

export async function loadMenuItems(): Promise<LoadMenuResult> {
  "use cache";
  cacheTag("menu");

  const { items, storage } = await listMenuItems({ onlyAvailable: true });
  return {
    items: items.map((item) => ({
      slug: item.slug,
      category: item.category,
      priceGel: item.priceGel,
      pricingUnit: item.pricingUnit,
      minQuantity: item.minQuantity,
      maxQuantity: item.maxQuantity,
      quickCounts: item.quickCounts,
      variants: item.variants,
      imageUrl: item.imageUrl,
      station: item.station,
      dietaryTags: item.dietaryTags,
      modifiers: item.modifiers,
      availableFrom: item.availableFrom,
      availableUntil: item.availableUntil,
      isFeatured: item.isFeatured,
      nameKa: item.nameKa,
      nameRu: item.nameRu,
      nameEn: item.nameEn,
      descriptionKa: item.descriptionKa,
      descriptionRu: item.descriptionRu,
      descriptionEn: item.descriptionEn,
    })),
    dbStatus: storage === "neon" ? "connected" : "fallback",
  };
}

export async function loadOrderMenuItems(): Promise<MenuItemRecord[]> {
  "use cache";
  cacheTag("menu");
  const { items } = await listMenuItems({ onlyAvailable: true });
  return items;
}

export async function loadPreorderMenuItems(): Promise<MenuItemRecord[]> {
  "use cache";
  cacheTag("menu");
  const { items } = await listMenuItems({
    onlyAvailable: true,
    onlyPreorder: true,
  });
  return items;
}

export async function getPublicSettings(): Promise<PublicSettingsRecord> {
  "use cache";
  cacheTag("settings");
  return getPublicSettingsDirect();
}

export async function loadPublishedReviews(): Promise<GuestReviewRecord[]> {
  "use cache";
  cacheTag("reviews");
  return listGuestReviews(true);
}

const QR_TOKEN_RE = /^[0-9a-f]{16,64}$/i;

export async function loadAllTables(): Promise<TableRecord[]> {
  "use cache";
  cacheTag("tables");
  return listTables();
}

export async function loadTableByToken(
  qrToken: string
): Promise<TableRecord | null> {
  const trimmed = qrToken.trim();
  if (!QR_TOKEN_RE.test(trimmed)) return null;
  const tables = await loadAllTables();
  return tables.find((t) => t.qrToken === trimmed) ?? null;
}
