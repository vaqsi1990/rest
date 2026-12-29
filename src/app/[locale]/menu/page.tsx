import type { Metadata } from "next";
import Image from "next/image";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { FlankedTitle } from "@/components/FlankedTitle";
import { Footer } from "@/components/Footer";
import { GridLines } from "@/components/GridLines";
import { Navbar } from "@/components/Navbar";
import { Reveal } from "@/components/Reveal";
import { TakeawayButtonAndModal } from "@/components/TakeawayOrderModal";
import { routing, type AppLocale } from "@/i18n/routing";
import {
  formatMenuItemPriceRange,
  formatPrice,
  getPublicSettings,
  GROUP_ORDER,
  loadMenuItems,
  loadPublishedReviews,
  normalizeCategory,
  pickLocalizedText,
  pickVariantLabel,
  type LocalizedMenuItem,
  type MenuGroupKey,
} from "@/lib/menu";
import { isNextImageOptimizable } from "@/lib/menu-helpers";

const BAND_IMAGES = [
  "/images/signature-khachapuri.webp",
  "/images/qvevri-wine.jpg",
  "/images/private-cellar.jpg",
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    return {};
  }
  const [t, settings] = await Promise.all([
    getTranslations({ locale, namespace: "Menu" }),
    getPublicSettings(),
  ]);
  return {
    title: `${t("pageMetaTitle")} — ${settings.restaurantName}`,
    description: t("pageMetaDescription"),
  };
}

