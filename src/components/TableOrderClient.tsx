"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { formatPrice, pickLocalizedText } from "@/lib/menu-helpers";
import { LanguageSwitcher } from "./LanguageSwitcher";

type OrderMenuItem = {
  id: number;
  slug: string;
  category: string;
  priceGel: string;
  isFeatured: boolean;
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
};

type TrackedOrder = {
  id: number;
  orderNumber: string;
  tableCode: string;
  tableName: string;
  guestName: string | null;
  notes: string | null;
  status: string;
  totalGel: string;
  items: {
    id: number;
    itemNameEn: string;
    itemNameKa: string;
    itemNameRu: string;
    unitPriceGel: string;
    quantity: number;
  }[];
  createdAt: string;
};

const CATEGORIES = ["all", "starters", "mains", "desserts", "drinks"] as const;
const PROGRESS_STEPS = ["new", "preparing", "ready", "served"] as const;
type CategoryFilter = (typeof CATEGORIES)[number];

const STATUS_BADGE: Record<string, string> = {
  new: "border-champagne/50 bg-champagne/20 text-champagne-light",
  preparing: "border-sky-400/40 bg-sky-500/15 text-sky-200",
  ready: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
  served: "border-ivory/25 bg-white/5 text-ivory/80",
  paid: "border-ivory/25 bg-white/5 text-ivory/75",
  cancelled: "border-red-400/40 bg-red-500/15 text-red-200",
};

