import type { AppLocale } from "@/i18n/routing";

export type LocalizedMenuItem = {
  slug: string;
  category: string;
  priceGel: string;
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

export function formatPrice(priceGel: string): string {
  const n = Number(priceGel);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
