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
import { getSettings, listMenuItems } from "./store";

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

export async function getPublicSettings() {
  "use cache";
  cacheTag("settings");
  return getSettings();
}
