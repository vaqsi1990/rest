"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  formatPrice,
  pickLocalizedText,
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

                return (
                  <article key={item.slug}>
                    <div className="flex items-center gap-4">
                      <h3 className="min-w-0 font-sans text-[15px] font-normal uppercase tracking-[0.18em] text-champagne-light sm:text-base">
                        {name}
                      </h3>
                      <span
                        className="double-rule min-w-8 flex-1"
                        aria-hidden="true"
                      />
                      <span className="shrink-0 font-sans text-base font-normal tracking-[0.08em] text-champagne-light sm:text-[17px]">
                        {formatPrice(item.priceGel)} {tMenu("currency")}
                      </span>
                    </div>

                    <p className="mt-2.5 text-[15px] font-light leading-relaxed text-ivory/90 sm:text-base">
                      {description}
                    </p>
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