export default async function MenuPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const appLocale = locale as AppLocale;

  const [tMenu, tCat, tDiet, { items }, settings, publishedReviews] =
    await Promise.all([
      getTranslations("Menu"),
      getTranslations("Categories"),
      getTranslations("Dietary"),
      loadMenuItems(),
      getPublicSettings(),
      loadPublishedReviews(),
    ]);

  const buckets: Record<MenuGroupKey, LocalizedMenuItem[]> = {
    starters: [],
    mains: [],
    desserts: [],
    non_alcohol_drinks: [],
    alcohol_drinks: [],
  };

  for (const item of items) {
    buckets[normalizeCategory(item.category)].push(item);
  }

  const groups = GROUP_ORDER.filter((key) => buckets[key].length > 0).map(
    (key) => ({
      key,
      items: buckets[key],
    })
  );

  return (
    <div className="min-h-screen bg-noir text-ivory">
      <Navbar hasReviews={publishedReviews.length > 0} />

      <main>
        {/* 1. Hero banner */}
        <section className="relative flex h-[40vh] max-h-[500px] min-h-[280px] items-center justify-center overflow-hidden bg-noir pt-16 sm:h-[48vh] sm:min-h-[360px] sm:pt-20">
          <Image
            src="/images/chef-fire.webp"
            alt=""
            fill
            priority
            sizes="100vw"
            className="pointer-events-none object-cover object-center opacity-60 brightness-[0.65] saturate-[0.9]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-noir/45"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-noir/70 via-noir/20 to-noir"
            aria-hidden="true"
          />
          <div
            className="luxury-grain pointer-events-none absolute inset-0"
            aria-hidden="true"
          />
          <GridLines />

          <div className="relative z-10 px-4 text-center sm:px-6">
            <FlankedTitle
              as="h1"
              className="text-[clamp(1.6rem,6.8vw,2.25rem)] tracking-[0.08em] sm:text-5xl sm:tracking-[0.28em] lg:text-6xl"
            >
              {tMenu("pageTitle")}
            </FlankedTitle>
            {settings.takeawayEnabled && (
              <div className="mt-6 sm:mt-8">
                <TakeawayButtonAndModal />
              </div>
            )}
          </div>
        </section>

        {/* 2. Quick-jump category bar */}
        {groups.length > 1 && (
          <nav
            aria-label="Menu categories"
            className="sticky top-16 z-30 border-y border-champagne/15 bg-noir/95 backdrop-blur-md sm:top-20"
          >
            <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2.5 sm:justify-center sm:px-6 sm:py-3 lg:px-8">
              {groups.map((group) => (
                <a
                  key={group.key}
                  href={`#cat-${group.key}`}
                  className="inline-flex shrink-0 items-center gap-2 rounded-[6px] border border-champagne/25 bg-noir-2/80 px-3 py-1.5 text-[11px] uppercase tracking-[0.08em] text-ivory/85 transition-colors hover:border-champagne hover:bg-champagne/15 hover:text-champagne-light sm:px-4 sm:py-2 sm:text-xs sm:tracking-[0.16em]"
                >
                  <span>{tCat(group.key)}</span>
                  <span className="text-[11px] text-champagne/80">
                    {group.items.length}
                  </span>
                </a>
              ))}
            </div>
          </nav>
        )}

        {/* 3. Full menu courses */}
        {groups.map((group, idx) => {
          const isLast = idx === groups.length - 1;
          return (
            <Fragment key={group.key}>
              <section
                id={`cat-${group.key}`}
                className="relative scroll-mt-32 bg-noir py-14 sm:scroll-mt-36 sm:py-24 lg:py-32"
              >
                <GridLines />

                <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
                  <Reveal>
                    <div className="text-center">
                      <p className="script-eyebrow text-xl sm:text-3xl">
                        {tMenu(`groupScripts.${group.key}`)}
                      </p>
                      <div className="mt-2">
                        <FlankedTitle
                          as="h2"
                          className="text-[clamp(1.375rem,5.8vw,1.9rem)] tracking-[0.06em] sm:text-4xl sm:tracking-[0.24em]"
                        >
                          {tCat(group.key)}
                        </FlankedTitle>
                      </div>
                    </div>
                  </Reveal>

                  <Reveal delay={80}>
                    <div className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2 sm:mt-16 sm:gap-x-16 sm:gap-y-10 xl:gap-x-20">
                      {group.items.map((item) => {
                        const name = pickLocalizedText(
                          appLocale,
                          item.nameKa,
                          item.nameRu,
                          item.nameEn
                        );
                        const description = pickLocalizedText(
                          appLocale,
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
                          <article key={item.slug} className="flex gap-3 sm:gap-4">
                            {item.imageUrl && (
                              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[6px] border border-champagne/20 sm:h-28 sm:w-28">
                                <Image
                                  src={item.imageUrl}
                                  alt={name}
                                  fill
                                  sizes="(max-width: 640px) 64px, 112px"
                                  quality={85}
                                  unoptimized={!isNextImageOptimizable(item.imageUrl)}
                                  className="object-cover"
                                />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2 sm:items-center sm:gap-3">
                                <h3 className="min-w-0 break-words font-sans text-[14px] font-normal uppercase tracking-[0.06em] text-champagne-light sm:text-base sm:tracking-[0.16em]">
                                  {name}
                                </h3>
                                <span
                                  className="double-rule hidden min-w-6 flex-1 sm:block"
                                  aria-hidden="true"
                                />
                                <span className="shrink-0 font-sans text-sm font-normal tracking-[0.04em] text-champagne-light sm:text-[17px] sm:tracking-[0.08em]">
                                  {priceDisplay}
                                </span>
                              </div>

                              <p className="mt-1.5 text-[14px] font-light leading-relaxed text-ivory/90 sm:mt-2 sm:text-[15px]">
                                {description}
                              </p>

                              {(item.variants.length > 0 ||
                                item.pricingUnit === "piece" ||
                                item.dietaryTags.length > 0 ||
                                item.modifiers.length > 0 ||
                                (item.availableFrom && item.availableUntil)) && (
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {item.variants.map((v) => (
                                    <span
                                      key={v.key}
                                      className="rounded-[4px] border border-champagne/25 bg-noir-2 px-2 py-0.5 text-[11px] tracking-wider text-ivory/80"
                                    >
                                      {pickVariantLabel(appLocale, v)} ·{" "}
                                      <span className="text-champagne-light">
                                        {formatPrice(v.priceGel)}{" "}
                                        {tMenu("currency")}
                                      </span>
                                    </span>
                                  ))}
                                  {item.pricingUnit === "piece" && (
                                    <span className="rounded-[4px] border border-champagne/30 bg-champagne/10 px-2 py-0.5 text-[11px] uppercase tracking-wider text-champagne-light">
                                      {tMenu("minPieces", {
                                        count: item.minQuantity,
                                      })}
                                    </span>
                                  )}
                                  {item.dietaryTags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded-[4px] border border-ivory/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-ivory/65"
                                    >
                                      {tDiet(tag)}
                                    </span>
                                  ))}
                                  {item.modifiers.length > 0 && (
                                    <span className="rounded-[4px] border border-emerald-400/25 px-2 py-0.5 text-[10px] uppercase tracking-wider text-emerald-200/80">
                                      {tMenu("modifiersHint")}
                                    </span>
                                  )}
                                  {item.availableFrom && item.availableUntil && (
                                    <span className="rounded-[4px] border border-amber-400/25 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-200/80">
                                      {tMenu("availableWindow", {
                                        from: item.availableFrom,
                                        until: item.availableUntil,
                                      })}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </Reveal>
                </div>
              </section>

              {!isLast && (
                <div
                  className="relative h-44 overflow-hidden sm:h-72 lg:h-[26rem]"
                  aria-hidden="true"
                >
                  <Image
                    src={BAND_IMAGES[idx % BAND_IMAGES.length]}
                    alt=""
                    fill
                    sizes="100vw"
                    className="object-cover object-center brightness-[0.8] saturate-[0.95]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-noir/50 via-transparent to-noir/50" />
                </div>
              )}
            </Fragment>
          );
        })}
      </main>

      <Footer locale={locale} currentPath="/menu" />
    </div>
  );
}
