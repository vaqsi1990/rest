"use client";

import { useState, type FormEvent } from "react";

export function PasswordManager({
  hasCustomAdminPassword,
  hasCustomKitchenPassword,
  onToast,
  onUpdated,
}: {
  hasCustomAdminPassword: boolean;
  hasCustomKitchenPassword: boolean;
  onToast: (type: "success" | "error", msg: string) => void;
  onUpdated: (adminUpdated: boolean, kitchenUpdated: boolean) => void;
}) {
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
        message?: string;
        updatedAdmin?: boolean;
        updatedKitchen?: boolean;
      } | null;
      if (!res.ok) {
        onToast("error", d?.message ?? "Could not update passwords.");
        return;
      }
      setCurrentAdminPassword("");
      setNewAdminPassword("");
      setNewKitchenPassword("");
      onUpdated(Boolean(d?.updatedAdmin), Boolean(d?.updatedKitchen));
      onToast("success", "Passwords updated securely.");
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
          Staff Passwords
        </h3>
        <p className="mt-1 text-xs text-ivory-dim">
          Stored as salted scrypt hashes in the database. Admin:{" "}
          {hasCustomAdminPassword ? "Custom" : "Default (.env)"} · Kitchen:{" "}
          {hasCustomKitchenPassword ? "Custom" : "Default (.env)"}
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
            Current Admin Password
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
            New Admin Password
          </label>
          <input
            type="password"
            placeholder="Leave blank to keep"
            value={newAdminPassword}
            onChange={(e) => setNewAdminPassword(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
            New Kitchen Password
          </label>
          <input
            type="password"
            placeholder="Leave blank to keep"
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
          {saving ? "Updating…" : "Update Passwords"}
        </button>
      </div>
    </form>
  );
}
