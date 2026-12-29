"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import {
  cartLineKey,
  computeServiceCharge,
  DIETARY_TAGS,
  formatMenuItemPriceRange,
  formatPrice,
  formatQuantityLabel,
  isDishCurrentlyAvailable,
  isNextImageOptimizable,
  normalizeCategory,
  pickLocalizedText,
  pickVariantLabel,
  type DietaryTag,
  type MenuItemModifier,
  type MenuItemVariant,
  type MenuStation,
  type PricingUnit,
  type SelectedOrderModifier,
  type ServiceRequestType,
} from "@/lib/menu-helpers";
import { normalizeOrderStatus } from "@/lib/order-workflow";
import { LanguageSwitcher } from "./LanguageSwitcher";

type OrderMenuItem = {
  id: number;
  slug: string;
  category: string;
  priceGel: string;
  pricingUnit: PricingUnit;
  minQuantity: number;
  maxQuantity: number;
  quickCounts: number[];
  variants: MenuItemVariant[];
  imageUrl: string | null;
  station: MenuStation;
  dietaryTags: DietaryTag[];
  modifiers: MenuItemModifier[];
  availableFrom: string | null;
  availableUntil: string | null;
  isFeatured: boolean;
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
};

type CartEntry = {
  menuItemId: number;
  variantKey: string | null;
  modifierKeys: string[];
  quantity: number;
};

type TrackedOrder = {
  id: number;
  orderNumber: string;
  tableCode: string;
  tableName: string;
  guestName: string | null;
  notes: string | null;
  status: string;
  paymentStatus?: string;
  subtotalGel?: string;
  serviceChargePercent?: number;
  serviceChargeGel?: string;
  totalGel: string;
  items: {
    id: number;
    itemNameEn: string;
    itemNameKa: string;
    itemNameRu: string;
    variantKey?: string | null;
    variantLabelEn?: string | null;
    variantLabelKa?: string | null;
    variantLabelRu?: string | null;
    pricingUnit?: PricingUnit | string;
    selectedModifiers?: SelectedOrderModifier[];
    unitPriceGel: string;
    quantity: number;
  }[];
  createdAt: string;
};

type TabSummary = {
  subtotalGel: string;
  serviceChargePercent: number;
  serviceChargeGel: string;
  totalGel: string;
};

const CATEGORIES = [
  "all",
  "starters",
  "mains",
  "desserts",
  "non_alcohol_drinks",
  "alcohol_drinks",
] as const;
const PROGRESS_STEPS = [
  "NEW",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "SERVED",
] as const;
type CategoryFilter = (typeof CATEGORIES)[number];

const STATUS_BADGE: Record<string, string> = {
  NEW: "border-champagne/50 bg-champagne/20 text-champagne-light",
  ACCEPTED: "border-amber-300/50 bg-amber-500/15 text-amber-200",
  PREPARING: "border-sky-400/40 bg-sky-500/15 text-sky-200",
  READY: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
  SERVED: "border-ivory/25 bg-white/5 text-ivory/80",
  CANCELLED: "border-red-400/40 bg-red-500/15 text-red-200",
};

