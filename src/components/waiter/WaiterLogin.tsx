"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Ornament } from "@/components/Ornament";
import { StaffLangToggle } from "@/components/StaffLangToggle";
import { tx, useStaffLocale } from "@/lib/staff-i18n";

export function WaiterLogin() {
  const router = useRouter();
  const [locale] = useStaffLocale();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/waiter/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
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
            "Please enter both your username and password.",
            "გთხოვთ შეიყვანოთ მომხმარებლის სახელი და პაროლი."
          )
        );
        return;
      }

      if (response.status === 401) {
        setError(
          tx(
            locale,
            "Invalid username, password, or deactivated account.",
            "არასწორი სახელი, პაროლი ან გათიშული ანგარიში."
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
      <div
        className="luxury-grain pointer-events-none absolute inset-0"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-6 shadow-2xl sm:p-10">
        <div className="mb-4 flex justify-end">
          <StaffLangToggle />
        </div>

        <div className="text-center">
          <p className="eyebrow">{tx(locale, "Front of House", "დარბაზი")}</p>
          <h1 className="mt-3 break-words font-serif text-2xl font-light uppercase tracking-[0.08em] text-ivory sm:text-4xl sm:tracking-[0.2em]">
            {tx(locale, "Waiter Dashboard", "მიმტანის პანელი")}
          </h1>
          <Ornament className="mt-5" />
          <p className="mt-5 text-[15px] font-light text-ivory/75">
            {tx(
              locale,
              "Sign in with your personal waiter account to serve orders, handle calls, and manage tables.",
              "შედით თქვენი მიმტანის ანგარიშით შეკვეთების მისატანად, გამოძახებებისა და მაგიდების სამართავად."
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label
              htmlFor="waiter-username"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              {tx(locale, "Username", "მომხმარებლის სახელი")}
            </label>
            <input
              id="waiter-username"
              type="text"
              autoFocus
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={tx(locale, "e.g., waiter", "მაგ., waiter")}
              className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-3 text-base font-light text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
            />
          </div>

          <div>
            <label
              htmlFor="waiter-password"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              {tx(locale, "Password", "პაროლი")}
            </label>
            <input
              id="waiter-password"
              type="password"
              required
              autoComplete="current-password"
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
              : tx(locale, "Open Waiter Dashboard", "მიმტანის პანელის გახსნა")}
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
