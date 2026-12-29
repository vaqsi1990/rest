"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  cartLineKey,
  computeServiceCharge,
  formatMenuItemPriceRange,
  formatPrice,
  formatQuantityLabel,
  GROUP_ORDER,
  isDishCurrentlyAvailable,
  normalizeCategory,
} from "@/lib/menu-helpers";
import {
  staffCategoryLabel,
  staffDishName,
  staffModifierName,
  staffPieceUnit,
  staffRequestTypeLabel,
  staffStationLabel,
  staffVariantName,
  tx,
  useStaffLocale,
} from "@/lib/staff-i18n";
import type {
  MenuItemRecord,
  ServiceRequestRecord,
  TableOrderRecord,
} from "@/lib/store";
import type { WaiterTableSummary } from "@/lib/waiter-helpers";

type CategoryFilter = "all" | (typeof GROUP_ORDER)[number];
type StationFilter = "all" | "kitchen" | "bar";

type CartLine = {
  key: string;
  menuItemId: number;
  variantKey: string | null;
  modifierKeys: string[];
  quantity: number;
};

const CATEGORY_FILTERS: CategoryFilter[] = ["all", ...GROUP_ORDER];
const STATION_FILTERS: StationFilter[] = ["all", "kitchen", "bar"];

export function WaiterOrderModal({
  tables,
  currentWaiterId,
  initialTableId,
  initialGuestName,
  sourceRequest,
  onClose,
  onOrderCreated,
  onUnauthorized,
}: {
  tables: WaiterTableSummary[];
  currentWaiterId: number;
  initialTableId: number | null;
  initialGuestName?: string | null;
  sourceRequest?: ServiceRequestRecord | null;
  onClose: () => void;
  onOrderCreated: (order: TableOrderRecord, resolvedRequest: boolean) => void;
  onUnauthorized: () => void;
}) {
  const [locale] = useStaffLocale();
  const unit = staffPieceUnit(locale);

  const defaultTableSummary =
    initialTableId !== null
      ? tables.find((t) => t.table.id === initialTableId) ?? null
      : null;

  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>([]);
  const [serviceChargePercent, setServiceChargePercent] = useState(0);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [menuError, setMenuError] = useState<"load_failed" | "network_error" | null>(null);

  const [tableId, setTableId] = useState<number | null>(initialTableId);
  const [guestName, setGuestName] = useState(
    initialGuestName ?? defaultTableSummary?.guestLabel ?? ""
  );
  const [guestNameTouched, setGuestNameTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [resolveCall, setResolveCall] = useState(true);
  const [mobilePane, setMobilePane] = useState<"menu" | "cart">("menu");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [station, setStation] = useState<StationFilter>("all");
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<
    Record<number, string>
  >({});
  const [selectedModsByItem, setSelectedModsByItem] = useState<
    Record<number, string[]>
  >({});
  const [cart, setCart] = useState<Record<string, CartLine>>({});

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const onUnauthorizedRef = useRef(onUnauthorized);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(submitting);

  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  const selectedTable = useMemo(
    () => (tableId !== null ? tables.find((t) => t.table.id === tableId) ?? null : null),
    [tables, tableId]
  );

  const sourceMatchesSelectedTable = Boolean(
    sourceRequest &&
      selectedTable &&
      (sourceRequest.tableId === selectedTable.table.id ||
        (sourceRequest.tableId === null &&
          sourceRequest.tableCode.toUpperCase() ===
            selectedTable.table.code.toUpperCase()))
  );

  const canResolveSourceCall = Boolean(
    sourceMatchesSelectedTable &&
      sourceRequest &&
      sourceRequest.type === "CALL_WAITER" &&
      sourceRequest.status !== "RESOLVED" &&
      (!sourceRequest.assignedWaiterId ||
        sourceRequest.assignedWaiterId === currentWaiterId)
  );

  useEffect(() => {
    let cancelled = false;
    async function loadMenu() {
      try {
        const res = await fetch("/api/waiter/menu", { cache: "no-store" });
        if (res.status === 401) {
          if (!cancelled) onUnauthorizedRef.current();
          return;
        }
        if (!res.ok) {
          if (!cancelled) {
            setMenuError("load_failed");
          }
          return;
        }
        const payload = (await res.json()) as {
          items?: MenuItemRecord[];
          serviceChargePercent?: number;
        };
        if (cancelled) return;
        setMenuItems(Array.isArray(payload.items) ? payload.items : []);
        setServiceChargePercent(
          typeof payload.serviceChargePercent === "number"
            ? payload.serviceChargePercent
            : 0
        );
        setMenuError(null);
      } catch {
        if (!cancelled) {
          setMenuError("network_error");
        }
      } finally {
        if (!cancelled) setLoadingMenu(false);
      }
    }
    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRetryMenu() {
    setLoadingMenu(true);
    setMenuError(null);
    try {
      const res = await fetch("/api/waiter/menu", { cache: "no-store" });
      if (res.status === 401) {
        onUnauthorizedRef.current();
        return;
      }
      if (!res.ok) {
        setMenuError("load_failed");
        return;
      }
      const payload = (await res.json()) as {
        items?: MenuItemRecord[];
        serviceChargePercent?: number;
      };
      setMenuItems(Array.isArray(payload.items) ? payload.items : []);
      setServiceChargePercent(
        typeof payload.serviceChargePercent === "number"
          ? payload.serviceChargePercent
          : 0
      );
    } catch {
      setMenuError("network_error");
    } finally {
      setLoadingMenu(false);
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submittingRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const menuById = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (category !== "all" && normalizeCategory(item.category) !== category) {
        return false;
      }
      if (station !== "all" && item.station !== station) {
        return false;
      }
      if (q) {
        const hay = `${item.nameEn} ${item.nameKa} ${item.nameRu}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, category, station, search]);

  function getActiveVariantKey(item: MenuItemRecord): string | null {
    if (item.variants.length === 0) return null;
    const selected = selectedVariantByItem[item.id];
    if (selected && item.variants.some((v) => v.key === selected)) {
      return selected;
    }
    return item.variants[0].key;
  }

  function toggleModifier(itemId: number, modKey: string) {
    setSelectedModsByItem((prev) => {
      const current = prev[itemId] ?? [];
      const exists = current.includes(modKey);
      return {
        ...prev,
        [itemId]: exists
          ? current.filter((k) => k !== modKey)
          : [...current, modKey],
      };
    });
  }

  function addToCart(item: MenuItemRecord, quickQty?: number) {
    if (!isDishCurrentlyAvailable(item)) return;
    const variantKey = getActiveVariantKey(item);
    const modifierKeys = [...(selectedModsByItem[item.id] ?? [])].sort();
    const key = cartLineKey(item.id, variantKey, modifierKeys);
    const minQty = Math.max(1, item.minQuantity);
    const maxQty = Math.max(minQty, item.maxQuantity);

    setSubmitError(null);
    setCart((prev) => {
      const existing = prev[key];
      let nextQty: number;
      if (!existing) {
        nextQty =
          quickQty !== undefined
            ? Math.min(maxQty, Math.max(minQty, quickQty))
            : minQty;
      } else {
        const delta = quickQty !== undefined ? quickQty : 1;
        nextQty = Math.min(maxQty, existing.quantity + delta);
      }
      return {
        ...prev,
        [key]: {
          key,
          menuItemId: item.id,
          variantKey,
          modifierKeys,
          quantity: nextQty,
        },
      };
    });
  }

  function stepLine(key: string, delta: number) {
    setSubmitError(null);
    setCart((prev) => {
      const existing = prev[key];
      if (!existing) return prev;
      const item = menuById.get(existing.menuItemId);
      const minQty = Math.max(1, item?.minQuantity ?? 1);
      const maxQty = Math.max(minQty, item?.maxQuantity ?? 500);
      const nextQty = existing.quantity + delta;
      if (nextQty < minQty) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return {
        ...prev,
        [key]: {
          ...existing,
          quantity: Math.min(maxQty, nextQty),
        },
      };
    });
  }

  function removeLine(key: string) {
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }

  const cartLinesDetailed = useMemo(() => {
    return Object.values(cart)
      .map((line) => {
        const item = menuById.get(line.menuItemId);
        if (!item) return null;
        const variant = line.variantKey
          ? item.variants.find((v) => v.key === line.variantKey) ?? null
          : null;
        const modifiers = line.modifierKeys
          .map((k) => item.modifiers.find((m) => m.key === k))
          .filter((m): m is NonNullable<typeof m> => Boolean(m));
        const basePrice = variant
          ? Number(variant.priceGel)
          : Number(item.priceGel);
        const modDelta = modifiers.reduce(
          (sum, m) => sum + Number(m.priceDeltaGel),
          0
        );
        const unitPrice = basePrice + modDelta;
        return {
          ...line,
          item,
          variant,
          modifiers,
          unitPrice,
          lineTotal: unitPrice * line.quantity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, menuById]);

  const totals = useMemo(() => {
    const subtotal = cartLinesDetailed.reduce((sum, l) => sum + l.lineTotal, 0);
    return computeServiceCharge(subtotal, serviceChargePercent);
  }, [cartLinesDetailed, serviceChargePercent]);

  const totalItemCount = useMemo(
    () => cartLinesDetailed.reduce((sum, l) => sum + l.quantity, 0),
    [cartLinesDetailed]
  );

  const cartQtyByItemId = useMemo(() => {
    const map = new Map<number, number>();
    for (const line of cartLinesDetailed) {
      map.set(line.menuItemId, (map.get(line.menuItemId) ?? 0) + line.quantity);
    }
    return map;
  }, [cartLinesDetailed]);

  async function handleSubmit() {
    if (submitting || cartLinesDetailed.length === 0 || !tableId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/waiter/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId,
          guestName: guestName.trim() || null,
          notes: notes.trim() || null,
          locale,
          resolveRequestId:
            canResolveSourceCall && resolveCall && sourceRequest
              ? sourceRequest.id
              : undefined,
          items: cartLinesDetailed.map((l) => ({
            menuItemId: l.menuItemId,
            variantKey: l.variantKey,
            modifierKeys: l.modifierKeys,
            quantity: l.quantity,
          })),
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const payload = (await res.json().catch(() => null)) as {
        order?: TableOrderRecord;
        resolvedRequest?: boolean;
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !payload?.order) {
        setSubmitError(
          payload?.message ??
            tx(
              locale,
              "Could not place order. Please review items and try again.",
              "შეკვეთის გაფორმება ვერ მოხერხდა. შეამოწმეთ პოზიციები და სცადეთ თავიდან."
            )
        );
        return;
      }

      onOrderCreated(payload.order, Boolean(payload.resolvedRequest));
    } catch {
      setSubmitError(
        tx(
          locale,
          "Network error. Please try again.",
          "ქსელის შეცდომა. სცადეთ თავიდან."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-noir/85 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-[6px] border border-champagne/35 bg-noir-2 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-champagne/15 bg-noir px-5 py-4">
          <div className="min-w-0">
            <p className="eyebrow">
              {tx(locale, "Waiter-Assisted Order", "მიმტანის შეკვეთა")}
            </p>
            <h2 className="mt-0.5 font-serif text-2xl font-light text-champagne-light">
              {tx(locale, "Take Table Order", "მაგიდის შეკვეთის მიღება")}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="waiter-order-table"
                className="text-[11px] uppercase tracking-[0.16em] text-ivory-dim"
              >
                {tx(locale, "Table", "მაგიდა")}
              </label>
              <select
                id="waiter-order-table"
                value={tableId ?? ""}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  const resolvedId =
                    Number.isInteger(nextId) && nextId > 0 ? nextId : null;
                  setTableId(resolvedId);
                  if (!guestNameTouched) {
                    const nextTable =
                      resolvedId !== null
                        ? tables.find((t) => t.table.id === resolvedId) ?? null
                        : null;
                    setGuestName(nextTable?.guestLabel ?? "");
                  }
                }}
                className="rounded-[6px] border border-champagne/35 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
              >
                {tableId === null && (
                  <option value="">
                    {tx(locale, "Select table…", "აირჩიეთ მაგიდა…")}
                  </option>
                )}
                {tables.map((t) => (
                  <option key={t.table.id} value={t.table.id}>
                    {t.table.code} — {t.table.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded-[6px] border border-ivory/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-ivory disabled:opacity-50"
            >
              {tx(locale, "Close", "დახურვა")}
            </button>
          </div>
        </div>

        {/* Optional Source Request Banner */}
        {sourceRequest && sourceMatchesSelectedTable && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/35 bg-amber-500/10 px-5 py-2.5 text-xs text-amber-100">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[4px] border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-200">
                {staffRequestTypeLabel(locale, sourceRequest.type)}
              </span>
              <span className="font-medium">
                {tx(locale, "Table", "მაგიდა")} {sourceRequest.tableCode}
              </span>
              {sourceRequest.note && (
                <span className="italic text-amber-200/90">
                  “{sourceRequest.note}”
                </span>
              )}
            </div>
            {canResolveSourceCall && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-amber-100">
                <input
                  type="checkbox"
                  checked={resolveCall}
                  onChange={(e) => setResolveCall(e.target.checked)}
                  className="h-4 w-4 accent-champagne"
                />
                {tx(
                  locale,
                  "Also mark waiter call as resolved",
                  "ასევე დავასრულოთ გამოძახება"
                )}
              </label>
            )}
          </div>
        )}

        {/* Mobile pane switcher (< lg) */}
        <div className="grid grid-cols-2 border-b border-champagne/15 bg-noir lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane("menu")}
            className={`cursor-pointer px-4 py-2.5 text-xs uppercase tracking-[0.16em] transition-colors ${
              mobilePane === "menu"
                ? "border-b-2 border-champagne bg-champagne/10 text-champagne-light"
                : "text-ivory-dim"
            }`}
          >
            {tx(locale, "Menu", "მენიუ")}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("cart")}
            className={`cursor-pointer px-4 py-2.5 text-xs uppercase tracking-[0.16em] transition-colors ${
              mobilePane === "cart"
                ? "border-b-2 border-champagne bg-champagne/10 text-champagne-light"
                : "text-ivory-dim"
            }`}
          >
            {tx(locale, "Order", "შეკვეთა")} ({totalItemCount}) · {totals.totalGel} ₾
          </button>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_360px]">
          {/* Left: Menu Browser */}
          <div
            className={`${
              mobilePane === "menu" ? "flex" : "hidden"
            } min-h-0 flex-col border-b border-champagne/15 lg:flex lg:border-r lg:border-b-0`}
          >
            <div className="space-y-3 border-b border-champagne/15 bg-noir/50 p-4">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tx(
                  locale,
                  "Search menu items…",
                  "კერძის ძებნა…"
                )}
                className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2 text-sm text-ivory outline-none focus:border-champagne"
              />
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`cursor-pointer rounded-[6px] border px-2.5 py-1 text-[11px] uppercase tracking-wider transition-colors ${
                      category === cat
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/20 bg-noir text-ivory/75 hover:border-champagne/50"
                    }`}
                  >
                    {staffCategoryLabel(locale, cat)}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STATION_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStation(st)}
                    className={`cursor-pointer rounded-[6px] border px-2.5 py-1 text-[10px] uppercase tracking-wider transition-colors ${
                      station === st
                        ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                        : "border-ivory/15 bg-noir text-ivory-dim hover:border-ivory/35"
                    }`}
                  >
                    {staffStationLabel(locale, st)}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {loadingMenu ? (
                <p className="py-12 text-center text-sm text-ivory-dim">
                  {tx(locale, "Loading menu…", "მენიუ იტვირთება…")}
                </p>
              ) : menuError ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-red-200">
                    {menuError === "network_error"
                      ? tx(
                          locale,
                          "Network error while loading the menu.",
                          "ქსელის შეცდომა მენიუს ჩატვირთვისას."
                        )
                      : tx(
                          locale,
                          "Could not load the menu.",
                          "მენიუს ჩატვირთვა ვერ მოხერხდა."
                        )}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRetryMenu()}
                    className="btn-lux mt-4 cursor-pointer px-4! py-2! text-xs!"
                  >
                    {tx(locale, "Retry", "თავიდან ცდა")}
                  </button>
                </div>
              ) : filteredItems.length === 0 ? (
                <p className="py-12 text-center text-sm text-ivory-dim">
                  {tx(
                    locale,
                    "No menu items match your filter.",
                    "ფილტრის მიხედვით კერძი ვერ მოიძებნა."
                  )}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredItems.map((item) => {
                    const availableNow = isDishCurrentlyAvailable(item);
                    const activeVariantKey = getActiveVariantKey(item);
                    const activeVariant = activeVariantKey
                      ? item.variants.find((v) => v.key === activeVariantKey) ??
                        null
                      : null;
                    const chosenMods = selectedModsByItem[item.id] ?? [];
                    const priceLabel = activeVariant
                      ? `${formatPrice(activeVariant.priceGel)} ₾${
                          item.pricingUnit === "piece" ? ` / ${unit}` : ""
                        }`
                      : formatMenuItemPriceRange(item, "₾", unit);

                    return (
                      <article
                        key={item.id}
                        className={`flex flex-col justify-between rounded-[6px] border p-3.5 ${
                          availableNow
                            ? "border-champagne/20 bg-noir"
                            : "border-ivory/10 bg-noir/50 opacity-65"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-lg leading-snug text-champagne-light">
                              {staffDishName(locale, item)}
                            </h3>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {(cartQtyByItemId.get(item.id) ?? 0) > 0 && (
                                <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
                                  {cartQtyByItemId.get(item.id)}
                                </span>
                              )}
                              <span
                                className={`rounded-[4px] border px-1.5 py-0.5 text-[9px] uppercase tracking-wider ${
                                  item.station === "bar"
                                    ? "border-sky-400/35 bg-sky-500/15 text-sky-200"
                                    : "border-champagne/25 bg-champagne/10 text-ivory-dim"
                                }`}
                              >
                                {staffStationLabel(locale, item.station)}
                              </span>
                            </div>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-medium text-ivory">
                              {priceLabel}
                            </span>
                            {item.minQuantity > 1 && (
                              <span className="text-[11px] text-ivory-dim">
                                {tx(
                                  locale,
                                  `min ${item.minQuantity}`,
                                  `მინ. ${item.minQuantity}`
                                )}
                              </span>
                            )}
                            {!availableNow &&
                              item.availableFrom &&
                              item.availableUntil && (
                                <span className="rounded-[4px] border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-200">
                                  {item.availableFrom}–{item.availableUntil}
                                </span>
                              )}
                          </div>

                          {item.variants.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {item.variants.map((v) => {
                                const isSel = v.key === activeVariantKey;
                                return (
                                  <button
                                    key={v.key}
                                    type="button"
                                    onClick={() =>
                                      setSelectedVariantByItem((prev) => ({
                                        ...prev,
                                        [item.id]: v.key,
                                      }))
                                    }
                                    className={`cursor-pointer rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                                      isSel
                                        ? "border-champagne bg-champagne/20 text-champagne-light"
                                        : "border-ivory/15 text-ivory/75 hover:border-champagne/45"
                                    }`}
                                  >
                                    {staffVariantName(locale, {
                                      variantLabelEn: v.labelEn,
                                      variantLabelKa: v.labelKa,
                                    })}{" "}
                                    ({formatPrice(v.priceGel)} ₾)
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {item.modifiers.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {item.modifiers.map((m) => {
                                const checked = chosenMods.includes(m.key);
                                const delta = Number(m.priceDeltaGel);
                                return (
                                  <button
                                    key={m.key}
                                    type="button"
                                    onClick={() => toggleModifier(item.id, m.key)}
                                    className={`cursor-pointer rounded-[4px] border px-2 py-0.5 text-[10px] transition-colors ${
                                      checked
                                        ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                                        : "border-ivory/15 text-ivory-dim hover:border-ivory/35"
                                    }`}
                                  >
                                    {checked ? "✓ " : "+ "}
                                    {staffModifierName(locale, m)}
                                    {delta > 0 ? ` (+${formatPrice(delta)} ₾)` : ""}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {item.quickCounts.length > 0 &&
                            item.quickCounts.map((cnt) => (
                              <button
                                key={cnt}
                                type="button"
                                disabled={!availableNow}
                                onClick={() => addToCart(item, cnt)}
                                className="cursor-pointer rounded-[4px] border border-champagne/30 px-2 py-1.5 text-[11px] text-champagne-light hover:bg-champagne/15 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                +{cnt}
                              </button>
                            ))}
                          <button
                            type="button"
                            disabled={!availableNow}
                            onClick={() => addToCart(item)}
                            className="btn-lux ml-auto cursor-pointer px-3! py-1.5! text-[11px]! disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {tx(locale, "+ Add", "+ დამატება")}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Cart & Submit */}
          <div
            className={`${
              mobilePane === "cart" ? "flex" : "hidden"
            } min-h-0 flex-col bg-noir/70 lg:flex`}
          >
            <div className="flex items-center justify-between border-b border-champagne/15 px-4 py-3">
              <h3 className="text-xs uppercase tracking-[0.18em] text-champagne">
                {tx(locale, "Order Summary", "შეკვეთა")} ({totalItemCount})
              </h3>
              {cartLinesDetailed.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart({})}
                  className="cursor-pointer text-[11px] text-ivory-dim underline hover:text-ivory"
                >
                  {tx(locale, "Clear", "გასუფთავება")}
                </button>
              )}
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
              {cartLinesDetailed.length === 0 ? (
                <p className="py-8 text-center text-xs text-ivory-dim">
                  {tx(
                    locale,
                    "Add items from the menu to build this table's order.",
                    "დაამატეთ კერძები მენიუდან შეკვეთის შესაქმნელად."
                  )}
                </p>
              ) : (
                cartLinesDetailed.map((line) => (
                  <div
                    key={line.key}
                    className="rounded-[6px] border border-champagne/15 bg-noir-2 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm text-champagne-light">
                          {staffDishName(locale, line.item)}
                        </p>
                        {line.variant && (
                          <p className="text-[11px] text-ivory-dim">
                            {staffVariantName(locale, {
                              variantLabelEn: line.variant.labelEn,
                              variantLabelKa: line.variant.labelKa,
                            })}
                          </p>
                        )}
                        {line.modifiers.length > 0 && (
                          <p className="text-[11px] text-ivory-dim">
                            +{" "}
                            {line.modifiers
                              .map((m) => staffModifierName(locale, m))
                              .join(", ")}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={tx(locale, "Remove item", "წაშლა")}
                        className="cursor-pointer px-1 text-sm text-ivory-dim hover:text-red-300"
                      >
                        ×
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => stepLine(line.key, -1)}
                          className="h-7 w-7 cursor-pointer rounded-[4px] border border-champagne/30 text-sm text-ivory hover:bg-champagne/15"
                        >
                          −
                        </button>
                        <span className="min-w-[44px] text-center text-xs text-ivory">
                          {formatQuantityLabel(
                            line.quantity,
                            line.item.pricingUnit,
                            unit
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => stepLine(line.key, 1)}
                          className="h-7 w-7 cursor-pointer rounded-[4px] border border-champagne/30 text-sm text-ivory hover:bg-champagne/15"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-xs font-medium text-ivory">
                        {formatPrice(line.lineTotal)} ₾
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 border-t border-champagne/15 bg-noir p-4">
              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-ivory-dim">
                  {tx(locale, "Guest Name (optional)", "სტუმრის სახელი (არასავ.)")}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={guestName}
                  onChange={(e) => {
                    setGuestNameTouched(true);
                    setGuestName(e.target.value);
                  }}
                  placeholder={tx(locale, "e.g., Giorgi", "მაგ., გიორგი")}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-1.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-ivory-dim">
                  {tx(
                    locale,
                    "Order / Kitchen Notes (optional)",
                    "შენიშვნა სამზარეულოსთვის (არასავ.)"
                  )}
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={tx(
                    locale,
                    "Allergies, no onion, serve together…",
                    "ალერგია, უხახვოდ, ერთად მიტანა…"
                  )}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-1.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div className="space-y-1 border-t border-champagne/15 pt-2.5 text-xs">
                <div className="flex justify-between text-ivory-dim">
                  <span>{tx(locale, "Subtotal", "ჯამი")}</span>
                  <span>{totals.subtotalGel} ₾</span>
                </div>
                {serviceChargePercent > 0 && (
                  <div className="flex justify-between text-ivory-dim">
                    <span>
                      {tx(locale, "Service Charge", "მომსახურება")} (
                      {serviceChargePercent}%)
                    </span>
                    <span>{totals.serviceChargeGel} ₾</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-base text-champagne-light">
                  <span>{tx(locale, "Total", "სულ")}</span>
                  <span>{totals.totalGel} ₾</span>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-[6px] border border-red-400/45 bg-red-500/15 px-3 py-2 text-xs text-red-200"
                >
                  {submitError}
                </div>
              )}

              <button
                type="button"
                disabled={
                  submitting || cartLinesDetailed.length === 0 || !tableId
                }
                onClick={() => void handleSubmit()}
                className="btn-lux-solid w-full cursor-pointer py-3! text-xs! disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting
                  ? tx(locale, "Sending Order…", "შეკვეთა იგზავნება…")
                  : tx(
                      locale,
                      "Send Order to Kitchen",
                      "შეკვეთის გაგზავნა სამზარეულოში"
                    )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
