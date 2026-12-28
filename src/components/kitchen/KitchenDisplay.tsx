"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { StorageMode, TableOrderRecord } from "@/lib/store";

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore autoplay restriction errors
  }
}

function elapsedMinutes(createdAt: string, nowMs: number): string {
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return "—";
  const mins = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  return mins === 0 ? "Just now" : `${mins}m ago`;
}

export function KitchenDisplay({
  initialOrders,
  storage,
  restaurantName,
}: {
  initialOrders: TableOrderRecord[];
  storage: StorageMode;
  restaurantName: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<TableOrderRecord[]>(initialOrders);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [view, setView] = useState<"active" | "completed">("active");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenIdsRef = useRef<Set<number>>(
    new Set(initialOrders.map((o) => o.id))
  );
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, []);

  async function fetchOrders() {
    try {
      const res = await fetch("/api/kitchen/orders", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { orders: TableOrderRecord[] };
      const hasNew = data.orders.some(
        (o) => o.status === "new" && !seenIdsRef.current.has(o.id)
      );
      if (hasNew && soundEnabled) {
        playChime();
      }
      seenIdsRef.current = new Set(data.orders.map((o) => o.id));
      setOrders(data.orders);
    } catch {
      // ignore transient error
    }
  }

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(fetchOrders, 5000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefresh, soundEnabled]);

  async function updateStatus(id: number, status: string) {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/kitchen/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { order: TableOrderRecord };
      setOrders((prev) =>
        prev.map((o) => (o.id === id ? data.order : o))
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/kitchen/logout", { method: "POST" });
    router.refresh();
  }

  const columns = useMemo(() => {
    const newOrders = orders.filter((o) => o.status === "new");
    const preparing = orders.filter((o) => o.status === "preparing");
    const ready = orders.filter((o) => o.status === "ready");
    const completed = orders.filter(
      (o) =>
        o.status === "served" || o.status === "paid" || o.status === "cancelled"
    );
    return { newOrders, preparing, ready, completed };
  }, [orders]);

  const activeCount =
    columns.newOrders.length +
    columns.preparing.length +
    columns.ready.length;

  function renderTicket(order: TableOrderRecord) {
    const busy = updatingId === order.id;

    return (
      <article
        key={order.id}
        className={`rounded-[6px] border bg-noir-2 p-5 shadow-lg ${
          order.status === "new"
            ? "border-champagne/60"
            : order.status === "preparing"
              ? "border-sky-400/45"
              : order.status === "ready"
                ? "border-emerald-400/55"
                : "border-ivory/15"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-champagne/15 pb-3">
          <div>
            <p className="font-serif text-3xl font-normal tracking-wide text-champagne-light">
              {order.tableCode}
            </p>
            <p className="text-xs uppercase tracking-[0.16em] text-ivory-dim">
              {order.tableName} · {order.orderNumber}
            </p>
          </div>
          <span className="rounded-[4px] border border-champagne/25 bg-noir px-2.5 py-1 text-xs text-ivory/80">
            {elapsedMinutes(order.createdAt, nowMs)}
          </span>
        </div>

        {order.guestName && (
          <p className="mt-3 text-sm text-ivory/75">
            Guest: <span className="text-ivory">{order.guestName}</span>
          </p>
        )}

        <ul className="mt-4 space-y-2.5">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-baseline justify-between gap-3 text-base"
            >
              <span className="font-medium text-ivory">
                <span className="mr-2 inline-block min-w-[1.8rem] rounded-[4px] bg-champagne/20 px-1.5 py-0.5 text-center text-sm text-champagne-light">
                  {item.quantity}×
                </span>
                {item.itemNameEn}
              </span>
            </li>
          ))}
        </ul>

        {order.notes && (
          <div className="mt-4 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100">
            <span className="font-medium uppercase tracking-wider text-[11px] block text-amber-200">
              Note
            </span>
            {order.notes}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {order.status === "new" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => updateStatus(order.id, "preparing")}
              className="flex-1 cursor-pointer rounded-[6px] border border-sky-400/50 bg-sky-500/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-sky-100 transition-colors hover:bg-sky-500/35 disabled:opacity-50"
            >
              Start Preparing
            </button>
          )}
          {order.status === "preparing" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => updateStatus(order.id, "ready")}
              className="flex-1 cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-emerald-100 transition-colors hover:bg-emerald-500/35 disabled:opacity-50"
            >
              Mark Ready
            </button>
          )}
          {order.status === "ready" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => updateStatus(order.id, "served")}
              className="flex-1 cursor-pointer rounded-[6px] border border-champagne bg-champagne px-4 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-noir transition-colors hover:bg-champagne-light disabled:opacity-50"
            >
              Mark Served
            </button>
          )}
          {(order.status === "new" || order.status === "preparing") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => updateStatus(order.id, "cancelled")}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-2.5 text-xs uppercase tracking-wider text-red-200 hover:bg-red-500/10 disabled:opacity-50"
            >
              Cancel
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="min-h-screen bg-noir text-ivory">
      <header className="sticky top-0 z-30 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/30" />
            <div>
              <p className="font-serif text-xl font-light uppercase tracking-[0.22em] text-ivory">
                {restaurantName}
              </p>
              <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">
                Kitchen Display (KDS) ·{" "}
                {storage === "neon" ? "Live Neon DB" : "Local Store"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setView("active")}
              className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] ${
                view === "active"
                  ? "border-champagne bg-champagne text-noir"
                  : "border-champagne/25 text-ivory/75 hover:border-champagne"
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setView("completed")}
              className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] ${
                view === "completed"
                  ? "border-champagne bg-champagne text-noir"
                  : "border-champagne/25 text-ivory/75 hover:border-champagne"
              }`}
            >
              Completed ({columns.completed.length})
            </button>

            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`cursor-pointer rounded-[6px] border px-3 py-2 text-xs uppercase tracking-wider ${
                autoRefresh
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-ivory/20 text-ivory/55"
              }`}
            >
              {autoRefresh ? "● Live 5s" : "Paused"}
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`cursor-pointer rounded-[6px] border px-3 py-2 text-xs uppercase tracking-wider ${
                soundEnabled
                  ? "border-champagne/40 text-champagne-light"
                  : "border-ivory/20 text-ivory/50"
              }`}
            >
              {soundEnabled ? "Sound On" : "Muted"}
            </button>

            <button
              type="button"
              onClick={fetchOrders}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
            >
              Refresh
            </button>

            <Link
              href="/admin"
              className="rounded-[6px] border border-champagne/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
            >
              Admin ↗
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-2 text-xs uppercase tracking-wider text-red-200 hover:bg-red-500/10"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        {view === "active" ? (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* NEW Column */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-champagne/30 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.22em] text-champagne-light">
                  New Orders
                </h2>
                <span className="rounded-[4px] bg-champagne/20 px-2.5 py-0.5 text-xs text-champagne-light">
                  {columns.newOrders.length}
                </span>
              </div>
              {columns.newOrders.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-champagne/15 py-12 text-center text-sm text-ivory-dim">
                  No new orders
                </p>
              ) : (
                columns.newOrders.map(renderTicket)
              )}
            </section>

            {/* PREPARING Column */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-sky-400/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.22em] text-sky-200">
                  Preparing
                </h2>
                <span className="rounded-[4px] bg-sky-500/20 px-2.5 py-0.5 text-xs text-sky-200">
                  {columns.preparing.length}
                </span>
              </div>
              {columns.preparing.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-sky-400/15 py-12 text-center text-sm text-ivory-dim">
                  Nothing on the fire
                </p>
              ) : (
                columns.preparing.map(renderTicket)
              )}
            </section>

            {/* READY Column */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-400/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.22em] text-emerald-200">
                  Ready to Serve
                </h2>
                <span className="rounded-[4px] bg-emerald-500/20 px-2.5 py-0.5 text-xs text-emerald-200">
                  {columns.ready.length}
                </span>
              </div>
              {columns.ready.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-emerald-400/15 py-12 text-center text-sm text-ivory-dim">
                  No orders waiting
                </p>
              ) : (
                columns.ready.map(renderTicket)
              )}
            </section>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {columns.completed.length === 0 ? (
              <p className="col-span-full rounded-[6px] border border-dashed border-champagne/20 py-16 text-center text-sm text-ivory-dim">
                No completed orders yet.
              </p>
            ) : (
              columns.completed.map((order) => (
                <article
                  key={order.id}
                  className="rounded-[6px] border border-ivory/15 bg-noir-2 p-5 opacity-80"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-2xl text-ivory">
                      {order.tableCode}
                    </span>
                    <span className="text-xs uppercase tracking-wider text-ivory-dim">
                      {order.status} · {order.orderNumber}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-1 text-sm text-ivory/75">
                    {order.items.map((it) => (
                      <li key={it.id}>
                        {it.quantity}× {it.itemNameEn}
                      </li>
                    ))}
                  </ul>
                </article>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
