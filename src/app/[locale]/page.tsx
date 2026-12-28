import Image from "next/image";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { Footer } from "@/components/Footer";
import { HeroSpotlight } from "@/components/HeroSpotlight";
import { MenuSection } from "@/components/MenuSection";
import { Navbar } from "@/components/Navbar";
import { Ornament } from "@/components/Ornament";
import { Reveal } from "@/components/Reveal";
import { routing } from "@/i18n/routing";
import { loadMenuItems, loadPublishedReviews } from "@/lib/menu";

const EXPERIENCE_IMAGES = [
  "/images/signature-khachapuri.webp",
  "/images/qvevri-wine.jpg",
] as const;

type ExperienceCard = {
  tag: string;
  title: string;
  description: string;
  detail: string;
};

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const [tMarquee, tStory, tExp, tTestimonials, { items }, publishedReviews] =
    await Promise.all([
      getTranslations("Marquee"),
      getTranslations("Story"),
      getTranslations("Experiences"),
      getTranslations("Testimonials"),
      loadMenuItems(),
      loadPublishedReviews(),
    ]);

  const marqueeItems = tMarquee.raw("items") as string[];
  const experienceCards = tExp.raw("cards") as ExperienceCard[];

  return (
    <div className="min-h-screen bg-noir text-ivory">
      <Navbar hasReviews={publishedReviews.length > 0} />

      <main>
        {/* 1. Full-screen hero slider */}
        <HeroSpotlight />

        {/* 2. Static feature strip */}
        <div className="border-y border-champagne/15 bg-noir py-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4">
            {marqueeItems.map((item, idx) => (
              <Fragment key={item}>
                {idx > 0 && (
                  <span
                    className="h-1 w-1 rotate-45 bg-champagne/60"
                    aria-hidden="true"
                  />
                )}
                <span className="font-serif text-lg italic text-ivory/80 sm:text-xl">
                  {item}
                </span>
              </Fragment>
            ))}
          </div>
        </div>

        {/* 3. About */}
        <section id="story" className="bg-noir py-28 sm:py-36">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-16 lg:grid-cols-12">
              <Reveal className="lg:col-span-5">
                <div className="relative">
                  <div
                    className="pointer-events-none absolute -inset-4 hidden border border-champagne/25 sm:block"
                    aria-hidden="true"
                  />
                  <div className="relative aspect-[4/5] overflow-hidden">
                    <Image
                      src="/images/chef-fire.webp"
                      alt={tStory("imageCaption")}
                      fill
                      sizes="(max-width: 1024px) 100vw, 42vw"
                      className="object-cover transition-transform duration-[2000ms] hover:scale-[1.03]"
                    />
                  </div>
                </div>
                <p className="mt-7 text-center text-xs uppercase tracking-[0.2em] text-ivory-dim sm:text-[13px]">
                  {tStory("imageCaption")}
                </p>
              </Reveal>

              <Reveal delay={120} className="lg:col-span-6 lg:col-start-7">
                <p className="eyebrow">{tStory("eyebrow")}</p>
                <h2 className="mt-5 font-serif text-4xl font-light leading-[1.18] text-ivory sm:text-5xl lg:text-[3.5rem]">
                  {tStory("title")}
                </h2>
                <div
                  className="mt-8 h-px w-16 bg-champagne/50"
                  aria-hidden="true"
                />
              </Reveal>
            </div>
          </div>
        </section>

        {/* 4. Spaces */}
        <section
          id="experiences"
          className="border-t border-champagne/10 bg-noir-2 py-28 sm:py-36"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal>
              <div className="mx-auto max-w-2xl text-center">
                <p className="eyebrow">{tExp("eyebrow")}</p>
                <h2 className="mt-5 font-serif text-4xl font-light leading-[1.1] text-ivory sm:text-6xl">
                  {tExp("title")}
                </h2>
                <Ornament className="mt-8" />
                <p className="mt-6 text-base font-light leading-[1.85] text-ivory/80 sm:text-[17px]">
                  {tExp("subtitle")}
                </p>
              </div>
            </Reveal>

            <div className="mt-24 space-y-28 sm:space-y-36">
              {experienceCards.map((card, index) => {
                const isOdd = index % 2 === 1;
                return (
                  <Reveal key={card.title} delay={80}>
                    <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
                      <div
                        className={`lg:col-span-7 ${isOdd ? "lg:order-2" : ""}`}
                      >
                        <div className="relative aspect-[16/10] overflow-hidden">
                          <Image
                            src={EXPERIENCE_IMAGES[index] ?? EXPERIENCE_IMAGES[0]}
                            alt={card.title}
                            fill
                            sizes="(max-width: 1024px) 100vw, 58vw"
                            className="object-cover saturate-[0.9] transition-transform duration-[1800ms] hover:scale-[1.03]"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-5">
                        <p className="flex items-center gap-3">
                          <span className="font-serif text-base tracking-[0.25em] text-champagne/80">
                            0{index + 1}
                          </span>
                          <span className="text-champagne/50" aria-hidden="true">
                            ·
                          </span>
                          <span className="eyebrow">{card.tag}</span>
                        </p>
                        <h3 className="mt-4 font-serif text-3xl font-light text-ivory sm:text-4xl">
                          {card.title}
                        </h3>
                        <p className="mt-6 text-base font-light leading-[1.85] text-ivory/85 sm:text-[17px]">
                          {card.description}
                        </p>
                        <p className="mt-8 border-l border-champagne/40 pl-4 font-serif text-lg italic text-ivory/85 sm:text-xl">
                          {card.detail}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. Live 2-column Menu preview */}
        <MenuSection items={items} />

        {/* 6. Verified Guest Feedback — ONLY shown when real reviews are approved in Admin */}
        {publishedReviews.length > 0 && (
          <section
            id="reviews"
            className="border-t border-champagne/10 bg-noir-2 py-28 sm:py-36"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <Reveal>
                <div className="mx-auto max-w-2xl text-center">
                  <p className="eyebrow">{tTestimonials("eyebrow")}</p>
                  <h2 className="mt-5 font-serif text-4xl font-light leading-[1.1] text-ivory sm:text-6xl">
                    {tTestimonials("title")}
                  </h2>
                  <Ornament className="mt-8" />
                </div>
              </Reveal>

              <div className="mt-20 grid gap-12 md:grid-cols-2 lg:grid-cols-3">
                {publishedReviews.map((review, idx) => (
                  <Reveal key={review.id} delay={idx * 70}>
                    <div className="rounded-[6px] border border-champagne/20 bg-noir p-8 text-center">
                      <p className="text-lg tracking-[0.2em] text-champagne">
                        {"★".repeat(review.rating)}
                        {"☆".repeat(Math.max(0, 5 - review.rating))}
                      </p>
                      {review.comment && (
                        <p className="mt-5 font-serif text-xl font-light italic leading-relaxed text-ivory/95">
                          “{review.comment}”
                        </p>
                      )}
                      <div
                        className="mx-auto mt-6 h-px w-8 bg-champagne/50"
                        aria-hidden="true"
                      />
                      <p className="mt-4 text-xs uppercase tracking-[0.22em] text-champagne-light">
                        {review.guestName || `Table ${review.tableCode}`}
                      </p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <Footer locale={locale} currentPath="/" />
    </div>
  );
}
