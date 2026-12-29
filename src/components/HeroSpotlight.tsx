"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { FlankedTitle } from "./FlankedTitle";
import { GridLines } from "./GridLines";
import { useReservationModal } from "./ReservationModalProvider";

type HeroSlide = {
  eyebrow: string;
  title: string;
  subtitle: string;
};

const HERO_IMAGES = [
  "/images/hero-dining.jpg",
  "/images/qvevri-wine.jpg",
  "/images/signature-khachapuri.webp",
] as const;

export function HeroSpotlight() {
  const locale = useLocale();
  const t = useTranslations("Hero");
  const { open } = useReservationModal();
  const slides = t.raw("slides") as HeroSlide[];
  const [active, setActive] = useState(0);
  const isGeorgian = locale === "ka";

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(
      () => setActive((a) => (a + 1) % slides.length),
      7000
    );
    return () => window.clearTimeout(id);
  }, [active, slides.length]);

  function go(delta: number) {
    setActive((a) => (a + delta + slides.length) % slides.length);
  }

  const slide = slides[active] ?? slides[0];

  return (
    <section className="relative flex min-h-[100svh] flex-col overflow-hidden bg-noir">
      {/* Stacked crossfading slide backgrounds */}
      {HERO_IMAGES.map((src, i) => (
        <div
          key={src}
          className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-[1600ms] ease-in-out ${
            i === active ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden="true"
        >
          <Image
            src={src}
            alt=""
            fill
            priority={i === 0}
            sizes="100vw"
            className="animate-hero-bg object-cover object-center opacity-60 brightness-[0.55] saturate-[0.85]"
          />
        </div>
      ))}

      {/* Overlays & architectural grid lines */}
      <div className="pointer-events-none absolute inset-0 bg-noir/40" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-noir/70 via-noir/10 to-noir"
        aria-hidden="true"
      />
      <div className="luxury-grain pointer-events-none absolute inset-0" aria-hidden="true" />
      <GridLines />

      {/* Centered slide content — remounted via key to replay entrance animation */}
      <div
        key={active}
        className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pt-24 pb-24 text-center sm:px-10 sm:pt-32 sm:pb-32"
      >
        <p className="script-eyebrow animate-hero-text text-xl sm:text-4xl">
          {slide.eyebrow}
        </p>

        <div
          className="animate-hero-text mt-4 max-w-full sm:mt-5"
          style={{ animationDelay: "150ms" }}
        >
          <FlankedTitle
            as="h1"
            className={
              isGeorgian
                ? "break-words text-[clamp(1.65rem,6.8vw,2.25rem)] leading-[1.25] tracking-[0.04em] sm:text-5xl sm:tracking-[0.12em] xl:text-6xl"
                : "break-words text-[clamp(1.85rem,7.5vw,2.5rem)] leading-[1.15] tracking-[0.08em] sm:text-6xl sm:tracking-[0.22em] lg:text-7xl xl:text-[5.5rem]"
            }
          >
            {slide.title}
          </FlankedTitle>
        </div>

        <p
          className="animate-hero-text mt-5 max-w-2xl text-[15px] font-light leading-[1.7] text-ivory/90 sm:mt-8 sm:text-xl sm:leading-[1.8]"
          style={{ animationDelay: "300ms" }}
        >
          {slide.subtitle}
        </p>

        <div
          className="animate-hero-text mt-8 flex w-full max-w-xs flex-col gap-3 sm:mt-12 sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center sm:gap-4"
          style={{ animationDelay: "450ms" }}
        >
          <button
            type="button"
            onClick={open}
            className="btn-lux-solid cursor-pointer"
          >
            {t("primaryCta")}
          </button>
          <a href="#menu" className="btn-lux">
            {t("secondaryCta")}
          </a>
        </div>
      </div>

      {/* Previous / Next slide arrows */}
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label={t("prevSlide")}
        className="absolute top-1/2 left-4 z-20 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center text-champagne/70 transition-colors duration-500 hover:text-champagne-light md:flex xl:left-10"
      >
        <svg
          className="h-7 w-7"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          aria-hidden="true"
        >
          <path d="M15 4 7 12l8 8" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => go(1)}
        aria-label={t("nextSlide")}
        className="absolute top-1/2 right-4 z-20 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center text-champagne/70 transition-colors duration-500 hover:text-champagne-light md:flex xl:right-10"
      >
        <svg
          className="h-7 w-7"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          aria-hidden="true"
        >
          <path d="m9 4 8 8-8 8" />
        </svg>
      </button>

      {/* Numbered slide indicators with double gold underline */}
      <div className="absolute inset-x-0 bottom-6 z-20 flex justify-center gap-6 sm:bottom-10 sm:gap-8">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setActive(i)}
            aria-label={t("goToSlide", { number: i + 1 })}
            aria-current={i === active}
            className={`group relative cursor-pointer pb-3 text-sm tracking-[0.26em] transition-colors duration-500 ${
              i === active ? "text-champagne-light" : "text-ivory/50 hover:text-ivory"
            }`}
          >
            0{i + 1}
            <span
              className={`double-rule absolute inset-x-0 bottom-0 transition-opacity duration-500 ${
                i === active
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-60"
              }`}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </section>
  );
}
