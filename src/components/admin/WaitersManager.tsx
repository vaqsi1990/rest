"use client";

import { useEffect, useState, type FormEvent } from "react";
import { tx, useStaffLocale } from "@/lib/staff-i18n";
import type { WaiterAccountRecord } from "@/lib/store";

export function WaitersManager({
  onToast,
  onUnauthorized,
}: {
  onToast: (type: "success" | "error", msg: string) => void;
  onUnauthorized: () => void;
}) {
  const [locale] = useStaffLocale();
  const [waiters, setWaiters] = useState<WaiterAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");

  async function loadWaiters() {
    try {
      const res = await fetch("/api/admin/waiters", { cache: "no-store" });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) return;
      const d = (await res.json()) as { waiters?: WaiterAccountRecord[] };
      if (d.waiters) setWaiters(d.waiters);
    } catch {
      onToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => void loadWaiters(), 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/waiters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, fullName, password, isActive: true }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const d = (await res.json().catch(() => null)) as {
        waiter?: WaiterAccountRecord;
        message?: string;
      } | null;
      if (!res.ok || !d?.waiter) {
        onToast(
          "error",
          d?.message ??
            tx(
              locale,
              "Could not create waiter account.",
              "მიმტანის ანგარიშის შექმნა ვერ მოხერხდა."
            )
        );
        return;
      }
      setWaiters((prev) => [...prev, d.waiter!]);
      setUsername("");
      setFullName("");
      setPassword("");
      onToast(
        "success",
        tx(
          locale,
          `Waiter "${d.waiter.fullName}" created.`,
          `მიმტანი „${d.waiter.fullName}“ შეიქმნა.`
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

  async function handleToggleActive(w: WaiterAccountRecord) {
    try {
      const res = await fetch(`/api/admin/waiters/${w.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !w.isActive }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const d = (await res.json().catch(() => null)) as {
        waiter?: WaiterAccountRecord;
        message?: string;
      } | null;
      if (!res.ok || !d?.waiter) {
        onToast(
          "error",
          d?.message ??
            tx(
              locale,
              "Could not update waiter status.",
              "მიმტანის სტატუსის განახლება ვერ მოხერხდა."
            )
        );
        return;
      }
      setWaiters((prev) => prev.map((x) => (x.id === w.id ? d.waiter! : x)));
      onToast(
        "success",
        d.waiter.isActive
          ? tx(locale, `${w.fullName} activated.`, `${w.fullName} გააქტიურდა.`)
          : tx(
              locale,
              `${w.fullName} deactivated (sessions revoked).`,
              `${w.fullName} გაითიშა (სესიები გაუქმდა).`
            )
      );
    } catch {
      onToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    }
  }

  async function handleSaveEdit(e: FormEvent, id: number) {
    e.preventDefault();
    try {
      const res = await fetch(`/api/admin/waiters/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editName,
          ...(editPassword ? { password: editPassword } : {}),
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const d = (await res.json().catch(() => null)) as {
        waiter?: WaiterAccountRecord;
        message?: string;
      } | null;
      if (!res.ok || !d?.waiter) {
        onToast(
          "error",
          d?.message ??
            tx(
              locale,
              "Could not update waiter account.",
              "მიმტანის განახლება ვერ მოხერხდა."
            )
        );
        return;
      }
      setWaiters((prev) => prev.map((x) => (x.id === id ? d.waiter! : x)));
      setEditingId(null);
      setEditName("");
      setEditPassword("");
      onToast(
        "success",
        editPassword
          ? tx(
              locale,
              "Waiter updated & password reset (old sessions signed out).",
              "მიმტანი განახლდა და პაროლი შეიცვალა (ძველი სესიები დაიხურა)."
            )
          : tx(locale, "Waiter updated.", "მიმტანი განახლდა.")
      );
    } catch {
      onToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    }
  }

  async function handleDelete(w: WaiterAccountRecord) {
    if (
      !window.confirm(
        tx(
          locale,
          `Delete waiter account "${w.fullName}" (@${w.username})? Their active sessions will be removed.`,
          `წავშალოთ მიმტანი „${w.fullName}“ (@${w.username})? მისი აქტიური სესიები წაიშლება.`
        )
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/waiters/${w.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        onToast(
          "error",
          tx(
            locale,
            "Could not delete waiter account.",
            "მიმტანის წაშლა ვერ მოხერხდა."
          )
        );
        return;
      }
      setWaiters((prev) => prev.filter((x) => x.id !== w.id));
      onToast(
        "success",
        tx(
          locale,
          `Waiter "${w.fullName}" deleted.`,
          `მიმტანი „${w.fullName}“ წაიშალა.`
        )
      );
    } catch {
      onToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    }
  }

  return (
    <div className="mx-auto mt-8 max-w-4xl space-y-6 rounded-[6px] border border-champagne/20 bg-noir-2 p-7 sm:p-10">
      <div>
        <h3 className="font-serif text-2xl font-light text-ivory">
          {tx(locale, "Waiter Accounts (/waiter)", "მიმტანების ანგარიშები (/waiter)")}
        </h3>
        <p className="mt-1 text-xs text-ivory-dim">
          {tx(
            locale,
            "Each waiter signs in with their own username and password. Every served order, call, and payment is tracked to that account.",
            "თითოეული მიმტანი შედის საკუთარი სახელით და პაროლით. ყველა მიტანილი შეკვეთა, გამოძახება და გადახდა ფიქსირდება მის ანგარიშზე."
          )}
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="grid gap-4 rounded-[6px] border border-champagne/15 bg-noir p-4 sm:grid-cols-4 sm:items-end"
      >
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-champagne">
            {tx(locale, "Username", "მომხმარებელი")}
          </label>
          <input
            type="text"
            required
            placeholder={tx(locale, "e.g., nino", "მაგ., nino")}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-champagne">
            {tx(locale, "Full Name", "სახელი და გვარი")}
          </label>
          <input
            type="text"
            required
            placeholder={tx(locale, "e.g., Nino Beridze", "მაგ., ნინო ბერიძე")}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-champagne">
            {tx(locale, "Password", "პაროლი")}
          </label>
          <input
            type="password"
            required
            minLength={4}
            placeholder={tx(locale, "Min 4 chars", "მინ. 4 სიმბოლო")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="btn-lux-solid cursor-pointer whitespace-nowrap px-4! py-2.5! disabled:opacity-50"
        >
          {saving
            ? tx(locale, "Adding…", "ემატება…")
            : tx(locale, "+ Add Waiter", "+ მიმტანის დამატება")}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-ivory-dim">
          {tx(locale, "Loading waiter accounts…", "იტვირთება…")}
        </p>
      ) : waiters.length === 0 ? (
        <p className="text-sm text-ivory-dim">
          {tx(
            locale,
            "No waiter accounts yet. Create one above so staff can sign in at /waiter.",
            "მიმტანების ანგარიშები ჯერ არ არის. შექმენით ზემოთ, რომ პერსონალმა შეძლოს /waiter-ზე შესვლა."
          )}
        </p>
      ) : (
        <div className="divide-y divide-champagne/10 rounded-[6px] border border-champagne/15 bg-noir">
          {waiters.map((w) => (
            <div key={w.id} className="p-4">
              {editingId === w.id ? (
                <form
                  onSubmit={(e) => void handleSaveEdit(e, w.id)}
                  className="grid gap-3 sm:grid-cols-3 sm:items-end"
                >
                  <div>
                    <label className="mb-1 block text-[11px] uppercase tracking-wider text-champagne">
                      {tx(locale, "Full Name", "სახელი და გვარი")}
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] uppercase tracking-wider text-champagne">
                      {tx(locale, "New Password (optional)", "ახალი პაროლი (არასავ.)")}
                    </label>
                    <input
                      type="password"
                      placeholder={tx(locale, "Leave blank to keep", "ცარიელი = არ შეიცვლება")}
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="btn-lux-solid cursor-pointer px-4! py-2!"
                    >
                      {tx(locale, "Save", "შენახვა")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="cursor-pointer rounded-[6px] border border-ivory/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/75 hover:border-ivory/50"
                    >
                      {tx(locale, "Cancel", "გაუქმება")}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-serif text-xl text-champagne-light">
                        {w.fullName}
                      </span>
                      <span className="text-xs text-ivory-dim">
                        @{w.username}
                      </span>
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[10px] uppercase tracking-wider ${
                          w.isActive
                            ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                            : "border-red-400/35 bg-red-500/15 text-red-200"
                        }`}
                      >
                        {w.isActive
                          ? tx(locale, "Active", "აქტიური")
                          : tx(locale, "Inactive", "გათიშული")}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(w.id);
                        setEditName(w.fullName);
                        setEditPassword("");
                      }}
                      className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light hover:bg-champagne/10"
                    >
                      {tx(locale, "Edit / Reset PW", "რედაქტ. / პაროლი")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(w)}
                      className="cursor-pointer rounded-[6px] border border-amber-400/35 px-3 py-1.5 text-[11px] uppercase tracking-wider text-amber-200 hover:bg-amber-500/10"
                    >
                      {w.isActive
                        ? tx(locale, "Deactivate", "გათიშვა")
                        : tx(locale, "Activate", "გააქტიურება")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(w)}
                      className="cursor-pointer rounded-[6px] border border-red-400/35 px-3 py-1.5 text-[11px] uppercase tracking-wider text-red-200 hover:bg-red-500/15"
                    >
                      {tx(locale, "Delete", "წაშლა")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
