"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StaffLangToggle } from "@/components/StaffLangToggle";
import {
  formatQuantityLabel,
  parseRestaurantLocalDateMs,
  RESTAURANT_TIMEZONE,
} from "@/lib/menu-helpers";
import { getOrderDelayInfo } from "@/lib/order-workflow";
import {
  staffCategoryLabel,
  staffDishName,
  staffElapsedLabel,
  staffModifierName,
  staffOrderStatusLabel,
  staffPieceUnit,
  staffStationLabel,
  staffVariantName,
  tx,
  useStaffLocale,
  type StaffLocale,
} from "@/lib/staff-i18n";
import type { StaffSession, TableOrderRecord } from "@/lib/store";

type KitchenMenuItem = {
  id: number;
  nameEn: string;
  nameKa?: string;
  category: string;
  station: "kitchen" | "bar";
  isAvailable: boolean;
};

function playChime() {
  try {
    const g = window as unknown as { __nrKitchenAudioCtx?: AudioContext };
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx =
      g.__nrKitchenAudioCtx && g.__nrKitchenAudioCtx.state !== "closed"
        ? g.__nrKitchenAudioCtx
        : (g.__nrKitchenAudioCtx = new AudioCtx());
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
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
    // ignore autoplay restriction
  }
}

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  const ms = parseRestaurantLocalDateMs(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleTimeString("en-GB", {
    timeZone: RESTAURANT_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

function printKitchenTicket(
  order: TableOrderRecord,
  station: "all" | "kitchen" | "bar",
  locale: StaffLocale
) {
  const unit = staffPieceUnit(locale);
  const visibleItems =
    station === "all"
      ? order.items
      : order.items.filter((it) => it.station === station);
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const itemsHtml = visibleItems
    .map((it) => {
      const qty = formatQuantityLabel(it.quantity, it.pricingUnit, unit);
      const vRaw = staffVariantName(locale, it);
      const v = vRaw ? ` [${esc(vRaw)}]` : "";
      const mods =
        it.selectedModifiers && it.selectedModifiers.length > 0
          ? `<div class="mods">+ ${it.selectedModifiers.map((m) => esc(staffModifierName(locale, m))).join(", ")}</div>`
          : "";
      return `<div class="row"><b>${esc(qty)}</b> ${esc(staffDishName(locale, it))}${v}${mods}</div>`;
    })
    .join("");
  const win = window.open("", "_blank", "width=340,height=600");
  if (!win) return;
  const heading =
    order.orderType === "TAKEAWAY"
      ? tx(locale, "TAKEAWAY", "თან წასაღები")
      : `${tx(locale, "TABLE", "მაგიდა")} ${esc(order.tableCode)}`;
  win.document.write(
    `<!doctype html><html><head><title>${esc(order.orderNumber)}</title><style>
      body{font-family:monospace;width:72mm;margin:0 auto;padding:8px;color:#000}
      h1{font-size:20px;margin:0} .meta{font-size:12px;margin:4px 0 8px;border-bottom:1px dashed #000;padding-bottom:6px}
      .row{font-size:14px;margin:6px 0} .mods{font-size:12px;padding-left:14px}
      .note{margin-top:8px;border-top:1px dashed #000;padding-top:6px;font-size:13px}
    </style></head><body>
      <h1>${heading}</h1>
      <div class="meta">${esc(order.orderNumber)} · ${esc(formatClock(order.createdAt))}${order.guestName ? `<br>${tx(locale, "Guest", "სტუმარი")}: ${esc(order.guestName)}` : ""}${order.guestPhone ? ` · ${esc(order.guestPhone)}` : ""}<br>${tx(locale, "Station", "სადგური")}: ${esc(staffStationLabel(locale, station))}</div>
      ${itemsHtml}
      ${order.notes ? `<div class="note"><b>${tx(locale, "NOTE", "შენიშვნა")}:</b> ${esc(order.notes)}</div>` : ""}
      <script>window.onload=function(){window.print();}</script>
    </body></html>`
  );
  win.document.close();
}

export function KitchenDisplay({
  initialOrders,
  initialNowMs,
  staff,
  restaurantName,
}: {
  initialOrders: TableOrderRecord[];
  initialNowMs: number;
  staff: StaffSession;
  restaurantName: string;
}) {
  const router = useRouter();
  const [locale] = useStaffLocale();
  const unit = staffPieceUnit(locale);

  const [orders, setOrders] = useState<TableOrderRecord[]>(initialOrders);
  const [sseConnected, setSseConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [view, setView] = useState<"active" | "completed">("active");
  const [station, setStation] = useState<"all" | "kitchen" | "bar">("all");
  const [nowMs, setNowMs] = useState(initialNowMs);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const seenIdsRef = useRef<Set<number>>(
    new Set(initialOrders.map((o) => o.id))
  );
  const ordersEtagRef = useRef<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const [stockOpen, setStockOpen] = useState(false);
  const [menuList, setMenuList] = useState<KitchenMenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [togglingMenuId, setTogglingMenuId] = useState<number | null>(null);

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
      const res = await fetch("/api/kitchen/orders", {
        cache: "no-store",
        headers: ordersEtagRef.current
          ? { "If-None-Match": ordersEtagRef.current }
          : undefined,
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (res.status === 304) {
        setSseConnected(true);
        return;
      }
      if (!res.ok) {
        setSseConnected(false);
        return;
      }
      const etag = res.headers.get("etag");
      if (etag) ordersEtagRef.current = etag;
      setSseConnected(true);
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
      setSseConnected(false);
    }
  }, [router, soundEnabled]);

  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchOrders();
      }
    };
    const init = window.setTimeout(syncIfVisible, 0);
    const interval = window.setInterval(syncIfVisible, 4000);
    document.addEventListener("visibilitychange", syncIfVisible);
    window.addEventListener("focus", syncIfVisible);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", syncIfVisible);
      window.removeEventListener("focus", syncIfVisible);
    };
  }, [fetchOrders]);

  async function openStockDrawer() {
    setStockOpen(true);
    setLoadingMenu(true);
    try {
      const res = await fetch("/api/kitchen/menu", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        showToast(
          "error",
          tx(
            locale,
            "Could not load menu stock list.",
            "მარაგის სიის ჩატვირთვა ვერ მოხერხდა."
          )
        );
        return;
      }
      const d = (await res.json()) as { items: KitchenMenuItem[] };
      setMenuList(d.items);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setLoadingMenu(false);
    }
  }

  async function toggleSoldOut(item: KitchenMenuItem) {
    setTogglingMenuId(item.id);
    try {
      const res = await fetch(`/api/kitchen/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !item.isAvailable }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        showToast(
          "error",
          tx(
            locale,
            "Could not update item availability.",
            "მარაგის სტატუსის განახლება ვერ მოხერხდა."
          )
        );
        return;
      }
      const d = (await res.json()) as { item: KitchenMenuItem };
      setMenuList((prev) =>
        prev.map((m) => (m.id === item.id ? d.item : m))
      );
      const label = staffDishName(locale, d.item);
      showToast(
        "success",
        d.item.isAvailable
          ? tx(locale, `${label} marked AVAILABLE`, `${label} — მარაგშია`)
          : tx(locale, `${label} marked SOLD OUT (86)`, `${label} — ამოიწურა (86)`)
      );
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setTogglingMenuId(null);
    }
  }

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
        ordersEtagRef.current = null;
        showToast(
          "error",
          data?.message ??
            tx(locale, "Order was updated elsewhere.", "შეკვეთა უკვე განახლდა სხვა მოწყობილობაზე.")
        );
        await fetchOrders();
        return;
      }
      if (!res.ok || !data?.order) {
        showToast(
          "error",
          data?.message ??
            tx(locale, "Status update failed.", "სტატუსის განახლება ვერ მოხერხდა.")
        );
        return;
      }
      ordersEtagRef.current = null;
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? data.order! : o))
      );
      showToast(
        "success",
        `${order.tableCode} (${order.orderNumber}) → ${staffOrderStatusLabel(locale, toStatus)}`
      );
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/kitchen/logout", { method: "POST" });
    router.refresh();
  }

  const stationFilteredOrders = useMemo(() => {
    if (station === "all") return orders;
    return orders.filter((o) => o.items.some((it) => it.station === station));
  }, [orders, station]);

  const columns = useMemo(() => {
    const newOrders = stationFilteredOrders.filter((o) => o.status === "NEW");
    const accepted = stationFilteredOrders.filter(
      (o) => o.status === "ACCEPTED"
    );
    const preparing = stationFilteredOrders.filter(
      (o) => o.status === "PREPARING"
    );
    const ready = stationFilteredOrders.filter((o) => o.status === "READY");
    const completed = stationFilteredOrders.filter(
      (o) => o.status === "SERVED" || o.status === "CANCELLED"
    );
    return { newOrders, accepted, preparing, ready, completed };
  }, [stationFilteredOrders]);

  const activeCount =
    columns.newOrders.length +
    columns.accepted.length +
    columns.preparing.length +
    columns.ready.length;

  function renderTicket(order: TableOrderRecord) {
    const busy = updatingId === order.id;
    const timing = getOrderDelayInfo(order, nowMs);
    const ticketItems =
      station === "all"
        ? order.items
        : order.items.filter((it) => it.station === station);

    const borderClass = timing.isDelayed
      ? "border-red-400/70"
      : order.orderType === "TAKEAWAY"
        ? "border-violet-400/60"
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
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-serif text-3xl font-normal tracking-wide text-champagne-light">
                {order.orderType === "TAKEAWAY"
                  ? tx(locale, "PICKUP", "გატანა")
                  : order.tableCode}
              </p>
              {order.orderType === "TAKEAWAY" && (
                <span className="rounded-[4px] border border-violet-400/50 bg-violet-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-violet-200">
                  {tx(locale, "Takeaway", "თან წასაღები")}
                </span>
              )}
            </div>
            <p className="text-xs uppercase tracking-[0.14em] text-ivory-dim">
              {order.orderNumber} · {order.tableName}
            </p>
            <p className="mt-1 text-xs text-ivory/60">
              {formatClock(order.createdAt)} ·{" "}
              {staffElapsedLabel(locale, order.createdAt, nowMs)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="rounded-[4px] border border-champagne/30 bg-noir px-2 py-0.5 text-[11px] uppercase tracking-wider text-champagne-light">
              {staffOrderStatusLabel(locale, order.status)}
            </span>
            {timing.isDelayed && (
              <span className="rounded-[4px] border border-red-400/50 bg-red-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-red-200">
                {tx(locale, "Delayed", "დაგვიანება")} {timing.stageMinutes}
                {tx(locale, "m", " წთ")}
              </span>
            )}
            <button
              type="button"
              onClick={() => printKitchenTicket(order, station, locale)}
              className="cursor-pointer rounded-[4px] border border-ivory/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-ivory/75 hover:border-champagne hover:text-champagne-light"
            >
              {tx(locale, "Print", "ბეჭდვა")}
            </button>
          </div>
        </div>

        {(order.guestName || order.guestPhone) && (
          <p className="mt-3 text-sm text-ivory/75">
            {tx(locale, "Guest", "სტუმარი")}:{" "}
            <span className="text-ivory">{order.guestName || "—"}</span>
            {order.guestPhone ? ` · ${order.guestPhone}` : ""}
          </p>
        )}

        <ul className="mt-4 space-y-2.5">
          {ticketItems.map((item) => {
            const vLabel = staffVariantName(locale, item);
            return (
              <li key={item.id} className="space-y-1">
                <div className="flex flex-wrap items-baseline gap-2 text-base">
                  <span className="inline-block min-w-[2.2rem] rounded-[4px] bg-champagne/20 px-1.5 py-0.5 text-center text-sm text-champagne-light">
                    {formatQuantityLabel(item.quantity, item.pricingUnit, unit)}
                  </span>
                  <span className="font-medium text-ivory">
                    {staffDishName(locale, item)}
                  </span>
                  {vLabel && (
                    <span className="rounded-[4px] border border-champagne/45 bg-champagne/15 px-2 py-0.5 text-xs uppercase tracking-wider text-champagne-light">
                      {vLabel}
                    </span>
                  )}
                  {item.station === "bar" && (
                    <span className="rounded-[4px] border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-sky-200">
                      {tx(locale, "Bar", "ბარი")}
                    </span>
                  )}
                </div>
                {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                  <p className="pl-11 text-xs text-emerald-200">
                    +{" "}
                    {item.selectedModifiers
                      .map((m) => staffModifierName(locale, m))
                      .join(", ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        {order.notes && (
          <div className="mt-4 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100">
            <span className="block text-[11px] font-medium uppercase tracking-wider text-amber-200">
              {tx(locale, "Special Instructions", "შენიშვნა")}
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
              {tx(locale, "Accept Order", "მიღება")}
            </button>
          )}
          {order.status === "ACCEPTED" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transitionOrder(order, "PREPARING")}
              className="flex-1 cursor-pointer rounded-[6px] border border-sky-400/50 bg-sky-500/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-sky-100 transition-colors hover:bg-sky-500/35 disabled:opacity-50"
            >
              {tx(locale, "Start Preparing", "მომზადების დაწყება")}
            </button>
          )}
          {order.status === "PREPARING" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => transitionOrder(order, "READY")}
              className="flex-1 cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-emerald-100 transition-colors hover:bg-emerald-500/35 disabled:opacity-50"
            >
              {tx(locale, "Mark as Ready", "მზადაა")}
            </button>
          )}
          {order.status === "READY" && (
            <div className="flex w-full flex-col gap-2">
              <p className="text-center text-xs uppercase tracking-[0.14em] text-emerald-200/90">
                {tx(locale, "Ready at", "მზადაა:")} {formatClock(order.readyAt)}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => transitionOrder(order, "SERVED")}
                className="w-full cursor-pointer rounded-[6px] border border-champagne bg-champagne px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-noir transition-colors hover:bg-champagne-light disabled:opacity-50"
              >
                {tx(locale, "Mark as Served", "მიტანილია")}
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
              {tx(locale, "Cancel", "გაუქმება")}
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
                {tx(locale, "Kitchen Display", "სამზარეულოს ეკრანი")} ·{" "}
                {staff.staffName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StaffLangToggle />

            <div className="flex overflow-hidden rounded-[6px] border border-champagne/25">
              {(["all", "kitchen", "bar"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStation(st)}
                  className={`cursor-pointer px-3 py-2 text-xs uppercase tracking-wider ${
                    station === st
                      ? "bg-champagne text-noir"
                      : "text-ivory/75 hover:text-ivory"
                  }`}
                >
                  {staffStationLabel(locale, st)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setView("active")}
              className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] ${
                view === "active"
                  ? "border-champagne bg-champagne text-noir"
                  : "border-champagne/25 text-ivory/75 hover:border-champagne"
              }`}
            >
              {tx(locale, "Active", "აქტიური")} ({activeCount})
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
              {tx(locale, "Done", "დასრულებული")} ({columns.completed.length})
            </button>

            <button
              type="button"
              onClick={openStockDrawer}
              className="cursor-pointer rounded-[6px] border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs uppercase tracking-wider text-amber-200 hover:bg-amber-500/20"
            >
              {tx(locale, "Stock / 86", "მარაგი / 86")}
            </button>

            <span
              className={`rounded-[6px] border px-3 py-2 text-xs uppercase tracking-wider ${
                sseConnected
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-champagne/30 text-champagne-light"
              }`}
            >
              {sseConnected
                ? tx(locale, "● Live", "● ცოცხალი")
                : tx(locale, "Syncing", "სინქრ.")}
            </span>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
            >
              {soundEnabled
                ? tx(locale, "Sound On", "ხმა ჩართ.")
                : tx(locale, "Muted", "უხმო")}
            </button>

            <button
              type="button"
              onClick={fetchOrders}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
            >
              {tx(locale, "Refresh", "განახლება")}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-2 text-xs uppercase tracking-wider text-red-200 hover:bg-red-500/10"
            >
              {tx(locale, "Sign Out", "გასვლა")}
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
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-champagne/30 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-champagne-light">
                  {tx(locale, "New Orders", "ახალი შეკვეთები")}
                </h2>
                <span className="rounded-[4px] bg-champagne/20 px-2.5 py-0.5 text-xs text-champagne-light">
                  {columns.newOrders.length}
                </span>
              </div>
              {columns.newOrders.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-champagne/15 py-12 text-center text-sm text-ivory-dim">
                  {tx(locale, "No new orders", "ახალი შეკვეთები არ არის")}
                </p>
              ) : (
                columns.newOrders.map(renderTicket)
              )}
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-amber-300/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-amber-200">
                  {tx(locale, "Accepted", "მიღებული")}
                </h2>
                <span className="rounded-[4px] bg-amber-500/20 px-2.5 py-0.5 text-xs text-amber-200">
                  {columns.accepted.length}
                </span>
              </div>
              {columns.accepted.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-amber-300/15 py-12 text-center text-sm text-ivory-dim">
                  {tx(locale, "No accepted orders", "მიღებული შეკვეთები არ არის")}
                </p>
              ) : (
                columns.accepted.map(renderTicket)
              )}
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-sky-400/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-sky-200">
                  {tx(locale, "Preparing", "მზადდება")}
                </h2>
                <span className="rounded-[4px] bg-sky-500/20 px-2.5 py-0.5 text-xs text-sky-200">
                  {columns.preparing.length}
                </span>
              </div>
              {columns.preparing.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-sky-400/15 py-12 text-center text-sm text-ivory-dim">
                  {tx(locale, "Nothing on the fire", "ამჟამად არაფერი მზადდება")}
                </p>
              ) : (
                columns.preparing.map(renderTicket)
              )}
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-400/35 pb-3">
                <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-emerald-200">
                  {tx(locale, "Ready", "მზადაა")}
                </h2>
                <span className="rounded-[4px] bg-emerald-500/20 px-2.5 py-0.5 text-xs text-emerald-200">
                  {columns.ready.length}
                </span>
              </div>
              {columns.ready.length === 0 ? (
                <p className="rounded-[6px] border border-dashed border-emerald-400/15 py-12 text-center text-sm text-ivory-dim">
                  {tx(locale, "No orders waiting", "მზა შეკვეთები არ არის")}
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
                {tx(
                  locale,
                  "No completed / served orders yet.",
                  "დასრულებული შეკვეთები ჯერ არ არის."
                )}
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
                        {order.orderType === "TAKEAWAY"
                          ? tx(locale, "PICKUP", "გატანა")
                          : order.tableCode}
                      </span>
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                          order.status === "SERVED"
                            ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                            : "border-red-400/30 bg-red-500/10 text-red-200"
                        }`}
                      >
                        {staffOrderStatusLabel(locale, order.status)} ·{" "}
                        {order.orderNumber}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1 text-sm text-ivory/80">
                      {(station === "all"
                        ? order.items
                        : order.items.filter((it) => it.station === station)
                      ).map((it) => {
                        const vLabel = staffVariantName(locale, it);
                        return (
                          <li key={it.id}>
                            <div className="flex flex-wrap items-center gap-2">
                              <span>
                                {formatQuantityLabel(it.quantity, it.pricingUnit, unit)}{" "}
                                {staffDishName(locale, it)}
                              </span>
                              {vLabel && (
                                <span className="rounded-[4px] border border-champagne/35 bg-champagne/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-champagne-light">
                                  {vLabel}
                                </span>
                              )}
                            </div>
                            {it.selectedModifiers &&
                              it.selectedModifiers.length > 0 && (
                                <p className="pl-4 text-xs text-ivory-dim">
                                  +{" "}
                                  {it.selectedModifiers
                                    .map((m) => staffModifierName(locale, m))
                                    .join(", ")}
                                </p>
                              )}
                          </li>
                        );
                      })}
                    </ul>
                    <div className="mt-4 space-y-1 border-t border-champagne/10 pt-3 text-xs text-ivory-dim">
                      {timing.prepMinutes !== null && (
                        <p>
                          {tx(locale, "Prep time", "მომზადების დრო")}:{" "}
                          {timing.prepMinutes}
                          {tx(locale, "m", " წთ")}
                        </p>
                      )}
                      {order.readyAt && (
                        <p>
                          {tx(locale, "Ready at", "მზად იყო")}:{" "}
                          {formatClock(order.readyAt)}
                        </p>
                      )}
                      {order.servedAt && (
                        <p>
                          {tx(locale, "Served at", "მიტანილია")}:{" "}
                          {formatClock(order.servedAt)}{" "}
                          {order.servedBy ? `· ${order.servedBy}` : ""}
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

      {stockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-noir/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStockOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-champagne/25 bg-noir-2 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-champagne/15 pb-4">
              <div>
                <h2 className="font-serif text-2xl font-light text-ivory">
                  {tx(locale, "Quick Stock / 86", "მარაგის მართვა / 86")}
                </h2>
                <p className="text-xs text-ivory-dim">
                  {tx(
                    locale,
                    "Instantly hide sold-out items from the live menu & QR codes.",
                    "მომენტალურად დამალეთ ამოწურული კერძები მენიუდან და QR კოდებიდან."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80"
              >
                ×
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {loadingMenu ? (
                <p className="py-12 text-center text-sm text-ivory-dim">
                  {tx(locale, "Loading menu…", "მენიუ იტვირთება…")}
                </p>
              ) : (
                menuList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[6px] border border-champagne/15 bg-noir px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ivory">
                        {staffDishName(locale, item)}
                      </p>
                      <p className="text-[11px] uppercase tracking-wider text-ivory-dim">
                        {staffCategoryLabel(locale, item.category)} ·{" "}
                        {staffStationLabel(locale, item.station)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingMenuId === item.id}
                      onClick={() => toggleSoldOut(item)}
                      className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider ${
                        item.isAvailable
                          ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-red-500/15 hover:text-red-200"
                          : "border-red-400/45 bg-red-500/20 text-red-200 hover:bg-emerald-500/15 hover:text-emerald-200"
                      }`}
                    >
                      {item.isAvailable
                        ? tx(locale, "In Stock", "მარაგშია")
                        : tx(locale, "Sold Out", "ამოიწურა")}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
