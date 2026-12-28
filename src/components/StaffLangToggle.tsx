"use client";

import { useStaffLocale, type StaffLocale } from "@/lib/staff-i18n";

export function StaffLangToggle({ className = "" }: { className?: string }) {
  const [locale, setLocale] = useStaffLocale();

  const btn = (code: StaffLocale, label: string) => (
    <button
      key={code}
      type="button"
      onClick={() => setLocale(code)}
      aria-pressed={locale === code}
      className={`cursor-pointer rounded-[4px] px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider transition-colors ${
        locale === code
          ? "bg-champagne text-noir"
          : "text-ivory/70 hover:text-champagne-light"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex items-center gap-0.5 rounded-[6px] border border-champagne/25 bg-noir p-0.5 ${className}`}
    >
      {btn("en", "EN")}
      {btn("ka", "ქარ")}
    </div>
  );
}