export function TableOrderClient({
  restaurantName,
  serviceChargePercent,
  googleReviewUrl,
  wifiName,
  wifiPassword,
  table,
  items,
}: {
  restaurantName: string;
  serviceChargePercent: number;
  googleReviewUrl: string;
  wifiName: string;
  wifiPassword: string;
  table: {
    code: string;
    name: string;
    seats: number;
    qrToken: string;
    pinRequired: boolean;
  };
  items: OrderMenuItem[];
}) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("TableOrder");
  const tCat = useTranslations("Categories");
  const tMenu = useTranslations("Menu");
  const tDiet = useTranslations("Dietary");

  const pinStorageKey = `nr_pin_${table.qrToken}`;
  const cartStorageKey = `nr_cart_${table.qrToken}`;

  const [category, setCategory] = useState<CategoryFilter>("all");
  const [dietFilter, setDietFilter] = useState<"all" | DietaryTag>("all");
  const [search, setSearch] = useState("");
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<
    Record<number, string>
  >({});
  const [selectedModsByItem, setSelectedModsByItem] = useState<
    Record<number, string[]>
  >({});
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [reviewOpen, setReviewOpen] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Table PIN state
  const [pin, setPin] = useState("");
  const [pinDraft, setPinDraft] = useState("");
  const [pinLocked, setPinLocked] = useState(table.pinRequired);
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Combined Table Tab & Waiter Call
  const [tabOrders, setTabOrders] = useState<TrackedOrder[]>([]);
  const [tabSummary, setTabSummary] = useState<TabSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<TrackedOrder[]>([]);
  const [showTracker, setShowTracker] = useState(false);
  const [serviceMsg, setServiceMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [callingService, setCallingService] = useState(false);

  // Feedback
  const [rating, setRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const tabEtagRef = useRef<string | null>(null);
  const cartHydratedRef = useRef(false);
  const serviceMsgTimerRef = useRef<number | null>(null);

  const showServiceMsg = useCallback(
    (type: "success" | "error", text: string) => {
      if (serviceMsgTimerRef.current !== null) {
        window.clearTimeout(serviceMsgTimerRef.current);
      }
      setServiceMsg({ type, text });
      serviceMsgTimerRef.current = window.setTimeout(() => {
        setServiceMsg(null);
        serviceMsgTimerRef.current = null;
      }, 5000);
    },
    []
  );

  const clearStalePin = useCallback(() => {
    setPin("");
    setPinDraft("");
    setPinLocked(true);
    tabEtagRef.current = null;
    try {
      window.sessionStorage.removeItem(pinStorageKey);
    } catch {
      // ignore storage errors
    }
  }, [pinStorageKey]);

  useEffect(() => {
    return () => {
      if (serviceMsgTimerRef.current !== null) {
        window.clearTimeout(serviceMsgTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!reviewOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReviewOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [reviewOpen]);

  const itemsById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  // Restore saved cart for this table across accidental refreshes
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = window.sessionStorage.getItem(cartStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const restored: Record<string, CartEntry> = {};
            for (const entry of Object.values(
              parsed as Record<string, unknown>
            )) {
              if (!entry || typeof entry !== "object") continue;
              const e = entry as Partial<CartEntry>;
              const menuItemId = Number(e.menuItemId);
              if (!Number.isInteger(menuItemId)) continue;
              const item = itemsById.get(menuItemId);
              if (!item || !isDishCurrentlyAvailable(item)) continue;

              const rawQty = Number(e.quantity);
              if (!Number.isFinite(rawQty) || rawQty <= 0) continue;
              const quantity = Math.min(
                item.maxQuantity,
                Math.max(item.minQuantity, Math.floor(rawQty))
              );

              let validVariantKey: string | null = null;
              if (item.variants.length > 0) {
                if (
                  typeof e.variantKey !== "string" ||
                  !item.variants.some((v) => v.key === e.variantKey)
                ) {
                  continue;
                }
                validVariantKey = e.variantKey;
              }

              const allowedMods = new Set(item.modifiers.map((m) => m.key));
              const validModifierKeys = Array.isArray(e.modifierKeys)
                ? [
                    ...new Set(
                      e.modifierKeys.filter(
                        (k): k is string =>
                          typeof k === "string" && allowedMods.has(k)
                      )
                    ),
                  ].sort()
                : [];

              const key = cartLineKey(
                item.id,
                validVariantKey,
                validModifierKeys
              );
              restored[key] = {
                menuItemId: item.id,
                variantKey: validVariantKey,
                modifierKeys: validModifierKeys,
                quantity,
              };
            }
            if (Object.keys(restored).length > 0) {
              setCart(restored);
            }
          }
        }
      } catch {
        // ignore storage/parse errors
      } finally {
        cartHydratedRef.current = true;
      }
    });
  }, [cartStorageKey, itemsById]);

  // Persist cart changes for this table session (clears automatically when empty)
  useEffect(() => {
    if (!cartHydratedRef.current) return;
    try {
      if (Object.keys(cart).length === 0) {
        window.sessionStorage.removeItem(cartStorageKey);
      } else {
        window.sessionStorage.setItem(cartStorageKey, JSON.stringify(cart));
      }
    } catch {
      // ignore storage errors
    }
  }, [cart, cartStorageKey]);

  // Restore saved PIN for this table session
  useEffect(() => {
    if (!table.pinRequired) return;
    queueMicrotask(() => {
      try {
        const saved = window.sessionStorage.getItem(pinStorageKey);
        if (saved) {
          setPin(saved);
          setPinLocked(false);
        }
      } catch {
        // ignore storage errors
      }
    });
  }, [pinStorageKey, table.pinRequired]);

  const fetchTab = useCallback(
    async (pinToUse: string) => {
      try {
        const headers: Record<string, string> = {};
        if (pinToUse) headers["x-table-pin"] = pinToUse;
        if (tabEtagRef.current) headers["If-None-Match"] = tabEtagRef.current;

        const res = await fetch(
          `/api/table-orders/tab?token=${encodeURIComponent(table.qrToken)}`,
          {
            cache: "no-store",
            headers: Object.keys(headers).length > 0 ? headers : undefined,
          }
        );
        if (res.status === 304 || !res.ok) return;
        const etag = res.headers.get("etag");
        if (etag) tabEtagRef.current = etag;
        const data = (await res.json()) as {
          pinRequired?: boolean;
          orders?: TrackedOrder[];
          summary?: TabSummary;
        };
        if (data.pinRequired) {
          clearStalePin();
          return;
        }
        setTabOrders(data.orders ?? []);
        setTabSummary(data.summary ?? null);
        setRecentOrders([]);
      } catch {
        // ignore network hiccup
      }
    },
    [table.qrToken, clearStalePin]
  );

  const hasActiveOrders =
    tabOrders.some((o) => {
      const s = normalizeOrderStatus(o.status);
      return s !== "SERVED" && s !== "CANCELLED";
    }) ||
    recentOrders.some((o) => {
      const s = normalizeOrderStatus(o.status);
      return s !== "SERVED" && s !== "CANCELLED";
    });

  // Initial fetch once when unlocked
  useEffect(() => {
    if (pinLocked) return;
    const initTimer = window.setTimeout(() => {
      void fetchTab(pin);
    }, 0);
    return () => window.clearTimeout(initTimer);
  }, [pinLocked, pin, fetchTab]);

  // Only poll every 8s when tab is visible AND guest has active orders or tracker open
  useEffect(() => {
    if (pinLocked || (!showTracker && !hasActiveOrders)) return;
    const syncIfVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchTab(pin);
      }
    };
    const id = window.setInterval(syncIfVisible, 8000);
    document.addEventListener("visibilitychange", syncIfVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", syncIfVisible);
    };
  }, [pinLocked, pin, showTracker, hasActiveOrders, fetchTab]);

  async function handleUnlockPin(e: FormEvent) {
    e.preventDefault();
    if (unlocking) return;
    setPinError(null);
    const candidate = pinDraft.trim();
    if (!candidate) return;
    setUnlocking(true);
    try {
      const res = await fetch(
        `/api/table-orders/tab?token=${encodeURIComponent(table.qrToken)}`,
        {
          cache: "no-store",
          headers: { "x-table-pin": candidate },
        }
      );
      if (res.status === 429) {
        setPinError(t("errorRateLimited"));
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        pinRequired?: boolean;
        orders?: TrackedOrder[];
        summary?: TabSummary;
      } | null;
      if (!res.ok || data?.pinRequired) {
        setPinError(t("pinInvalid"));
        return;
      }
      setPin(candidate);
      setPinLocked(false);
      tabEtagRef.current = res.headers.get("etag");
      setTabOrders(data?.orders ?? []);
      setTabSummary(data?.summary ?? null);
      setRecentOrders([]);
      try {
        window.sessionStorage.setItem(pinStorageKey, candidate);
      } catch {
        // ignore
      }
    } catch {
      setPinError(t("errorGeneric"));
    } finally {
      setUnlocking(false);
    }
  }

  const allTrackedOrders = useMemo(() => {
    const map = new Map<string, TrackedOrder>();
    for (const o of tabOrders) map.set(o.orderNumber, o);
    for (const o of recentOrders) {
      if (!map.has(o.orderNumber)) map.set(o.orderNumber, o);
    }
    return Array.from(map.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [tabOrders, recentOrders]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const catOk =
        category === "all" || normalizeCategory(item.category) === category;
      const dietOk =
        dietFilter === "all" || item.dietaryTags.includes(dietFilter);
      if (!catOk || !dietOk) return false;
      if (!q) return true;
      return (
        item.nameEn.toLowerCase().includes(q) ||
        item.nameKa.toLowerCase().includes(q) ||
        item.nameRu.toLowerCase().includes(q) ||
        item.descriptionEn.toLowerCase().includes(q) ||
        item.descriptionKa.toLowerCase().includes(q) ||
        item.descriptionRu.toLowerCase().includes(q)
      );
    });
  }, [items, category, dietFilter, search]);

  const presentDietaryTags = useMemo(() => {
    const s = new Set<DietaryTag>();
    for (const it of items) {
      for (const tag of it.dietaryTags) s.add(tag);
    }
    return DIETARY_TAGS.filter((tKey) => s.has(tKey));
  }, [items]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .map(([key, entry]) => {
        const item = itemsById.get(entry.menuItemId);
        if (!item || entry.quantity <= 0) return null;
        const variant = entry.variantKey
          ? item.variants.find((v) => v.key === entry.variantKey) ?? null
          : null;
        const mods = entry.modifierKeys
          .map((k) => item.modifiers.find((m) => m.key === k))
          .filter((m): m is MenuItemModifier => Boolean(m));
        const modsDelta = mods.reduce((a, m) => a + Number(m.priceDeltaGel), 0);
        const unitPrice =
          (variant ? Number(variant.priceGel) : Number(item.priceGel)) +
          modsDelta;
        return {
          key,
          item,
          variant,
          variantKey: variant?.key ?? null,
          mods,
          modifierKeys: entry.modifierKeys,
          qty: entry.quantity,
          unitPrice,
          lineTotal: unitPrice * entry.quantity,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }, [cart, itemsById]);

  const cartTotals = useMemo(() => {
    const subtotal = cartLines.reduce((sum, c) => sum + c.lineTotal, 0);
    return {
      count: cartLines.length,
      ...computeServiceCharge(subtotal, serviceChargePercent),
    };
  }, [cartLines, serviceChargePercent]);

  function getActiveVariant(item: OrderMenuItem): MenuItemVariant | null {
    if (item.variants.length === 0) return null;
    const chosenKey = selectedVariantByItem[item.id];
    return item.variants.find((v) => v.key === chosenKey) ?? item.variants[0];
  }

  function getActiveModKeys(item: OrderMenuItem): string[] {
    return selectedModsByItem[item.id] ?? [];
  }

  function toggleModifier(itemId: number, modKey: string) {
    setSelectedModsByItem((prev) => {
      const cur = prev[itemId] ?? [];
      return {
        ...prev,
        [itemId]: cur.includes(modKey)
          ? cur.filter((k) => k !== modKey)
          : [...cur, modKey],
      };
    });
  }

  function setLineQty(
    item: OrderMenuItem,
    variantKey: string | null,
    modifierKeys: string[],
    targetQty: number
  ) {
    const key = cartLineKey(item.id, variantKey, modifierKeys);
    setQtyDrafts((prev) => {
      if (!(key in prev)) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

    const isRemovingLast =
      targetQty <= 0 && key in cart && Object.keys(cart).length === 1;

    setCart((prev) => {
      if (targetQty <= 0) {
        if (!(key in prev)) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      const clamped = Math.max(
        item.minQuantity,
        Math.min(item.maxQuantity, Math.floor(targetQty))
      );
      return {
        ...prev,
        [key]: {
          menuItemId: item.id,
          variantKey,
          modifierKeys: [...modifierKeys].sort(),
          quantity: clamped,
        },
      };
    });

    if (isRemovingLast) {
      setReviewOpen(false);
    }
  }

  function adjustLineQty(
    item: OrderMenuItem,
    variantKey: string | null,
    modifierKeys: string[],
    delta: number
  ) {
    const key = cartLineKey(item.id, variantKey, modifierKeys);
    const current = cart[key]?.quantity ?? 0;
    if (delta > 0) {
      setLineQty(
        item,
        variantKey,
        modifierKeys,
        current === 0 ? item.minQuantity : current + delta
      );
    } else {
      setLineQty(
        item,
        variantKey,
        modifierKeys,
        current <= item.minQuantity ? 0 : current + delta
      );
    }
  }

  function handleQtyDraftChange(key: string, value: string) {
    if (/^\d{0,4}$/.test(value)) {
      setQtyDrafts((prev) => ({ ...prev, [key]: value }));
    }
  }

  function commitQtyDraft(
    item: OrderMenuItem,
    variantKey: string | null,
    modifierKeys: string[]
  ) {
    const key = cartLineKey(item.id, variantKey, modifierKeys);
    const raw = qtyDrafts[key];
    if (raw === undefined) return;
    const parsed = Number(raw);
    setLineQty(
      item,
      variantKey,
      modifierKeys,
      Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0
    );
  }

  async function sendServiceCall(type: ServiceRequestType) {
    setCallingService(true);
    setServiceMsg(null);
    try {
      const res = await fetch("/api/table-calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: table.qrToken,
          pin,
          type,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (res.status === 429) {
        showServiceMsg("error", t("errorRateLimited"));
        return;
      }
      if (res.status === 403 && data?.error === "invalid_pin") {
        clearStalePin();
        return;
      }
      if (!res.ok) {
        showServiceMsg("error", t("serviceRequestError"));
        return;
      }
      showServiceMsg("success", t("serviceRequestSent"));
    } catch {
      showServiceMsg("error", t("serviceRequestError"));
    } finally {
      setCallingService(false);
    }
  }

  async function handlePlaceOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Commit any pending typed quantities before sending the order
    const hasDrafts = Object.keys(qtyDrafts).length > 0;
    const effectiveLines = cartLines
      .map((c) => {
        const raw = qtyDrafts[c.key];
        if (raw === undefined) return c;
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return { ...c, qty: 0 };
        }
        const clamped = Math.max(
          c.item.minQuantity,
          Math.min(c.item.maxQuantity, Math.floor(parsed))
        );
        return { ...c, qty: clamped };
      })
      .filter((c) => c.qty > 0);

    if (hasDrafts) {
      const nextCart: Record<string, CartEntry> = {};
      for (const line of effectiveLines) {
        nextCart[line.key] = {
          menuItemId: line.item.id,
          variantKey: line.variantKey,
          modifierKeys: [...line.modifierKeys].sort(),
          quantity: line.qty,
        };
      }
      setCart(nextCart);
      setQtyDrafts({});
    }

    if (effectiveLines.length === 0) {
      setReviewOpen(false);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/table-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: table.qrToken,
          pin,
          guestName,
          notes,
          locale,
          items: effectiveLines.map((c) => ({
            menuItemId: c.item.id,
            variantKey: c.variantKey,
            modifierKeys: c.modifierKeys,
            quantity: c.qty,
          })),
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        order?: TrackedOrder;
        error?: string;
        itemName?: string;
      } | null;

      if (res.status === 429) {
        setError(t("errorRateLimited"));
        return;
      }
      if (res.status === 403 && data?.error === "invalid_pin") {
        clearStalePin();
        setReviewOpen(false);
        return;
      }
      if (
        data?.error === "dish_outside_schedule" ||
        data?.error === "menu_item_unavailable" ||
        data?.error === "invalid_quantity"
      ) {
        setError(
          data.itemName
            ? `${data.itemName}: ${t("errorGeneric")}`
            : t("errorGeneric")
        );
        return;
      }
      if (!res.ok || !data?.order) {
        setError(t("errorGeneric"));
        return;
      }

      setRecentOrders((prev) => [data.order!, ...prev]);
      setCart({});
      setQtyDrafts({});
      setNotes("");
      setReviewOpen(false);
      setShowTracker(true);
      tabEtagRef.current = null;
      await fetchTab(pin);
    } catch {
      setError(t("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendFeedback(e: FormEvent) {
    e.preventDefault();
    if (rating < 1 || rating > 5) return;
    setSendingFeedback(true);
    setFeedbackError(null);
    try {
      const latestServed = allTrackedOrders.find(
        (o) => normalizeOrderStatus(o.status) === "SERVED"
      );
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: table.qrToken,
          pin,
          orderId: latestServed?.id ?? null,
          guestName,
          rating,
          comment: feedbackComment,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (res.status === 429) {
        setFeedbackError(t("errorRateLimited"));
        return;
      }
      if (res.status === 403 && data?.error === "invalid_pin") {
        clearStalePin();
        return;
      }
      if (!res.ok) {
        setFeedbackError(t("errorGeneric"));
        return;
      }
      setFeedbackSubmitted(true);
    } catch {
      setFeedbackError(t("errorGeneric"));
    } finally {
      setSendingFeedback(false);
    }
  }

  if (pinLocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-noir px-4">
        <div className="w-full max-w-sm rounded-[6px] border border-champagne/30 bg-noir-2 p-8 text-center shadow-2xl">
          <p className="eyebrow">{restaurantName}</p>
          <p className="mt-2 text-xs uppercase tracking-[0.2em] text-champagne-light">
            {t("tableLabel", { code: table.code })} · {table.name}
          </p>
          <h1 className="mt-4 font-serif text-3xl font-light text-ivory">
            {t("pinTitle")}
          </h1>
          <p className="mt-2 text-sm text-ivory/75">{t("pinSubtitle")}</p>
          <form onSubmit={handleUnlockPin} className="mt-6 space-y-4">
            <input
              type="text"
              inputMode="numeric"
              required
              autoFocus
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value)}
              placeholder={t("pinPlaceholder")}
              className="w-full rounded-[6px] border border-champagne/30 bg-noir px-4 py-3 text-center font-mono text-xl tracking-[0.35em] text-champagne-light outline-none focus:border-champagne"
            />
            {pinError && <p className="text-sm text-red-200">{pinError}</p>}
            <button
              type="submit"
              disabled={unlocking}
              className="btn-lux-solid w-full cursor-pointer disabled:opacity-60"
            >
              {unlocking ? "…" : t("pinSubmit")}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-noir pb-28 text-ivory">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3.5">
          <div className="min-w-0">
            <Link
              href="/"
              className="block truncate font-serif text-sm font-light uppercase tracking-[0.12em] text-ivory sm:text-lg sm:tracking-[0.22em]"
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
            {allTrackedOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTracker((prev) => !prev)}
                className="cursor-pointer rounded-[6px] border border-champagne/35 bg-champagne/10 px-3 py-2 text-xs uppercase tracking-wider text-champagne-light transition-colors hover:bg-champagne hover:text-noir"
              >
                {t("ordersButton")} ({allTrackedOrders.length})
              </button>
            )}
            <LanguageSwitcher />
          </div>
        </div>

        {/* Waiter Call & Bill Bar */}
        <div className="border-t border-champagne/10 bg-noir-2/70">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={callingService}
                onClick={() => sendServiceCall("CALL_WAITER")}
                className="cursor-pointer rounded-[6px] border border-champagne/30 bg-noir px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light hover:border-champagne disabled:opacity-50"
              >
                🔔 {t("callWaiter")}
              </button>
              <button
                type="button"
                disabled={callingService}
                onClick={() => sendServiceCall("REQUEST_BILL_CASH")}
                className="cursor-pointer rounded-[6px] border border-emerald-400/30 bg-noir px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-emerald-200 hover:border-emerald-400 disabled:opacity-50"
              >
                💵 {t("requestBillCash")}
              </button>
              <button
                type="button"
                disabled={callingService}
                onClick={() => sendServiceCall("REQUEST_BILL_CARD")}
                className="cursor-pointer rounded-[6px] border border-sky-400/30 bg-noir px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-sky-200 hover:border-sky-400 disabled:opacity-50"
              >
                💳 {t("requestBillCard")}
              </button>
            </div>
            {wifiName && (
              <p className="text-[11px] text-ivory-dim">
                {t("wifiLabel")}:{" "}
                <span className="text-ivory/85">{wifiName}</span>
                {wifiPassword ? ` / ${wifiPassword}` : ""}
              </p>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
        {serviceMsg && (
          <div
            role="status"
            className={`mb-6 rounded-[6px] border px-4 py-3 text-center text-sm ${
              serviceMsg.type === "error"
                ? "border-red-400/40 bg-red-500/15 text-red-200"
                : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            {serviceMsg.text}
          </div>
        )}

        {/* Combined Table Bill & Live Order Tracker */}
        {showTracker && allTrackedOrders.length > 0 && (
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

            {tabSummary && tabOrders.length > 0 && (
              <div className="rounded-[6px] border border-champagne/40 bg-champagne/10 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-champagne">
                  {t("combinedTabTitle")}
                </p>
                <div className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between text-ivory/80">
                    <span>{t("subtotal")}</span>
                    <span>
                      {tabSummary.subtotalGel} {tMenu("currency")}
                    </span>
                  </div>
                  {tabSummary.serviceChargePercent > 0 && (
                    <div className="flex justify-between text-ivory/80">
                      <span>
                        {t("serviceCharge", {
                          percent: tabSummary.serviceChargePercent,
                        })}
                      </span>
                      <span>
                        {tabSummary.serviceChargeGel} {tMenu("currency")}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-champagne/25 pt-2 font-serif text-xl text-champagne-light">
                    <span>{t("total")}</span>
                    <span>
                      {tabSummary.totalGel} {tMenu("currency")}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-4 pt-2">
              {allTrackedOrders.map((order) => {
                const normalizedStatus = normalizeOrderStatus(order.status);
                const stepIdx = PROGRESS_STEPS.indexOf(
                  normalizedStatus as (typeof PROGRESS_STEPS)[number]
                );
                const statusLabel = t(`status.${normalizedStatus.toLowerCase()}`);

                return (
                  <article
                    key={order.orderNumber}
                    className="rounded-[6px] border border-champagne/20 bg-noir p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                        {t("orderNumber")}:{" "}
                        <span className="text-champagne-light">
                          {order.orderNumber}
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        {order.paymentStatus === "PAID" && (
                          <span className="rounded-[4px] border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-emerald-200">
                            {t("status.paid")}
                          </span>
                        )}
                        <span
                          className={`rounded-[4px] border px-2.5 py-0.5 text-[11px] uppercase tracking-[0.14em] ${
                            STATUS_BADGE[normalizedStatus] ?? STATUS_BADGE.NEW
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    {normalizedStatus !== "CANCELLED" && (
                      <div className="mt-4 grid grid-cols-5 gap-1.5">
                        {PROGRESS_STEPS.map((st, idx) => {
                          const done = stepIdx >= 0 && idx <= stepIdx;
                          return (
                            <div key={st} className="text-center">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  done ? "bg-champagne" : "bg-white/10"
                                }`}
                              />
                              <p
                                className={`mt-1.5 text-[9px] uppercase tracking-wider sm:text-[10px] ${
                                  done ? "text-champagne-light" : "text-ivory/40"
                                }`}
                              >
                                {t(`status.${st.toLowerCase()}`)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <ul className="mt-4 space-y-1.5 border-t border-champagne/10 pt-3 text-sm text-ivory/85">
                      {order.items.map((it) => {
                        const vLabel = it.variantLabelEn
                          ? pickVariantLabel(locale, {
                              labelKa: it.variantLabelKa || it.variantLabelEn,
                              labelRu: it.variantLabelRu || it.variantLabelEn,
                              labelEn: it.variantLabelEn,
                            })
                          : null;
                        return (
                          <li
                            key={it.id}
                            className="flex items-start justify-between gap-3"
                          >
                            <div>
                              <span>
                                {formatQuantityLabel(
                                  it.quantity,
                                  it.pricingUnit,
                                  t("pieceShort")
                                )}{" "}
                                {pickLocalizedText(
                                  locale,
                                  it.itemNameKa,
                                  it.itemNameRu,
                                  it.itemNameEn
                                )}
                              </span>
                              {vLabel && (
                                <span className="ml-2 rounded-[4px] border border-champagne/30 bg-champagne/10 px-1.5 py-0.5 text-[11px] text-champagne-light">
                                  {vLabel}
                                </span>
                              )}
                              {it.selectedModifiers &&
                                it.selectedModifiers.length > 0 && (
                                  <p className="mt-0.5 text-xs text-ivory-dim">
                                    +{" "}
                                    {it.selectedModifiers
                                      .map((m) => pickVariantLabel(locale, m))
                                      .join(", ")}
                                  </p>
                                )}
                            </div>
                            <span className="shrink-0 text-champagne-light">
                              {(Number(it.unitPriceGel) * it.quantity).toFixed(
                                2
                              )}{" "}
                              {tMenu("currency")}
                            </span>
                          </li>
                        );
                      })}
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

            {/* Post-Meal Rating / Google Review Funnel */}
            <div className="border-t border-champagne/15 pt-5">
              {feedbackSubmitted ? (
                <div className="rounded-[6px] border border-emerald-400/30 bg-emerald-500/10 p-4 text-center">
                  <p className="text-sm text-emerald-200">
                    {t("feedbackThanks")}
                  </p>
                  {rating >= 4 && googleReviewUrl && (
                    <a
                      href={googleReviewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-lux mt-4 inline-flex"
                    >
                      {t("feedbackGoogleCta")}
                    </a>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSendFeedback} className="space-y-3">
                  <p className="text-center font-serif text-xl text-ivory">
                    {t("feedbackTitle")}
                  </p>
                  <div className="flex justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className={`cursor-pointer text-3xl transition-transform hover:scale-110 ${
                          star <= rating ? "text-champagne" : "text-ivory/25"
                        }`}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  {rating > 0 && (
                    <>
                      <textarea
                        rows={2}
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        placeholder={t("feedbackPlaceholder")}
                        className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3.5 py-2 text-sm text-ivory outline-none focus:border-champagne"
                      />
                      {feedbackError && (
                        <p className="rounded-[6px] border border-red-400/35 bg-red-500/10 px-4 py-2 text-center text-sm text-red-200">
                          {feedbackError}
                        </p>
                      )}
                      <div className="flex justify-center">
                        <button
                          type="submit"
                          disabled={sendingFeedback}
                          className="btn-lux-solid cursor-pointer"
                        >
                          {t("feedbackSubmit")}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </div>
          </section>
        )}

        {/* Intro */}
        <div className="text-center">
          <p className="script-eyebrow text-xl sm:text-3xl">
            {t("tableLabel", { code: table.code })}
          </p>
          <h1 className="mt-1 break-words font-serif text-2xl font-light text-ivory sm:text-4xl">
            {tMenu("pageTitle")}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm font-light text-ivory/75">
            {t("subtitle")}
          </p>
        </div>

        {/* Filters */}
        <div className="mt-6 space-y-3 sm:mt-7">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne sm:py-3"
          />

          <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 cursor-pointer rounded-[6px] border px-3 py-1.5 text-[11px] uppercase tracking-[0.08em] transition-colors sm:px-3.5 sm:py-2 sm:text-xs sm:tracking-[0.14em] ${
                  category === cat
                    ? "border-champagne bg-champagne text-noir"
                    : "border-champagne/20 text-ivory/70 hover:border-champagne/55"
                }`}
              >
                {tCat(cat)}
              </button>
            ))}
          </div>

          {presentDietaryTags.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setDietFilter("all")}
                className={`cursor-pointer rounded-[4px] border px-2.5 py-1 text-[11px] uppercase tracking-wider ${
                  dietFilter === "all"
                    ? "border-champagne/60 bg-champagne/15 text-champagne-light"
                    : "border-ivory/15 text-ivory/55"
                }`}
              >
                {tDiet("all")}
              </button>
              {presentDietaryTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setDietFilter(tag)}
                  className={`cursor-pointer rounded-[4px] border px-2.5 py-1 text-[11px] uppercase tracking-wider ${
                    dietFilter === tag
                      ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                      : "border-ivory/15 text-ivory/60 hover:border-champagne/40"
                  }`}
                >
                  {tDiet(tag)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Menu Cards */}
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

            const activeVariant = getActiveVariant(item);
            const activeMods = getActiveModKeys(item);
            const activeKey = cartLineKey(
              item.id,
              activeVariant?.key ?? null,
              activeMods
            );
            const qty = cart[activeKey]?.quantity ?? 0;
            const modsDelta = activeMods.reduce((acc, k) => {
              const m = item.modifiers.find((x) => x.key === k);
              return acc + (m ? Number(m.priceDeltaGel) : 0);
            }, 0);
            const activePriceNum =
              (activeVariant
                ? Number(activeVariant.priceGel)
                : Number(item.priceGel)) + modsDelta;
            const availableNow = isDishCurrentlyAvailable(item);

            const totalUnitsForDish = cartLines
              .filter((l) => l.item.id === item.id)
              .reduce((acc, l) => acc + l.qty, 0);
            const draftVal = qtyDrafts[activeKey];
            const inputDisplay = draftVal !== undefined ? draftVal : String(qty);

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between overflow-hidden rounded-[6px] border transition-colors ${
                  !availableNow
                    ? "border-ivory/10 bg-noir-2/40 opacity-65"
                    : totalUnitsForDish > 0
                      ? "border-champagne/55 bg-noir-2"
                      : "border-champagne/18 bg-noir-2/70"
                }`}
              >
                {item.imageUrl && (
                  <div className="relative h-44 w-full border-b border-champagne/15">
                    <Image
                      src={item.imageUrl}
                      alt={name}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                      quality={85}
                      unoptimized={!isNextImageOptimizable(item.imageUrl)}
                      className="object-cover"
                    />
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-serif text-xl font-normal text-champagne-light">
                        {name}
                      </h3>
                      <span className="shrink-0 text-right font-sans text-base text-ivory">
                        {activeVariant || modsDelta > 0
                          ? `${formatPrice(activePriceNum)} ${tMenu("currency")}${item.pricingUnit === "piece" ? ` / ${t("pieceShort")}` : ""}`
                          : formatMenuItemPriceRange(
                              item,
                              tMenu("currency"),
                              t("pieceShort")
                            )}
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-light leading-relaxed text-ivory/80">
                      {description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.pricingUnit === "piece" && (
                        <span className="rounded-[4px] border border-champagne/30 bg-champagne/10 px-2 py-0.5 text-[11px] uppercase tracking-wider text-champagne-light">
                          {t("minPieces", { count: item.minQuantity })}
                        </span>
                      )}
                      {item.dietaryTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-[4px] border border-ivory/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-ivory/65"
                        >
                          {tDiet(tag)}
                        </span>
                      ))}
                      {!availableNow && item.availableFrom && item.availableUntil && (
                        <span className="rounded-[4px] border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-200">
                          {t("outsideSchedule", {
                            from: item.availableFrom,
                            until: item.availableUntil,
                          })}
                        </span>
                      )}
                    </div>

                    {/* Size / Variant Selector */}
                    {item.variants.length > 0 && (
                      <div className="mt-3.5">
                        <p className="mb-1.5 text-[10px] uppercase tracking-[0.18em] text-ivory-dim">
                          {t("sizeLabel")}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {item.variants.map((v) => {
                            const isSelected = activeVariant?.key === v.key;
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
                                className={`cursor-pointer rounded-[6px] border px-2.5 py-1.5 text-xs transition-colors ${
                                  isSelected
                                    ? "border-champagne bg-champagne/20 text-champagne-light"
                                    : "border-champagne/20 text-ivory/75 hover:border-champagne/50"
                                }`}
                              >
                                {pickVariantLabel(locale, v)}{" "}
                                <span className="text-ivory/60">
                                  {formatPrice(v.priceGel)} {tMenu("currency")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Modifiers / Add-ons */}
                    {item.modifiers.length > 0 && (
                      <div className="mt-3.5">
                        <p className="mb-1.5 text-[10px] uppercase tracking-[0.18em] text-ivory-dim">
                          {t("modifiersLabel")}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {item.modifiers.map((m) => {
                            const checked = activeMods.includes(m.key);
                            return (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => toggleModifier(item.id, m.key)}
                                className={`cursor-pointer rounded-[6px] border px-2.5 py-1 text-xs transition-colors ${
                                  checked
                                    ? "border-emerald-400/55 bg-emerald-500/15 text-emerald-200"
                                    : "border-ivory/20 text-ivory/70 hover:border-champagne/40"
                                }`}
                              >
                                {checked ? "✓ " : "+ "}
                                {pickVariantLabel(locale, m)}
                                {Number(m.priceDeltaGel) > 0
                                  ? ` (+${formatPrice(m.priceDeltaGel)} ${tMenu("currency")})`
                                  : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Quick Counts */}
                    {item.quickCounts.length > 0 && availableNow && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {item.quickCounts.map((count) => {
                          const activeCount = qty === count;
                          return (
                            <button
                              key={count}
                              type="button"
                              onClick={() =>
                                setLineQty(
                                  item,
                                  activeVariant?.key ?? null,
                                  activeMods,
                                  count
                                )
                              }
                              className={`cursor-pointer rounded-[6px] border px-2.5 py-1 text-xs transition-colors ${
                                activeCount
                                  ? "border-champagne bg-champagne font-medium text-noir"
                                  : "border-champagne/25 text-champagne-light/90 hover:border-champagne"
                              }`}
                            >
                              {item.pricingUnit === "piece"
                                ? t("piecesCount", { count })
                                : `${count}×`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3">
                    {qty > 0 ? (
                      <span className="text-xs text-champagne-light">
                        {(activePriceNum * qty).toFixed(2)} {tMenu("currency")}
                      </span>
                    ) : totalUnitsForDish > 0 ? (
                      <span className="text-xs text-emerald-200">
                        {t("inCartCount", {
                          count: formatQuantityLabel(
                            totalUnitsForDish,
                            item.pricingUnit,
                            t("pieceShort")
                          ),
                        })}
                      </span>
                    ) : (
                      <span />
                    )}

                    {!availableNow ? null : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          adjustLineQty(
                            item,
                            activeVariant?.key ?? null,
                            activeMods,
                            1
                          )
                        }
                        className="cursor-pointer rounded-[6px] border border-champagne/40 px-4 py-2 text-xs uppercase tracking-[0.16em] text-champagne-light transition-colors hover:bg-champagne hover:text-noir"
                      >
                        {item.pricingUnit === "piece" && item.minQuantity > 1
                          ? `+ ${t("addPieces", { count: item.minQuantity })}`
                          : `+ ${t("add")}`}
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            adjustLineQty(
                              item,
                              activeVariant?.key ?? null,
                              activeMods,
                              -1
                            )
                          }
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/35 text-base text-ivory hover:border-champagne"
                        >
                          −
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={inputDisplay}
                          onChange={(e) =>
                            handleQtyDraftChange(activeKey, e.target.value)
                          }
                          onBlur={() =>
                            commitQtyDraft(
                              item,
                              activeVariant?.key ?? null,
                              activeMods
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          className="h-9 w-14 rounded-[6px] border border-champagne/35 bg-noir text-center text-sm font-medium text-champagne-light outline-none focus:border-champagne"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            adjustLineQty(
                              item,
                              activeVariant?.key ?? null,
                              activeMods,
                              1
                            )
                          }
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne bg-champagne text-base text-noir hover:bg-champagne-light"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* Sticky Bottom Cart Bar */}
      {cartTotals.count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-champagne/25 bg-noir/95 px-4 py-3.5 backdrop-blur-md">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-ivory-dim">
                {t("itemsCount", { count: cartTotals.count })}
              </p>
              <p className="font-serif text-2xl font-light text-champagne-light">
                {cartTotals.totalGel} {tMenu("currency")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setReviewOpen(true);
              }}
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
            if (e.target === e.currentTarget) {
              setError(null);
              setReviewOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative max-h-[90svh] w-full max-w-xl overflow-y-auto rounded-t-[6px] border border-champagne/30 bg-noir-2 p-6 shadow-2xl sm:rounded-[6px] sm:p-8"
          >
            <button
              type="button"
              onClick={() => {
                setError(null);
                setReviewOpen(false);
              }}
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
                {cartLines.map(
                  ({
                    key,
                    item,
                    variant,
                    variantKey,
                    mods,
                    modifierKeys,
                    qty,
                    lineTotal,
                  }) => {
                    const name = pickLocalizedText(
                      locale,
                      item.nameKa,
                      item.nameRu,
                      item.nameEn
                    );
                    const draftVal = qtyDrafts[key];
                    const inputDisplay =
                      draftVal !== undefined ? draftVal : String(qty);

                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-serif text-lg text-ivory">
                            {name}
                            {variant && (
                              <span className="ml-2 font-sans text-xs text-champagne-light">
                                ({pickVariantLabel(locale, variant)})
                              </span>
                            )}
                          </p>
                          {mods.length > 0 && (
                            <p className="text-xs text-emerald-200/80">
                              + {mods.map((m) => pickVariantLabel(locale, m)).join(", ")}
                            </p>
                          )}
                          <p className="text-xs text-champagne-light">
                            {formatQuantityLabel(
                              qty,
                              item.pricingUnit,
                              t("pieceShort")
                            )}{" "}
                            · {lineTotal.toFixed(2)} {tMenu("currency")}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              adjustLineQty(item, variantKey, modifierKeys, -1)
                            }
                            className="h-8 w-8 cursor-pointer rounded-[6px] border border-champagne/30 text-sm text-ivory"
                          >
                            −
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={inputDisplay}
                            onChange={(e) =>
                              handleQtyDraftChange(key, e.target.value)
                            }
                            onBlur={() =>
                              commitQtyDraft(item, variantKey, modifierKeys)
                            }
                            className="h-8 w-12 rounded-[6px] border border-champagne/30 bg-noir-2 text-center text-sm text-champagne-light outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              adjustLineQty(item, variantKey, modifierKeys, 1)
                            }
                            className="h-8 w-8 cursor-pointer rounded-[6px] border border-champagne/30 text-sm text-ivory"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-ivory-dim">
                  <span>{t("subtotal")}</span>
                  <span>
                    {cartTotals.subtotalGel} {tMenu("currency")}
                  </span>
                </div>
                {serviceChargePercent > 0 && (
                  <div className="flex justify-between text-ivory-dim">
                    <span>
                      {t("serviceCharge", { percent: serviceChargePercent })}
                    </span>
                    <span>
                      {cartTotals.serviceChargeGel} {tMenu("currency")}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-champagne/15 pt-2 text-base">
                  <span className="text-ivory">{t("total")}</span>
                  <span className="font-serif text-2xl text-champagne-light">
                    {cartTotals.totalGel} {tMenu("currency")}
                  </span>
                </div>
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
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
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
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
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
                    setQtyDrafts({});
                    setError(null);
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
