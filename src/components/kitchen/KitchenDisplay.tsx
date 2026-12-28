"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatQuantityLabel } from "@/lib/menu-helpers";
import { getOrderDelayInfo } from "@/lib/order-workflow";
import type { StaffSession, TableOrderRecord } from "@/lib/store";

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

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function elapsedLabel(createdAt: string, nowMs: number): string {
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return "—";
  const mins = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  return mins === 0 ? "Just now" : `${mins}m ago`;
}

export function KitchenDisplay({
  initialOrders,
  staff,
  restaurantName,
}: {
  initialOrders: TableOrderRecord[];
  staff: StaffSession;
  restaurantName: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<TableOrderRecord[]>(initialOrders);
  const [sseConnected, setSseConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [view, setView] = useState<"active" | "completed">("active");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const seenIdsRef = useRef<Set<number>>(
    new Set(initialOrders.map((o) => o.id))
  );
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/kitchen/orders", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { orders: TableOrderRecord[] };
      const hasNew = data.orders.some(
        (o) => o.status === "NEW" && !seenIdsRef.current.has(o.id)
      );
      if (hasNew && soundEnabled) {
        playChime();
      }
      seenIdsRef.current = new Set(data.orders.map((o) => o.id));
      setOrders(data.orders);
    } catch {
      // ignore transient error
    }
  }, [router, soundEnabled]);

  useEffect(() => {
    const es = new EventSource("/api/orders/stream");
    es.addEventListener("connected", () => setSseConnected(true));
    es.addEventListener("order", () => {
      fetchOrders();
    });
    es.onerror = () => setSseConnected(false);

    const fallback = window.setInterval(fetchOrders, 15000);
    return () => {
      es.close();
      window.clearInterval(fallback);
    };
  }, [fetchOrders]);

  async function transitionOrder(order: TableOrderRecord, toStatus: string) {
    setUpdatingId(order.id);
    try {
      const res = await fetch(`/api/kitchen/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: toStatus,
          expectedStatus: order.status,
          expectedVersion: order.version,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        order?: TableOrderRecord;
        message?: string;
      } | null;
      if (res.status === 409) {
        showToast("error", data?.message ?? "Order was updated elsewhere.");
        await fetchOrders();
        return;
      }
      if (!res.ok || !data?.order) {
        showToast("error", data?.message ?? "Status update failed.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? data.order! : o))
      );
      showToast(
        "success",
        `${order.tableCode} (${order.orderNumber}) → ${toStatus}`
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
    const newOrders = orders.filter((o) => o.status === "NEW");
    const accepted = orders.filter((o) => o.status === "ACCEPTED");
    const preparing = orders.filter((o) => o.status === "PREPARING");
    const ready = orders.filter((o) => o.status === "READY");
    const completed = orders.filter(
      (o) => o.status === "SERVED" || o.status === "CANCELLED"
    );
    return { newOrders, accepted, preparing, ready, completed };
  }, [orders]);

  const activeCount =
    columns.newOrders.length +
    columns.accepted.length +
    columns.preparing.length +
    columns.ready.length;

  function renderTicket(order: TableOrderRecord) {
    const busy = updatingId === order.id;
    const timing = getOrderDelayInfo(order, nowMs);

    const borderClass = timing.isDelayed
      ? "border-red-400/70"
      : order.status === "NEW"
        ? "border-champagne/60"
        : order.status === "ACCEPTED"
          ? "border-amber-300/50"
          : order.status === "PREPARING"
            ? "border-sky-400/50"
            : order.status === "READY"
              ? "border-emerald-400/55"
              : "border-ivory/15";

    return (
      <article
        key={order.id}
        className={`rounded-[6px] border bg-noir-2 p-5 shadow-lg ${borderClass}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-champagne/15 pb-3">
          <div>
            <p className="font-serif text-3xl font-normal tracking-wide text-champagne-light">
              {order.tableCode}
            </p>
            <p className="text-xs uppercase tracking-[0.14em] text-ivory-dim">
              {order.orderNumber} · {order.tableName}
            </p>
            <p className="mt-1 text-xs text-ivory/60">
              Created {formatClock(order.createdAt)} ·{" "}
              {elapsedLabel(order.createdAt, nowMs)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="rounded-[4px] border border-champagne/30 bg-noir px-2 py-0.5 text-[11px] uppercase tracking-wider text-champagne-light">
              {order.status}
            </span>
            {timing.isDelayed && (
              <span className="rounded-[4px] border border-red-400/50 bg-red-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-red-200">
                Delayed {timing.stageMinutes}m
              </span>
            )}
          </div>
        </div>

        {order.guestName && (
          <p className="mt-3 text-sm text-ivory/75">
            Guest: <span className="text-ivory">{order.guestName}</span>
          </p>
        )}

        <ul className="mt-4 space-y-2">
          {order.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline gap-2 text-base">
              <span className="inline-block min-w-[2.2rem] rounded-[4px] bg-champagne/20 px-1.5 py-0.5 text-center text-sm text-champagne-light">
                {formatQuantityLabel(item.quantity, item.pricingUnit, "pcs")}
              </span>
              <span className="font-medium text-ivory">{item.itemNameEn}</span>
              {item.variantLabelEn && (
                <span className="rounded-[4px] border border-champagne/45 bg-champagne/15 px-2 py-0.5 text-xs uppercase tracking-wider text-champagne-light">
                  {item.variantLabelEn}
                </span>
              )}
            </li>
          ))}
        </ul>

        {order.notes && (
          <div className="mt-4 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100">
            <span className="block text-[11px] font-medium uppercase tracking-wider text-amber-200">
              Special Instructions
            </span>
            {order.notes}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {order.status === "NEW" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transitionOrder(order, "ACCEPTED")}
              className="flex-1 cursor-pointer rounded-[6px] border border-champagne bg-champagne/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-champagne-light transition-colors hover:bg-champagne hover:text-noir disabled:opacity-50"
            >
              Accept Order
            </button>
          )}
          {order.status === "ACCEPTED" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transitionOrder(order, "PREPARING")}
              className="flex-1 cursor-pointer rounded-[6px] border border-sky-400/50 bg-sky-500/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-sky-100 transition-colors hover:bg-sky-500/35 disabled:opacity-50"
            >
              Start Preparing
            </button>
          )}
          {order.status === "PREPARING" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transitionOrder(order, "READY")}
              className="flex-1 cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-emerald-100 transition-colors hover:bg-emerald-500/35 disabled:opacity-50"
            >
              Mark as Ready
            </button>
          )}
          {order.status === "READY" && (
            <div className="flex w-full flex-col gap-2">
              <p className="text-center text-xs uppercase tracking-[0.14em] text-emerald-200/90">
                Ready at {formatClock(order.readyAt)}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => transitionOrder(order, "SERVED")}
                className="w-full cursor-pointer rounded-[6px] border border-champagne bg-champagne px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-noir transition-colors hover:bg-champagne-light disabled:opacity-50"
              >
                Mark as Served
              </button>
            </div>
          )}
          {(order.status === "NEW" ||
            order.status === "ACCEPTED" ||
            order.status === "PREPARING") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transitionOrder(order, "CANCELLED")}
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
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/30" />
            <div>
              <p className="font-serif text-xl font-light uppercase tracking-[0.22em] text-ivory">
                {restaurantName}
              </p>
              <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">
                Kitchen Display · {staff.staffName} ({staff.role})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              Completed / Served ({columns.completed.length})
            </button>

            <span
              className={`rounded-[6px] border px-3 py-2 text-xs uppercase tracking-wider ${
                sseConnected
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-champagne/30 text-champagne-light"
              }`}
            >
              {sseConnected ? "● Live SSE" : "Syncing…"}
            </span>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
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

      <main className="mx-auto max-w-[1680px] px-4 py-8 sm:px-6">
        {toast && (
          <div
            role="status"
            className={`fixed right-5 bottom-5 z-50 rounded-[6px] border px-5 py-3.5 text-sm shadow-2xl backdrop-blur-md ${
              toast.type === "success"
                ? "border-emerald-400/40 bg-noir-2/95 text-emerald-200"
                : "border-red-400/40 bg-noir-2/95 text-red-200"
            }`}
          >
            {toast.message}
          </div>
        )}

        {view === "active" ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {/* NEW */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-champagne/30 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-champagne-light">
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

            {/* ACCEPTED */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-amber-300/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-amber-200">
                  Accepted Orders
                </h2>
                <span className="rounded-[4px] bg-amber-500/20 px-2.5 py-0.5 text-xs text-amber-200">
                  {columns.accepted.length}
                </span>
              </div>
              {columns.accepted.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-amber-300/15 py-12 text-center text-sm text-ivory-dim">
                  No accepted orders
                </p>
              ) : (
                columns.accepted.map(renderTicket)
              )}
            </section>

            {/* PREPARING */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-sky-400/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-sky-200">
                  Preparing Orders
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

            {/* READY */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-400/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-emerald-200">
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
                No completed / served orders yet.
              </p>
            ) : (
              columns.completed.map((order) => {
                const timing = getOrderDelayInfo(order, nowMs);
                return (
                  <article
                    key={order.id}
                    className="rounded-[6px] border border-ivory/15 bg-noir-2 p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-serif text-2xl text-champagne-light">
                        {order.tableCode}
                      </span>
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                          order.status === "SERVED"
                            ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                            : "border-red-400/30 bg-red-500/10 text-red-200"
                        }`}
                      >
                        {order.status} · {order.orderNumber}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1 text-sm text-ivory/80">
                      {order.items.map((it) => (
                        <li key={it.id} className="flex flex-wrap items-center gap-2">
                          <span>
                            {formatQuantityLabel(
                              it.quantity,
                              it.pricingUnit,
                              "pcs"
                            )}{" "}
                            {it.itemNameEn}
                          </span>
                          {it.variantLabelEn && (
                            <span className="rounded-[4px] border border-champagne/35 bg-champagne/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-champagne-light">
                              {it.variantLabelEn}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-4 space-y-1 border-t border-champagne/10 pt-3 text-xs text-ivory-dim">
                      {timing.prepMinutes !== null && (
                        <p>Prep time: {timing.prepMinutes}m</p>
                      )}
                      {order.readyAt && (
                        <p>Ready at: {formatClock(order.readyAt)}</p>
                      )}
                      {order.servedAt && (
                        <p>
                          Served at: {formatClock(order.servedAt)}{" "}
                          {order.servedBy ? `by ${order.servedBy}` : ""}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
