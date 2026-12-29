"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Ornament } from "@/components/Ornament";
import { StaffLangToggle } from "@/components/StaffLangToggle";
import { tx, useStaffLocale } from "@/lib/staff-i18n";

export function KitchenLogin() {
  const router = useRouter();
  const [locale] = useStaffLocale();
  const [staffName, setStaffName] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/kitchen/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffName, password }),
      });

      if (response.status === 429) {
        setError(
          tx(
            locale,
            "Too many sign-in attempts. Please wait a few minutes.",
            "ზედმეტად ბევრი მცდელობა. გთხოვთ მოიცადოთ რამდენიმე წუთი."
          )
        );
        return;
      }

      if (response.status === 400) {
        setError(
          tx(
            locale,
            "Please enter a valid name (at least 2 characters).",
            "გთხოვთ შეიყვანოთ სწორი სახელი (მინ. 2 სიმბოლო)."
          )
        );
        return;
      }

      if (response.status === 401) {
        setError(
          tx(
            locale,
            "Incorrect kitchen password. Please try again.",
            "სამზარეულოს პაროლი არასწორია. სცადეთ თავიდან."
          )
        );
        return;
      }

      if (!response.ok) {
        setError(
          tx(
            locale,
            "Unable to sign in right now. Please try again.",
            "შესვლა ამჟამად ვერ ხერხდება. სცადეთ თავიდან."
          )
        );
        return;
      }

      router.refresh();
    } catch {
      setError(
        tx(
          locale,
          "Network error. Please try again.",
          "ქსელის შეცდომა. სცადეთ თავიდან."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-noir px-4 py-12">
      <div className="luxury-grain pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-6 shadow-2xl sm:p-10">
        <div className="mb-4 flex justify-end">
          <StaffLangToggle />
        </div>

        <div className="text-center">
          <p className="eyebrow">{tx(locale, "Back of House", "სამზარეულო")}</p>
          <h1 className="mt-3 break-words font-serif text-2xl font-light uppercase tracking-[0.08em] text-ivory sm:text-4xl sm:tracking-[0.2em]">
            {tx(locale, "Kitchen Display", "სამზარეულოს ეკრანი")}
          </h1>
          <Ornament className="mt-5" />
          <p className="mt-5 text-[15px] font-light text-ivory/75">
            {tx(
              locale,
              "Enter your name and kitchen password to manage live table orders.",
              "შეიყვანეთ თქვენი სახელი და სამზარეულოს პაროლი შეკვეთების სამართავად."
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label
              htmlFor="kitchen-staff-name"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              {tx(locale, "Staff Name (optional)", "სახელი (არასავალდებულო)")}
            </label>
            <input
              id="kitchen-staff-name"
              type="text"
              autoFocus
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder={tx(locale, "e.g., Chef Nino", "მაგ., შეფ ნინო")}
              className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-3 text-base font-light text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
            />
          </div>

          <div>
            <label
              htmlFor="kitchen-password"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              {tx(locale, "Password", "პაროლი")}
            </label>
            <input
              id="kitchen-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tx(locale, "Enter password", "შეიყვანეთ პაროლი")}
              className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-3 text-base font-light text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
            />
          </div>

          {error && (
            <p className="rounded-[6px] border border-red-400/35 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-lux-solid w-full cursor-pointer disabled:opacity-60"
          >
            {isSubmitting
              ? tx(locale, "Signing In…", "შესვლა…")
              : tx(locale, "Open Kitchen Board", "სამზარეულოს გახსნა")}
          </button>
        </form>

        <div className="mt-8 border-t border-champagne/15 pt-6 text-center">
          <Link
            href="/"
            prefetch={false}
            className="text-xs uppercase tracking-[0.2em] text-ivory-dim transition-colors hover:text-champagne-light"
          >
            {tx(locale, "← Back to Website", "← ვებგვერდზე დაბრუნება")}
          </Link>
        </div>
      </div>
    </div>
  );
}