export function TableOrderClient({
  restaurantName,
  table,
  items,
}: {
  restaurantName: string;
  table: {
    code: string;
    name: string;
    seats: number;
    qrToken: string;
  };
  items: OrderMenuItem[];
}) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("TableOrder");
  const tCat = useTranslations("Categories");
  const tMenu = useTranslations("Menu");

  const storageKey = `nr_orders_${table.qrToken}`;

  const [category, setCategory] = useState<CategoryFilter>("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<number, number>>({});
  const [reviewOpen, setReviewOpen] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [trackedNumbers, setTrackedNumbers] = useState<string[]>([]);
  const [trackedOrders, setTrackedOrders] = useState<TrackedOrder[]>([]);
  const [showTracker, setShowTracker] = useState(false);

  // Restore saved order numbers for this table session
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.sessionStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            const valid = parsed.filter(
              (v): v is string => typeof v === "string"
            );
            if (valid.length > 0) setTrackedNumbers(valid);
          }
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  // Poll live status for tracked orders every 5s
  useEffect(() => {
    if (trackedNumbers.length === 0) return;

    let cancelled = false;
    async function poll() {
      const results: TrackedOrder[] = [];
      for (const orderNumber of trackedNumbers) {
        try {
          const res = await fetch(
            `/api/table-orders/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(table.qrToken)}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const data = (await res.json()) as { order: TrackedOrder };
            results.push(data.order);
          }
        } catch {
          // ignore network hiccups
        }
      }
      if (!cancelled) {
        setTrackedOrders(results);
      }
    }

    poll();
    const id = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [trackedNumbers, table.qrToken]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const catOk = category === "all" || item.category === category;
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameKa.toLowerCase().includes(q) ||
        item.nameRu.toLowerCase().includes(q) ||
        item.descriptionEn.toLowerCase().includes(q)
      );
    });
  }, [items, category, search]);

  const cartItems = useMemo(() => {
    return items
      .filter((item) => (cart[item.id] ?? 0) > 0)
      .map((item) => ({
        item,
        qty: cart[item.id],
        lineTotal: Number(item.priceGel) * cart[item.id],
      }));
  }, [items, cart]);

  const cartSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const c of cartItems) {
      count += c.qty;
      total += c.lineTotal;
    }
    return { count, total: total.toFixed(2) };
  }, [cartItems]);

  function adjustQty(id: number, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, Math.min(20, (prev[id] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  }

  async function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cartItems.length === 0) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/table-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: table.qrToken,
          guestName,
          notes,
          locale,
          items: cartItems.map((c) => ({
            menuItemId: c.item.id,
            quantity: c.qty,
          })),
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        order?: TrackedOrder;
        error?: string;
      } | null;

      if (!res.ok || !data?.order) {
        setError(t("errorGeneric"));
        return;
      }

      const nextNumbers = [
        data.order.orderNumber,
        ...trackedNumbers.filter((n) => n !== data.order!.orderNumber),
      ].slice(0, 10);

      setTrackedNumbers(nextNumbers);
      setTrackedOrders((prev) => [
        data.order!,
        ...prev.filter((o) => o.orderNumber !== data.order!.orderNumber),
      ]);
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(nextNumbers));
      } catch {
        // ignore storage errors
      }

      setCart({});
      setNotes("");
      setReviewOpen(false);
      setShowTracker(true);
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  const activeOrderCount = trackedOrders.filter(
    (o) => o.status !== "paid" && o.status !== "cancelled"
  ).length;

  return (
    <div className="min-h-screen bg-noir pb-28 text-ivory">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <Link
              href="/"
              className="block truncate font-serif text-base font-light uppercase tracking-[0.22em] text-ivory sm:text-lg"
            >
              {restaurantName}
            </Link>
            <div className="mt-1 flex items-center gap-2">
              <span className="rounded-[4px] border border-champagne/50 bg-champagne/15 px-2 py-0.5 text-[11px] font-medium uppercase tracking-[0.16em] text-champagne-light">
                {t("tableLabel", { code: table.code })}
              </span>
              <span className="truncate text-xs text-ivory-dim">
                {table.name}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {trackedNumbers.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTracker((prev) => !prev)}
                className="cursor-pointer rounded-[6px] border border-champagne/35 bg-champagne/10 px-3 py-2 text-xs uppercase tracking-wider text-champagne-light transition-colors hover:bg-champagne hover:text-noir"
              >
                {t("ordersButton")}{" "}
                {activeOrderCount > 0 ? `(${activeOrderCount})` : ""}
              </button>
            )}
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
        {/* Live Order Tracker Panel */}
        {showTracker && trackedOrders.length > 0 && (
          <section className="mb-8 space-y-4 rounded-[6px] border border-champagne/30 bg-noir-2 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-light text-ivory">
                  {t("orderPlacedTitle")}
                </h2>
                <p className="mt-1 text-sm text-ivory/75">
                  {t("orderPlacedSubtitle")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTracker(false)}
                className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
              >
                {t("orderMore")}
              </button>
            </div>

            <div className="space-y-4 pt-2">
              {trackedOrders.map((order) => {
                const stepIdx = PROGRESS_STEPS.indexOf(
                  order.status as (typeof PROGRESS_STEPS)[number]
                );
                const statusLabel = t(
                  `status.${
                    (
                      [
                        "new",
                        "preparing",
                        "ready",
                        "served",
                        "paid",
                        "cancelled",
                      ] as const
                    ).includes(order.status as "new")
                      ? order.status
                      : "new"
                  }`
                );

                return (
                  <article
                    key={order.orderNumber}
                    className="rounded-[6px] border border-champagne/20 bg-noir p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                          {t("orderNumber")}:{" "}
                          <span className="text-champagne-light">
                            {order.orderNumber}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`rounded-[4px] border px-2.5 py-0.5 text-[11px] uppercase tracking-[0.14em] ${
                          STATUS_BADGE[order.status] ?? STATUS_BADGE.new
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {order.status !== "cancelled" && (
                      <div className="mt-4 grid grid-cols-4 gap-2">
                        {PROGRESS_STEPS.map((st, idx) => {
                          const done =
                            order.status === "paid" ||
                            (stepIdx >= 0 && idx <= stepIdx);
                          return (
                            <div key={st} className="text-center">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  done ? "bg-champagne" : "bg-white/10"
                                }`}
                              />
                              <p
                                className={`mt-1.5 text-[11px] uppercase tracking-wider ${
                                  done ? "text-champagne-light" : "text-ivory/40"
                                }`}
                              >
                                {t(`status.${st}`)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <ul className="mt-4 space-y-1.5 border-t border-champagne/10 pt-3 text-sm text-ivory/85">
                      {order.items.map((it) => (
                        <li
                          key={it.id}
                          className="flex items-center justify-between gap-3"
                        >
                          <span>
                            {it.quantity}×{" "}
                            {pickLocalizedText(
                              locale,
                              it.itemNameKa,
                              it.itemNameRu,
                              it.itemNameEn
                            )}
                          </span>
                          <span className="text-champagne-light">
                            {(Number(it.unitPriceGel) * it.quantity).toFixed(2)}{" "}
                            {tMenu("currency")}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex items-center justify-between border-t border-champagne/10 pt-2.5 text-sm">
                      <span className="text-ivory-dim">{t("total")}</span>
                      <span className="font-medium text-champagne-light">
                        {Number(order.totalGel).toFixed(2)} {tMenu("currency")}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Intro */}
        <div className="text-center">
          <p className="script-eyebrow text-2xl sm:text-3xl">
            {t("tableLabel", { code: table.code })}
          </p>
          <h1 className="mt-1 font-serif text-3xl font-light text-ivory sm:text-4xl">
            {tMenu("pageTitle")}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm font-light text-ivory/75">
            {t("subtitle")}
          </p>
        </div>

        {/* Filters */}
        <div className="mt-7 space-y-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-3 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
          />

          <div className="flex flex-wrap justify-center gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] transition-colors ${
                  category === cat
                    ? "border-champagne bg-champagne text-noir"
                    : "border-champagne/20 text-ivory/70 hover:border-champagne/55"
                }`}
              >
                {tCat(cat)}
              </button>
            ))}
          </div>
        </div>

        {/* Menu List */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {filteredItems.map((item) => {
            const name = pickLocalizedText(
              locale,
              item.nameKa,
              item.nameRu,
              item.nameEn
            );
            const description = pickLocalizedText(
              locale,
              item.descriptionKa,
              item.descriptionRu,
              item.descriptionEn
            );
            const qty = cart[item.id] ?? 0;

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-[6px] border p-5 transition-colors ${
                  qty > 0
                    ? "border-champagne/55 bg-noir-2"
                    : "border-champagne/18 bg-noir-2/70"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-xl font-normal text-champagne-light">
                      {name}
                    </h3>
                    <span className="shrink-0 font-sans text-base text-ivory">
                      {formatPrice(item.priceGel)} {tMenu("currency")}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-light leading-relaxed text-ivory/80">
                    {description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-end">
                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => adjustQty(item.id, 1)}
                      className="cursor-pointer rounded-[6px] border border-champagne/40 px-4 py-2 text-xs uppercase tracking-[0.18em] text-champagne-light transition-colors hover:bg-champagne hover:text-noir"
                    >
                      + {t("add")}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => adjustQty(item.id, -1)}
                        aria-label={`Remove ${name}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/35 text-base text-ivory hover:border-champagne"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-base font-medium text-champagne-light">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQty(item.id, 1)}
                        aria-label={`Add ${name}`}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne bg-champagne text-base text-noir hover:bg-champagne-light"
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* Sticky Bottom Cart Bar */}
      {cartSummary.count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-champagne/25 bg-noir/95 px-4 py-3.5 backdrop-blur-md">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-ivory-dim">
                {t("itemsCount", { count: cartSummary.count })}
              </p>
              <p className="font-serif text-2xl font-light text-champagne-light">
                {cartSummary.total} {tMenu("currency")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="btn-lux-solid cursor-pointer"
            >
              {t("reviewOrder")}
            </button>
          </div>
        </div>
      )}

      {/* Order Review Modal */}
      {reviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-noir/85 p-0 backdrop-blur-md sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative max-h-[90svh] w-full max-w-xl overflow-y-auto rounded-t-[6px] border border-champagne/30 bg-noir-2 p-6 shadow-2xl sm:rounded-[6px] sm:p-8"
          >
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              aria-label="Close"
              className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
            >
              ×
            </button>

            <p className="text-xs uppercase tracking-[0.2em] text-champagne">
              {t("tableLabel", { code: table.code })} · {table.name}
            </p>
            <h2 className="mt-1 font-serif text-3xl font-light text-ivory">
              {t("yourOrder")}
            </h2>

            <form onSubmit={handlePlaceOrder} className="mt-6 space-y-5">
              <div className="divide-y divide-champagne/10 rounded-[6px] border border-champagne/20 bg-noir">
                {cartItems.map(({ item, qty, lineTotal }) => {
                  const name = pickLocalizedText(
                    locale,
                    item.nameKa,
                    item.nameRu,
                    item.nameEn
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-serif text-lg text-ivory">
                          {name}
                        </p>
                        <p className="text-xs text-champagne-light">
                          {lineTotal.toFixed(2)} {tMenu("currency")}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => adjustQty(item.id, -1)}
                          className="h-8 w-8 cursor-pointer rounded-[6px] border border-champagne/30 text-sm text-ivory"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm text-champagne-light">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustQty(item.id, 1)}
                          className="h-8 w-8 cursor-pointer rounded-[6px] border border-champagne/30 text-sm text-ivory"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-base">
                <span className="text-ivory-dim">{t("total")}</span>
                <span className="font-serif text-2xl text-champagne-light">
                  {cartSummary.total} {tMenu("currency")}
                </span>
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                  {t("guestNameLabel")}
                </label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder={t("guestNamePlaceholder")}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                  {t("notesLabel")}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("notesPlaceholder")}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
                />
              </div>

              {error && (
                <p className="rounded-[6px] border border-red-400/35 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCart({});
                    setReviewOpen(false);
                  }}
                  className="cursor-pointer text-xs uppercase tracking-[0.16em] text-ivory-dim hover:text-red-200"
                >
                  {t("clearCart")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {submitting ? t("placingOrder") : t("placeOrder")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
