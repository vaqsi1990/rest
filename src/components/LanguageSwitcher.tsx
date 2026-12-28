"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

const LOCALE_OPTIONS: {
  code: AppLocale;
  short: string;
  native: string;
  tag: string;
}[] = [
  { code: "ka", short: "ქარ", native: "ქართული", tag: "KA" },
  { code: "ru", short: "РУС", native: "Русский", tag: "RU" },
  { code: "en", short: "ENG", native: "English", tag: "EN" },
];

export function LanguageSwitcher() {
  const activeLocale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("Nav");
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  const currentOption =
    LOCALE_OPTIONS.find((opt) => opt.code === activeLocale) ??
    LOCALE_OPTIONS[0];

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function handleSelect(nextLocale: AppLocale) {
    setIsOpen(false);
    if (nextLocale === activeLocale) return;
    startTransition(() => {
      router.replace(pathname, { locale: nextLocale });
    });
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={isPending}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t("languageLabel")}
        className={`inline-flex cursor-pointer items-center gap-2 rounded-[6px] border px-3 py-2 text-xs uppercase tracking-[0.15em] text-ivory/85 transition-colors duration-500 hover:border-champagne/60 disabled:opacity-60 ${
          isOpen ? "border-champagne/60 text-champagne-light" : "border-champagne/25"
        }`}
      >
        <span>{currentOption.short}</span>
        <svg
          className={`h-3 w-3 text-champagne/80 transition-transform duration-300 ${
            isOpen ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
        <ul
          role="listbox"
          aria-label={t("languageLabel")}
          className="animate-dropdown-in absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-[6px] border border-champagne/20 bg-noir-2 shadow-[0_24px_60px_rgba(0,0,0,0.7)]"
        >
          {LOCALE_OPTIONS.map((option) => {
            const isActive = option.code === activeLocale;
            return (
              <li key={option.code} role="option" aria-selected={isActive}>
                <button
                  type="button"
                  onClick={() => handleSelect(option.code)}
                  className={`flex w-full cursor-pointer items-center justify-between px-5 py-3 text-left text-[15px] font-light transition-colors duration-300 ${
                    isActive
                      ? "text-champagne-light"
                      : "text-ivory/75 hover:bg-white/[0.03] hover:text-ivory"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`h-1.5 w-1.5 rotate-45 ${
                        isActive ? "bg-champagne" : "bg-transparent"
                      }`}
                      aria-hidden="true"
                    />
                    <span>{option.native}</span>
                  </span>
                  <span className="text-xs tracking-[0.2em] text-ivory-dim">
                    {option.tag}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
