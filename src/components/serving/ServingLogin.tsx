"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Ornament } from "@/components/Ornament";

export function ServingLogin() {
  const router = useRouter();
  const [staffName, setStaffName] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/serving/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffName, password }),
      });

      if (response.status === 400) {
        setError("Please enter your name (at least 2 characters).");
        return;
      }

      if (response.status === 401) {
        setError("Incorrect serving staff password. Please try again.");
        return;
      }

      if (!response.ok) {
        setError("Unable to sign in right now. Please try again.");
        return;
      }

      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-noir px-4 py-12">
      <div className="luxury-grain pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md rounded-[6px] border border-champagne/25 bg-noir-2 p-8 shadow-2xl sm:p-10">
        <div className="text-center">
          <p className="eyebrow">Front of House</p>
          <h1 className="mt-3 font-serif text-3xl font-light uppercase tracking-[0.2em] text-ivory sm:text-4xl">
            Serving Desk
          </h1>
          <Ornament className="mt-5" />
          <p className="mt-5 text-[15px] font-light text-ivory/75">
            Sign in with your name to view ready orders and record table delivery.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label
              htmlFor="server-name"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              Your Name
            </label>
            <input
              id="server-name"
              type="text"
              required
              autoFocus
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="e.g., Waiter Giorgi"
              className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-3 text-base font-light text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
            />
          </div>

          <div>
            <label
              htmlFor="server-password"
              className="mb-2 block text-xs uppercase tracking-[0.2em] text-champagne"
            >
              Password
            </label>
            <input
              id="server-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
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
            {isSubmitting ? "Signing In…" : "Open Serving Desk"}
          </button>
        </form>

        <div className="mt-8 border-t border-champagne/15 pt-6 text-center">
          <Link
            href="/"
            prefetch={false}
            className="text-xs uppercase tracking-[0.22em] text-ivory-dim hover:text-champagne-light"
          >
            ← Back to Website
          </Link>
        </div>
      </div>
    </div>
  );
}
