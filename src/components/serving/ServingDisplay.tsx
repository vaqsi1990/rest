"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getOrderDelayInfo } from "@/lib/order-workflow";
import type { StaffSession, StorageMode, TableOrderRecord } from "@/lib/store";

function playReadyChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore autoplay restriction
  }
}

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function ServingDisplay({
  initialOrders,
  staff,
  storage,
  restaurantName,
}: {
  initialOrders: TableOrderRecord[];
  staff: StaffSession;
  storage: StorageMode;
  restaurantName: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<TableOrderRecord[]>(initialOrders);
  const [view, setView] = useState<"ready" | "history">("ready");
  const [sseConnected, setSseConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const readyIdsRef = useRef<Set<number>>(
    new Set(initialOrders.filter((o) => o.status === "READY").map((o) => o.id))
  );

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
      const res = await fetch("/api/serving/orders", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { orders: TableOrderRecord[] };
      const currentReady = data.orders.filter((o) => o.status === "READY");
      const hasNewReady = currentReady.some(
        (o) => !readyIdsRef.current.has(o.id)
      );
      if (hasNewReady && soundEnabled) {
        playReadyChime();
      }
      readyIdsRef.current = new Set(currentReady.map((o) => o.id));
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

  async function handleMarkServed(order: TableOrderRecord) {
    setBusyId(order.id);
    try {
      const res = await fetch(`/api/serving/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "SERVED",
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
        showToast("error", data?.message ?? "Order already updated.");
        await fetchOrders();
        return;
      }
      if (!res.ok || !data?.order) {
        showToast("error", data?.message ?? "Could not mark order as served.");
        return;
      }
      readyIdsRef.current.delete(order.id);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? data.order! : o))
      );
      showToast(
        "success",
        `Table ${order.tableCode} (${order.orderNumber}) marked SERVED by ${staff.staffName}.`
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/serving/logout", { method: "POST" });
    router.refresh();
  }

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === "READY"),
    [orders]
  );
  const servedOrders = useMemo(
    () => orders.filter((o) => o.status === "SERVED"),
    [orders]
  );

  return (
    <div className="min-h-screen bg-noir text-ivory">
      <header className="sticky top-0 z-30 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <span className="h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/30" />
            <div>
              <p className="font-serif text-xl font-light uppercase tracking-[0.22em] text-ivory">
                {restaurantName}
              </p>
              <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">
                Serving Desk · {staff.staffName} ({staff.role}) ·{" "}
                {storage === "neon" ? "Live Neon DB" : "Local Store"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setView("ready")}
              className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] ${
                view === "ready"
                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                  : "border-champagne/25 text-ivory/75 hover:border-champagne"
              }`}
            >
              Ready to Serve ({readyOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setView("history")}
              className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] ${
                view === "history"
                  ? "border-champagne bg-champagne text-noir"
                  : "border-champagne/25 text-ivory/75 hover:border-champagne"
              }`}
            >
              Served History ({servedOrders.length})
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

            <Link
              href="/kitchen"
              prefetch={false}
              className="rounded-[6px] border border-champagne/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
            >
              Kitchen ↗
            </Link>

            <Link
              href="/admin"
              prefetch={false}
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

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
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

        {view === "ready" ? (
          readyOrders.length === 0 ? (
            <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-20 text-center">
              <p className="font-serif text-2xl font-light text-ivory">
                All Clear
              </p>
              <p className="mt-2 text-sm text-ivory-dim">
                Orders marked READY by the kitchen will appear here immediately.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {readyOrders.map((order) => {
                const timing = getOrderDelayInfo(order, nowMs);
                const busy = busyId === order.id;

                return (
                  <article
                    key={order.id}
                    className={`flex flex-col justify-between rounded-[6px] border bg-noir-2 p-6 shadow-xl ${
                      timing.isDelayed
                        ? "border-red-400/70"
                        : "border-emerald-400/55"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 border-b border-champagne/15 pb-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.22em] text-champagne">
                            Deliver to Table
                          </p>
                          <p className="mt-1 font-serif text-5xl font-normal tracking-wide text-champagne-light">
                            {order.tableCode}
                          </p>
                          <p className="mt-1 text-xs uppercase tracking-[0.14em] text-ivory-dim">
                            {order.tableName} · {order.orderNumber}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <span className="rounded-[4px] border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-emerald-200">
                            READY
                          </span>
                          {timing.isDelayed && (
                            <span className="rounded-[4px] border border-red-400/50 bg-red-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-red-200">
                              Delayed {timing.stageMinutes}m
                            </span>
                          )}
                          <span className="text-xs text-ivory-dim">
                            Ready {formatClock(order.readyAt)}
                          </span>
                        </div>
                      </div>

                      {order.guestName && (
                        <p className="mt-3 text-sm text-ivory/80">
                          Guest:{" "}
                          <span className="text-ivory">{order.guestName}</span>
                        </p>
                      )}

                      <ul className="mt-4 space-y-2">
                        {order.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-baseline gap-2.5 text-base text-ivory"
                          >
                            <span className="inline-block min-w-[2rem] rounded-[4px] bg-champagne/20 px-1.5 py-0.5 text-center text-sm text-champagne-light">
                              {item.quantity}×
                            </span>
                            <span>{item.itemNameEn}</span>
                          </li>
                        ))}
                      </ul>

                      {order.notes && (
                        <div className="mt-4 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100">
                          <span className="block text-[11px] uppercase tracking-wider text-amber-200">
                            Special Instructions
                          </span>
                          {order.notes}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleMarkServed(order)}
                      className="btn-lux-solid mt-6 w-full cursor-pointer disabled:opacity-50"
                    >
                      {busy ? "Updating…" : "Mark as Served"}
                    </button>
                  </article>
                );
              })}
            </div>
          )
        ) : servedOrders.length === 0 ? (
          <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-20 text-center text-sm text-ivory-dim">
            No served orders yet.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {servedOrders.map((order) => (
              <article
                key={order.id}
                className="rounded-[6px] border border-champagne/15 bg-noir-2 p-5"
              >
                <div className="flex items-start justify-between gap-2 border-b border-champagne/10 pb-3">
                  <div>
                    <p className="font-serif text-3xl font-light text-champagne-light">
                      {order.tableCode}
                    </p>
                    <p className="text-xs uppercase tracking-wider text-ivory-dim">
                      {order.orderNumber} · {order.tableName}
                    </p>
                  </div>
                  <span className="rounded-[4px] border border-ivory/25 bg-white/5 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-ivory/80">
                    SERVED
                  </span>
                </div>

                <ul className="mt-3 space-y-1 text-sm text-ivory/85">
                  {order.items.map((it) => (
                    <li key={it.id}>
                      {it.quantity}× {it.itemNameEn}
                    </li>
                  ))}
                </ul>

                <div className="mt-4 space-y-1 border-t border-champagne/10 pt-3 text-xs text-ivory-dim">
                  <p>
                    Served at:{" "}
                    <span className="text-ivory">
                      {formatClock(order.servedAt)}
                    </span>
                  </p>
                  <p>
                    Served by:{" "}
                    <span className="text-champagne-light">
                      {order.servedBy || "—"}
                    </span>
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
