"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  formatMenuItemPriceRange,
  formatPrice,
  isNextImageOptimizable,
  pickLocalizedText,
  pickVariantLabel,
  type LocalizedMenuItem,
} from "@/lib/menu-helpers";
import { FlankedTitle } from "./FlankedTitle";
import { GridLines } from "./GridLines";
import { Reveal } from "./Reveal";

export type { LocalizedMenuItem };

const PREVIEW_COUNT = 6;

export function MenuSection({ items }: { items: LocalizedMenuItem[] }) {
  const locale = useLocale() as AppLocale;
  const tMenu = useTranslations("Menu");
  const tDiet = useTranslations("Dietary");

  const previewItems = useMemo(() => {
    const featured = items.filter((item) => item.isFeatured);
    const others = items.filter((item) => !item.isFeatured);
    return [...featured, ...others].slice(0, PREVIEW_COUNT);
  }, [items]);

  return (
    <section
      id="menu"
      className="relative border-t border-champagne/10 bg-noir py-32 sm:py-40"
    >
      <GridLines />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="text-center">
            <p className="script-eyebrow text-2xl sm:text-4xl">
              {tMenu("eyebrow")}
            </p>
            <div className="mt-3">
              <FlankedTitle className="text-3xl tracking-[0.14em] sm:text-5xl sm:tracking-[0.24em] lg:text-6xl">
                {tMenu("title")}
              </FlankedTitle>
            </div>
          </div>
        </Reveal>

        <Reveal delay={80}>
          <div className="relative mx-auto mt-16 max-w-6xl">
            <div className="grid gap-x-16 gap-y-10 md:grid-cols-2 xl:gap-x-20">
              {previewItems.map((item) => {
                const name = pickLocalizedText(
                  locale,
                  item.nameKa,
                  item.nameRu,
                  item.nameEn
                );
                const description = pickLocalizedText(
                  locale,
                  item.descriptionKa,
                  item.descriptionRu,
                  item.descriptionEn
                );
                const priceDisplay = formatMenuItemPriceRange(
                  item,
                  tMenu("currency"),
                  tMenu("perPieceUnit")
                );

                return (
                  <article key={item.slug} className="flex gap-4">
                    {item.imageUrl && (
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[6px] border border-champagne/20 sm:h-24 sm:w-24">
                        <Image
                          src={item.imageUrl}
                          alt={name}
                          fill
                          sizes="(max-width: 640px) 80px, 96px"
                          quality={85}
                          unoptimized={!isNextImageOptimizable(item.imageUrl)}
                          className="object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="min-w-0 font-sans text-[15px] font-normal uppercase tracking-[0.18em] text-champagne-light sm:text-base">
                          {name}
                        </h3>
                        <span
                          className="double-rule min-w-6 flex-1"
                          aria-hidden="true"
                        />
                        <span className="shrink-0 font-sans text-base font-normal tracking-[0.08em] text-champagne-light sm:text-[17px]">
                          {priceDisplay}
                        </span>
                      </div>

                      <p className="mt-2 text-[15px] font-light leading-relaxed text-ivory/90">
                        {description}
                      </p>

                      {(item.variants.length > 0 ||
                        item.pricingUnit === "piece" ||
                        item.dietaryTags.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {item.variants.map((v) => (
                            <span
                              key={v.key}
                              className="rounded-[4px] border border-champagne/25 bg-noir-2 px-2 py-0.5 text-[11px] tracking-wider text-ivory/80"
                            >
                              {pickVariantLabel(locale, v)} ·{" "}
                              <span className="text-champagne-light">
                                {formatPrice(v.priceGel)} {tMenu("currency")}
                              </span>
                            </span>
                          ))}
                          {item.pricingUnit === "piece" && (
                            <span className="rounded-[4px] border border-champagne/30 bg-champagne/10 px-2 py-0.5 text-[11px] uppercase tracking-wider text-champagne-light">
                              {tMenu("minPieces", { count: item.minQuantity })}
                            </span>
                          )}
                          {item.dietaryTags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-[4px] border border-ivory/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-ivory/65"
                            >
                              {tDiet(tag)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-16 flex justify-center">
              <Link href="/menu" className="btn-lux">
                {tMenu("viewAll")}
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
