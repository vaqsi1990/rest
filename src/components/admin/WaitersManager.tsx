"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { WaiterAccountRecord } from "@/lib/store";

export function WaitersManager({
  onToast,
}: {
  onToast: (type: "success" | "error", msg: string) => void;
}) {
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
      if (!res.ok) return;
      const d = (await res.json()) as { waiters?: WaiterAccountRecord[] };
      if (d.waiters) setWaiters(d.waiters);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => void loadWaiters(), 0);
    return () => window.clearTimeout(t);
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
      const d = (await res.json().catch(() => null)) as {
        waiter?: WaiterAccountRecord;
        message?: string;
      } | null;
      if (!res.ok || !d?.waiter) {
        onToast("error", d?.message ?? "Could not create waiter account.");
        return;
      }
      setWaiters((prev) => [...prev, d.waiter!]);
      setUsername("");
      setFullName("");
      setPassword("");
      onToast("success", `Waiter "${d.waiter.fullName}" created.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(w: WaiterAccountRecord) {
    const res = await fetch(`/api/admin/waiters/${w.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !w.isActive }),
    });
    const d = (await res.json().catch(() => null)) as {
      waiter?: WaiterAccountRecord;
      message?: string;
    } | null;
    if (!res.ok || !d?.waiter) {
      onToast("error", d?.message ?? "Could not update waiter status.");
      return;
    }
    setWaiters((prev) => prev.map((x) => (x.id === w.id ? d.waiter! : x)));
    onToast(
      "success",
      `${w.fullName} ${d.waiter.isActive ? "activated" : "deactivated (sessions revoked)"}.`
    );
  }

  async function handleSaveEdit(e: FormEvent, id: number) {
    e.preventDefault();
    const res = await fetch(`/api/admin/waiters/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: editName,
        ...(editPassword ? { password: editPassword } : {}),
      }),
    });
    const d = (await res.json().catch(() => null)) as {
      waiter?: WaiterAccountRecord;
      message?: string;
    } | null;
    if (!res.ok || !d?.waiter) {
      onToast("error", d?.message ?? "Could not update waiter account.");
      return;
    }
    setWaiters((prev) => prev.map((x) => (x.id === id ? d.waiter! : x)));
    setEditingId(null);
    setEditName("");
    setEditPassword("");
    onToast(
      "success",
      editPassword
        ? "Waiter updated & password reset (old sessions signed out)."
        : "Waiter updated."
    );
  }

  async function handleDelete(w: WaiterAccountRecord) {
    if (
      !window.confirm(
        `Delete waiter account "${w.fullName}" (@${w.username})? Their active sessions will be removed.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/waiters/${w.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      onToast("error", "Could not delete waiter account.");
      return;
    }
    setWaiters((prev) => prev.filter((x) => x.id !== w.id));
    onToast("success", `Waiter "${w.fullName}" deleted.`);
  }

  return (
    <div className="mx-auto mt-8 max-w-4xl space-y-6 rounded-[6px] border border-champagne/20 bg-noir-2 p-7 sm:p-10">
      <div>
        <h3 className="font-serif text-2xl font-light text-ivory">
          Waiter Accounts (/waiter)
        </h3>
        <p className="mt-1 text-xs text-ivory-dim">
          Each waiter signs in with their own username and password. Every served
          order, call, and payment is tracked to that account.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="grid gap-4 rounded-[6px] border border-champagne/15 bg-noir p-4 sm:grid-cols-4 sm:items-end"
      >
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-champagne">
            Username
          </label>
          <input
            type="text"
            required
            placeholder="e.g., nino"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-champagne">
            Full Name
          </label>
          <input
            type="text"
            required
            placeholder="e.g., Nino Beridze"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-champagne">
            Password
          </label>
          <input
            type="password"
            required
            minLength={4}
            placeholder="Min 4 chars"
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
          {saving ? "Adding…" : "+ Add Waiter"}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-ivory-dim">Loading waiter accounts…</p>
      ) : waiters.length === 0 ? (
        <p className="text-sm text-ivory-dim">
          No waiter accounts yet. Create one above so staff can sign in at
          /waiter.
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
                      Full Name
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
                      New Password (optional)
                    </label>
                    <input
                      type="password"
                      placeholder="Leave blank to keep"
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
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="cursor-pointer rounded-[6px] border border-ivory/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/75 hover:border-ivory/50"
                    >
                      Cancel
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
                        {w.isActive ? "Active" : "Inactive"}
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
                      Edit / Reset PW
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(w)}
                      className="cursor-pointer rounded-[6px] border border-amber-400/35 px-3 py-1.5 text-[11px] uppercase tracking-wider text-amber-200 hover:bg-amber-500/10"
                    >
                      {w.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(w)}
                      className="cursor-pointer rounded-[6px] border border-red-400/35 px-3 py-1.5 text-[11px] uppercase tracking-wider text-red-200 hover:bg-red-500/15"
                    >
                      Delete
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
