"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useReservationModal } from "./ReservationModalProvider";

export function Navbar({ hasReviews = false }: { hasReviews?: boolean }) {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const { open, settings } = useReservationModal();
  const brandName = settings.restaurantName || "Restaurant";
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 36);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { href: "/#story", label: t("story"), active: false },
    { href: "/#experiences", label: t("experiences"), active: false },
    { href: "/menu", label: t("menu"), active: pathname === "/menu" },
    ...(hasReviews
      ? [{ href: "/#reviews", label: t("reviews"), active: false }]
      : []),
  ];

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-500 ${
          scrolled || mobileOpen
            ? "border-champagne/15 bg-noir/95 backdrop-blur-md"
            : "border-champagne/15 bg-transparent"
        }`}
      >
        {/* Desktop 3-column layout */}
        <div
          className={`mx-auto hidden max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 transition-[height] duration-500 lg:grid xl:gap-6 xl:px-10 ${
            scrolled ? "h-20" : "h-24"
          }`}
        >
          <nav className="flex items-center gap-4 xl:gap-7">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`group relative whitespace-nowrap pb-2 text-[13px] uppercase tracking-[0.12em] transition-colors duration-500 hover:text-champagne-light xl:tracking-[0.2em] ${
                  link.active ? "text-champagne-light" : "text-ivory/80"
                }`}
              >
                {link.label}
                <span
                  className={`double-rule absolute inset-x-0 bottom-0 transition-opacity duration-500 ${
                    link.active
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100"
                  }`}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </nav>

          <Link
            href="/"
            className="flex flex-col items-center gap-2 text-center text-ivory"
          >
            <span className="font-serif text-lg font-light uppercase tracking-[0.22em] xl:text-2xl xl:tracking-[0.3em]">
              {brandName}
            </span>
            <span className="h-1 w-1 rotate-45 bg-champagne" aria-hidden="true" />
          </Link>

          <div className="flex items-center justify-end gap-4 xl:gap-5">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={open}
              className="btn-lux cursor-pointer whitespace-nowrap px-5! py-2.5! xl:px-6!"
            >
              {t("bookCta")}
            </button>
          </div>
        </div>

        {/* Mobile / tablet bar */}
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6 lg:hidden">
          <Link href="/" className="min-w-0 flex-1 text-ivory">
            <span className="block truncate font-serif text-sm font-light uppercase tracking-[0.14em] sm:text-xl sm:tracking-[0.26em]">
              {brandName}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? t("closeMenu") : t("openMenu")}
              aria-expanded={mobileOpen}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory transition-colors duration-500 hover:border-champagne/60"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="square"
              >
                {mobileOpen ? (
                  <path d="M18 6 6 18M6 6l12 12" />
                ) : (
                  <>
                    <path d="M4 7h16" />
                    <path d="M4 12h16" />
                    <path d="M4 17h16" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Fullscreen mobile menu panel (sibling of header to avoid backdrop-filter containing block) */}
      {mobileOpen && (
        <div className="fixed inset-x-0 top-16 bottom-0 z-40 flex flex-col items-center justify-center gap-6 overflow-y-auto bg-noir px-6 py-8 sm:top-20 sm:gap-8 lg:hidden">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className={`text-center font-serif text-2xl font-light transition-colors duration-500 hover:text-champagne-light sm:text-3xl ${
                link.active ? "text-champagne-light" : "text-ivory"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              open();
            }}
            className="btn-lux-solid mt-4 cursor-pointer"
          >
            {t("bookCta")}
          </button>
        </div>
      )}
    </>
  );
}
