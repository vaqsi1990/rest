"use client";

import { useState, type FormEvent } from "react";
import { tx, useStaffLocale } from "@/lib/staff-i18n";

export function PasswordManager({
  hasCustomAdminPassword,
  hasCustomKitchenPassword,
  onToast,
  onUpdated,
  onUnauthorized,
}: {
  hasCustomAdminPassword: boolean;
  hasCustomKitchenPassword: boolean;
  onToast: (type: "success" | "error", msg: string) => void;
  onUpdated: (adminUpdated: boolean, kitchenUpdated: boolean) => void;
  onUnauthorized: () => void;
}) {
  const [locale] = useStaffLocale();
  const [currentAdminPassword, setCurrentAdminPassword] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newKitchenPassword, setNewKitchenPassword] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/passwords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentAdminPassword,
          newAdminPassword,
          newKitchenPassword,
        }),
      });
      const d = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        updatedAdmin?: boolean;
        updatedKitchen?: boolean;
      } | null;
      if (res.status === 401 && d?.error === "unauthorized") {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        onToast(
          "error",
          d?.message ??
            tx(
              locale,
              "Could not update passwords.",
              "პაროლების განახლება ვერ მოხერხდა."
            )
        );
        return;
      }
      setCurrentAdminPassword("");
      setNewAdminPassword("");
      setNewKitchenPassword("");
      onUpdated(Boolean(d?.updatedAdmin), Boolean(d?.updatedKitchen));
      onToast(
        "success",
        tx(
          locale,
          "Passwords updated securely.",
          "პაროლები უსაფრთხოდ განახლდა."
        )
      );
    } catch {
      onToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-8 max-w-4xl space-y-5 rounded-[6px] border border-champagne/20 bg-noir-2 p-7 sm:p-10"
    >
      <div>
        <h3 className="font-serif text-2xl font-light text-ivory">
          {tx(locale, "Staff Passwords", "პერსონალის პაროლები")}
        </h3>
        <p className="mt-1 text-xs text-ivory-dim">
          {tx(
            locale,
            "Stored as salted scrypt hashes in the database.",
            "ინახება დაშიფრულად (scrypt) მონაცემთა ბაზაში."
          )}{" "}
          {tx(locale, "Admin", "ადმინი")}:{" "}
          {hasCustomAdminPassword
            ? tx(locale, "Custom", "შეცვლილი")
            : tx(locale, "Default (.env)", "ნაგულისხმევი (.env)")}{" "}
          · {tx(locale, "Kitchen", "სამზარეულო")}:{" "}
          {hasCustomKitchenPassword
            ? tx(locale, "Custom", "შეცვლილი")
            : tx(locale, "Default (.env)", "ნაგულისხმევი (.env)")}
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
            {tx(locale, "Current Admin Password", "მიმდინარე ადმინ პაროლი")}
          </label>
          <input
            type="password"
            required
            value={currentAdminPassword}
            onChange={(e) => setCurrentAdminPassword(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
            {tx(locale, "New Admin Password", "ახალი ადმინ პაროლი")}
          </label>
          <input
            type="password"
            placeholder={tx(locale, "Leave blank to keep", "ცარიელი = არ შეიცვლება")}
            value={newAdminPassword}
            onChange={(e) => setNewAdminPassword(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
            {tx(locale, "New Kitchen Password", "ახალი სამზარეულოს პაროლი")}
          </label>
          <input
            type="password"
            placeholder={tx(locale, "Leave blank to keep", "ცარიელი = არ შეიცვლება")}
            value={newKitchenPassword}
            onChange={(e) => setNewKitchenPassword(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="btn-lux cursor-pointer disabled:opacity-50"
        >
          {saving
            ? tx(locale, "Updating…", "განახლება…")
            : tx(locale, "Update Passwords", "პაროლების განახლება")}
        </button>
      </div>
    </form>
  );
}
