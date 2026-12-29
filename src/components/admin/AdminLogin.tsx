"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Ornament } from "@/components/Ornament";
import { StaffLangToggle } from "@/components/StaffLangToggle";
import { tx, useStaffLocale } from "@/lib/staff-i18n";

export function AdminLogin() {
  const router = useRouter();
  const [locale] = useStaffLocale();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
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

      if (response.status === 401) {
        setError(
          tx(
            locale,
            "Incorrect password. Please try again.",
            "არასწორი პაროლი. სცადეთ თავიდან."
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

      <div className="relative z-10 w-full max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-6 shadow-[0_32px_90px_rgba(0,0,0,0.75)] sm:p-10">
        <div className="mb-4 flex justify-end">
          <StaffLangToggle />
        </div>

        <div className="text-center">
          <p className="eyebrow">{tx(locale, "Management", "მართვა")}</p>
          <h1 className="mt-3 break-words font-serif text-2xl font-light uppercase tracking-[0.08em] text-ivory sm:text-4xl sm:tracking-[0.2em]">
            {tx(locale, "Admin Console", "ადმინ პანელი")}
          </h1>
          <Ornament className="mt-5" />
          <p className="mt-5 text-[15px] font-light text-ivory/75">
            {tx(
              locale,
              "Enter your administrator password to manage reservations, menu items, and restaurant settings.",
              "შეიყვანეთ ადმინისტრატორის პაროლი ჯავშნების, მენიუსა და პარამეტრების სამართავად."
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          <div>
            <label
              htmlFor="admin-password"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              {tx(locale, "Password", "პაროლი")}
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tx(locale, "Enter password", "შეიყვანეთ პაროლი")}
                className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-3 pr-12 text-base font-light text-ivory outline-none transition-colors placeholder:text-ivory/35 focus:border-champagne"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? tx(locale, "Hide password", "პაროლის დამალვა")
                    : tx(locale, "Show password", "პაროლის ჩვენება")
                }
                className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-ivory/60 transition-colors hover:text-champagne-light"
              >
                {showPassword ? (
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
                    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    <path d="M1 1l22 22" />
                  </svg>
                ) : (
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-[6px] border border-red-400/35 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-lux-solid w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? tx(locale, "Signing In…", "შესვლა…")
              : tx(locale, "Sign In", "შესვლა")}
          </button>
        </form>

        <div className="mt-8 border-t border-champagne/15 pt-6 text-center">
          <Link
            href="/"
            prefetch={false}
            className="text-xs uppercase tracking-[0.22em] text-ivory-dim transition-colors hover:text-champagne-light"
          >
            {tx(locale, "← Back to Website", "← ვებგვერდზე დაბრუნება")}
          </Link>
        </div>
      </div>
    </div>
  );
}
