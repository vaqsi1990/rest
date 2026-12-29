"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  DIETARY_TAGS,
  formatMenuItemPriceRange,
  formatPrice,
  formatQuantityLabel,
  getMinVariantPrice,
  isNextImageOptimizable,
  normalizeCategory,
  parseRestaurantLocalDateMs,
  RESTAURANT_TIMEZONE,
  type DietaryTag,
  type MenuStation,
  type PricingUnit,
} from "@/lib/menu-helpers";
import {
  getOrderDelayInfo,
  normalizeOrderStatus,
  ORDER_STATUSES,
} from "@/lib/order-workflow";
import type {
  GuestReviewRecord,
  MenuItemRecord,
  ReservationRecord,
  RestaurantSettingsRecord,
  ServiceRequestRecord,
  TableOrderRecord,
  TableRecord,
} from "@/lib/store";
import { StaffLangToggle } from "@/components/StaffLangToggle";
import {
  staffCategoryLabel,
  staffDishName,
  staffModifierName,
  staffOrderStatusLabel,
  staffPieceUnit,
  staffReservationStatusLabel,
  staffVariantName,
  tx,
  useStaffLocale,
} from "@/lib/staff-i18n";
import { useUploadThing } from "@/lib/uploadthing";
import { AdminAnalytics } from "./AdminAnalytics";
import { PasswordManager } from "./PasswordManager";
import { ReviewsManager } from "./ReviewsManager";
import { ServiceRequestsBar } from "./ServiceRequestsBar";
import { TablesManager } from "./TablesManager";
import { WaitersManager } from "./WaitersManager";

type TabKey =
  | "overview"
  | "orders"
  | "tables"
  | "reservations"
  | "menu"
  | "reviews"
  | "settings";

type InitialData = {
  menuItems: MenuItemRecord[];
  reservations: ReservationRecord[];
  tables: TableRecord[];
  orders: TableOrderRecord[];
  serviceRequests: ServiceRequestRecord[];
  reviews: GuestReviewRecord[];
  settings: RestaurantSettingsRecord;
};

type ToastState = { type: "success" | "error"; message: string } | null;

const CATEGORIES = [
  "starters",
  "mains",
  "desserts",
  "non_alcohol_drinks",
  "alcohol_drinks",
] as const;
const STATUSES = [
  "pending",
  "confirmed",
  "seated",
  "completed",
  "cancelled",
] as const;

const STATUS_STYLES: Record<string, string> = {
  pending: "border-champagne/50 bg-champagne/15 text-champagne-light",
  confirmed: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  seated: "border-sky-400/40 bg-sky-500/15 text-sky-200",
  completed: "border-ivory/25 bg-white/5 text-ivory/75",
  cancelled: "border-red-400/35 bg-red-500/15 text-red-200",
};

const ORDER_STATUS_STYLES: Record<string, string> = {
  NEW: "border-champagne/60 bg-champagne/20 text-champagne-light",
  ACCEPTED: "border-amber-300/50 bg-amber-500/15 text-amber-200",
  PREPARING: "border-sky-400/45 bg-sky-500/15 text-sky-200",
  READY: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
  SERVED: "border-emerald-300/30 bg-emerald-900/20 text-emerald-100",
  CANCELLED: "border-red-400/35 bg-red-500/15 text-red-200",
};

type VariantDraft = {
  key: string;
  labelEn: string;
  labelKa: string;
  labelRu: string;
  priceGel: string;
};

type ModifierDraft = {
  key: string;
  labelEn: string;
  labelKa: string;
  labelRu: string;
  priceDeltaGel: string;
};

type DishDraft = {
  id?: number;
  slug: string;
  category: string;
  priceGel: string;
  pricingUnit: PricingUnit;
  minQuantity: string;
  maxQuantity: string;
  quickCountsText: string;
  variants: VariantDraft[];
  imageUrl: string;
  station: MenuStation;
  dietaryTags: DietaryTag[];
  modifiers: ModifierDraft[];
  availableFrom: string;
  availableUntil: string;
  sortOrder: string;
  isFeatured: boolean;
  isAvailable: boolean;
  allowPreorder: boolean;
  nameEn: string;
  nameKa: string;
  nameRu: string;
  descriptionEn: string;
  descriptionKa: string;
  descriptionRu: string;
};

function emptyDishDraft(nextSortOrder: number): DishDraft {
  return {
    slug: "",
    category: "mains",
    priceGel: "",
    pricingUnit: "portion",
    minQuantity: "1",
    maxQuantity: "50",
    quickCountsText: "",
    variants: [],
    imageUrl: "",
    station: "kitchen",
    dietaryTags: [],
    modifiers: [],
    availableFrom: "",
    availableUntil: "",
    sortOrder: String(nextSortOrder),
    isFeatured: false,
    isAvailable: true,
    allowPreorder: true,
    nameEn: "",
    nameKa: "",
    nameRu: "",
    descriptionEn: "",
    descriptionKa: "",
    descriptionRu: "",
  };
}

function dishToDraft(item: MenuItemRecord): DishDraft {
  return {
    id: item.id,
    slug: item.slug,
    category: normalizeCategory(item.category),
    priceGel: item.priceGel,
    pricingUnit: item.pricingUnit ?? "portion",
    minQuantity: String(item.minQuantity ?? 1),
    maxQuantity: String(item.maxQuantity ?? 50),
    quickCountsText: (item.quickCounts ?? []).join(", "),
    variants: (item.variants ?? []).map((v) => ({
      key: v.key,
      labelEn: v.labelEn,
      labelKa: v.labelKa,
      labelRu: v.labelRu,
      priceGel: v.priceGel,
    })),
    imageUrl: item.imageUrl ?? "",
    station: item.station ?? "kitchen",
    dietaryTags: item.dietaryTags ?? [],
    modifiers: (item.modifiers ?? []).map((m) => ({
      key: m.key,
      labelEn: m.labelEn,
      labelKa: m.labelKa,
      labelRu: m.labelRu,
      priceDeltaGel: m.priceDeltaGel,
    })),
    availableFrom: item.availableFrom ?? "",
    availableUntil: item.availableUntil ?? "",
    sortOrder: String(item.sortOrder),
    isFeatured: item.isFeatured,
    isAvailable: item.isAvailable,
    allowPreorder: item.allowPreorder,
    nameEn: item.nameEn,
    nameKa: item.nameKa,
    nameRu: item.nameRu,
    descriptionEn: item.descriptionEn,
    descriptionKa: item.descriptionKa,
    descriptionRu: item.descriptionRu,
  };
}

function formatDateTime(value: string): string {
  const ms = parseRestaurantLocalDateMs(value);
  if (Number.isNaN(ms)) return value;
  return new Date(ms).toLocaleString("en-GB", {
    timeZone: RESTAURANT_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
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

export function AdminDashboard({
  initialData,
  initialNowMs,
}: {
  initialData: InitialData;
  initialNowMs: number;
}) {
  const router = useRouter();
  const [locale] = useStaffLocale();
  const unit = staffPieceUnit(locale);
  const [tab, setTab] = useState<TabKey>("overview");
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>(
    initialData.menuItems
  );
  const [reservations, setReservations] = useState<ReservationRecord[]>(
    initialData.reservations
  );
  const [tables, setTables] = useState<TableRecord[]>(initialData.tables);
  const [orders, setOrders] = useState<TableOrderRecord[]>(initialData.orders);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequestRecord[]>(
    initialData.serviceRequests
  );
  const [reviews, setReviews] = useState<GuestReviewRecord[]>(
    initialData.reviews
  );
  const [settings, setSettings] = useState<RestaurantSettingsRecord>(
    initialData.settings
  );
  const { startUpload } = useUploadThing("dishImage");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [nowMs, setNowMs] = useState(initialNowMs);
  const ordersEtagRef = useRef<string | null>(null);
  const callsEtagRef = useRef<string | null>(null);

  // Filters
  const [orderView, setOrderView] = useState<"orders" | "activity">("orders");
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("all");
  const [orderTableFilter, setOrderTableFilter] = useState<string>("all");
  const [delayedOnly, setDelayedOnly] = useState(false);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<number>>(
    () => new Set()
  );
  const [orderQuery, setOrderQuery] = useState("");
  const [resFilter, setResFilter] = useState<string>("all");
  const [resQuery, setResQuery] = useState("");
  const [menuFilter, setMenuFilter] = useState<string>("all");
  const [menuQuery, setMenuQuery] = useState("");

  // Modals
  const [dishDraft, setDishDraft] = useState<DishDraft | null>(null);
  const [savingDish, setSavingDish] = useState(false);
  const [newBookingOpen, setNewBookingOpen] = useState(false);
  const [savingBooking, setSavingBooking] = useState(false);
  const [bookingDraft, setBookingDraft] = useState({
    guestName: "",
    email: "",
    phone: "",
    guests: "2",
    reservationDate: "",
    status: "confirmed",
    tableNumber: "",
    notes: "",
    internalNotes: "",
  });

  // Inline reservation edits
  const [resEdits, setResEdits] = useState<
    Record<number, { tableNumber: string; internalNotes: string }>
  >({});

  // Settings
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNumDrafts, setSettingsNumDrafts] = useState({
    serviceChargePercent: String(initialData.settings.serviceChargePercent),
    openingHour: String(initialData.settings.openingHour),
    closingHour: String(initialData.settings.closingHour),
    totalSeats: String(initialData.settings.totalSeats),
    maxPartySize: String(initialData.settings.maxPartySize),
  });

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  }

  async function refreshAll(silent = false) {
    if (!silent) setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as InitialData;
      ordersEtagRef.current = null;
      callsEtagRef.current = null;
      setMenuItems(data.menuItems);
      setReservations(data.reservations);
      setTables(data.tables);
      setOrders(data.orders);
      setServiceRequests(data.serviceRequests ?? []);
      setReviews(data.reviews ?? []);
      setSettings(data.settings);
      setSettingsNumDrafts({
        serviceChargePercent: String(data.settings.serviceChargePercent),
        openingHour: String(data.settings.openingHour),
        closingHour: String(data.settings.closingHour),
        totalSeats: String(data.settings.totalSeats),
        maxPartySize: String(data.settings.maxPartySize),
      });
      setResEdits({});
      if (!silent) showToast("success", "Data refreshed.");
    } catch {
      if (!silent) showToast("error", "Could not refresh data.");
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }

  // Update relative timers every 30s
  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, []);

  // Visibility-aware polling (Vercel serverless friendly — no long-lived SSE lambdas)
  useEffect(() => {
    let cancelled = false;
    const syncLive = () => {
      if (document.visibilityState !== "visible") return;
      Promise.all([
        fetch("/api/admin/orders", {
          cache: "no-store",
          headers: ordersEtagRef.current
            ? { "If-None-Match": ordersEtagRef.current }
            : undefined,
        }).then(async (r) => {
          if (r.status === 401) {
            router.refresh();
            throw new Error("unauthorized");
          }
          if (r.status === 304) return;
          if (!r.ok) throw new Error("orders_sync_failed");
          const etag = r.headers.get("etag");
          if (etag) ordersEtagRef.current = etag;
          const d = (await r.json()) as { orders?: TableOrderRecord[] };
          if (!cancelled && d.orders) setOrders(d.orders);
        }),
        fetch("/api/admin/service-requests", {
          cache: "no-store",
          headers: callsEtagRef.current
            ? { "If-None-Match": callsEtagRef.current }
            : undefined,
        }).then(async (r) => {
          if (r.status === 401) {
            router.refresh();
            throw new Error("unauthorized");
          }
          if (r.status === 304) return;
          if (!r.ok) throw new Error("calls_sync_failed");
          const etag = r.headers.get("etag");
          if (etag) callsEtagRef.current = etag;
          const d = (await r.json()) as {
            serviceRequests?: ServiceRequestRecord[];
          };
          if (!cancelled && d.serviceRequests) setServiceRequests(d.serviceRequests);
        }),
      ])
        .then(() => {
          if (!cancelled) setSseConnected(true);
        })
        .catch(() => {
          if (!cancelled) setSseConnected(false);
        });
    };

    const init = window.setTimeout(syncLive, 0);
    const interval = window.setInterval(syncLive, 5000);
    document.addEventListener("visibilitychange", syncLive);
    window.addEventListener("focus", syncLive);
    return () => {
      cancelled = true;
      window.clearTimeout(init);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", syncLive);
      window.removeEventListener("focus", syncLive);
    };
  }, [router]);

  async function resolveRequest(id: number) {
    try {
      const res = await fetch(`/api/admin/service-requests/${id}`, {
        method: "PATCH",
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        showToast("error", "Could not resolve table alert.");
        return;
      }
      callsEtagRef.current = null;
      setServiceRequests((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status: "RESOLVED" as const } : r
        )
      );
      showToast("success", "Table alert resolved.");
    } catch {
      showToast("error", "Network error. Could not resolve table alert.");
    }
  }

  async function markOrderAsPaid(
    order: TableOrderRecord,
    method: "cash" | "card"
  ) {
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus: "PAID", paymentMethod: method }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (res.status === 409) {
        ordersEtagRef.current = null;
        showToast("error", `Order ${order.orderNumber} is already paid.`);
        await refreshAll(true);
        return;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        showToast(
          "error",
          errBody?.message ?? "Could not mark order as paid."
        );
        return;
      }
      const d = (await res.json()) as { order: TableOrderRecord };
      ordersEtagRef.current = null;
      setOrders((prev) => prev.map((o) => (o.id === order.id ? d.order : o)));
      showToast(
        "success",
        `Order ${order.orderNumber} marked PAID (${method.toUpperCase()}).`
      );
    } catch {
      showToast("error", "Network error. Could not mark order as paid.");
    }
  }

  function printGuestBill(order: TableOrderRecord) {
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows = order.items
      .map((it) => {
        const vRaw = staffVariantName(locale, it);
        const mods = it.selectedModifiers?.length
          ? `<br><small>+ ${it.selectedModifiers.map((m) => esc(staffModifierName(locale, m))).join(", ")}</small>`
          : "";
        return `<tr><td>${esc(formatQuantityLabel(it.quantity, it.pricingUnit, unit))} ${esc(staffDishName(locale, it))}${vRaw ? ` (${esc(vRaw)})` : ""}${mods}</td><td style="text-align:right">${(Number(it.unitPriceGel) * it.quantity).toFixed(2)} ₾</td></tr>`;
      })
      .join("");
    const heading =
      order.orderType === "TAKEAWAY"
        ? tx(locale, "TAKEAWAY", "თან წასაღები")
        : `${tx(locale, "Table", "მაგიდა")} ${order.tableCode}`;
    const win = window.open("", "_blank", "width=380,height=650");
    if (!win) return;
    win.document.write(
      `<!doctype html><html><head><title>${esc(tx(locale, "Bill", "ანგარიში"))} ${esc(order.orderNumber)}</title><style>body{font-family:monospace;width:72mm;margin:0 auto;padding:12px;color:#000}h1{font-size:18px;text-align:center;margin:0}table{width:100%;border-collapse:collapse;margin:10px 0;font-size:13px}td{padding:4px 0;vertical-align:top}.tot{border-top:1px dashed #000;padding-top:6px;font-size:14px}</style></head><body><h1>${esc(settings.restaurantName)}</h1><p style="text-align:center;font-size:12px">${esc(heading)} · ${esc(order.orderNumber)}</p><table>${rows}</table><div class="tot"><div>${esc(tx(locale, "Subtotal", "შუალედური ჯამი"))}: ${order.subtotalGel} ₾</div>${order.serviceChargePercent > 0 ? `<div>${esc(tx(locale, "Service", "მომსახურება"))} (${order.serviceChargePercent}%): ${order.serviceChargeGel} ₾</div>` : ""}<div><b>${esc(tx(locale, "TOTAL", "ჯამი"))}: ${order.totalGel} ₾</b></div></div><script>window.onload=function(){window.print();}</script></body></html>`
    );
    win.document.close();
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  /* ------------------------------ Derived stats ----------------------------- */

  const stats = useMemo(() => {
    const activeOrders = orders.filter((o) => {
      const s = normalizeOrderStatus(o.status);
      return (
        s === "NEW" || s === "ACCEPTED" || s === "PREPARING" || s === "READY"
      );
    }).length;
    const newOrders = orders.filter(
      (o) => normalizeOrderStatus(o.status) === "NEW"
    ).length;
    const delayedOrders = orders.filter(
      (o) => getOrderDelayInfo(o, nowMs).isDelayed
    ).length;
    const orderRevenue = orders
      .filter((o) => normalizeOrderStatus(o.status) !== "CANCELLED")
      .reduce((sum, o) => sum + Number(o.totalGel), 0)
      .toFixed(2);
    const pendingRes = reservations.filter((r) => r.status === "pending").length;
    const availableMenu = menuItems.filter((m) => m.isAvailable).length;
    const activeTables = tables.filter((t) => t.isActive).length;
    return {
      totalOrders: orders.length,
      activeOrders,
      newOrders,
      delayedOrders,
      orderRevenue,
      totalRes: reservations.length,
      pendingRes,
      totalMenu: menuItems.length,
      availableMenu,
      totalTables: tables.length,
      activeTables,
    };
  }, [orders, reservations, menuItems, tables, nowMs]);

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const status = normalizeOrderStatus(o.status);
      const stOk = orderStatusFilter === "all" || status === orderStatusFilter;
      const tblOk =
        orderTableFilter === "all" || o.tableCode === orderTableFilter;
      const delayOk = !delayedOnly || getOrderDelayInfo(o, nowMs).isDelayed;
      const qOk =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.tableCode.toLowerCase().includes(q) ||
        o.tableName.toLowerCase().includes(q) ||
        (o.guestName ?? "").toLowerCase().includes(q) ||
        o.items.some((it) => it.itemNameEn.toLowerCase().includes(q));
      return stOk && tblOk && delayOk && qOk;
    });
  }, [orders, orderStatusFilter, orderTableFilter, delayedOnly, orderQuery, nowMs]);

  const activityFeed = useMemo(() => {
    const entries = orders.flatMap((order) =>
      (order.history ?? []).map((h) => ({
        ...h,
        orderNumber: order.orderNumber,
        tableCode: order.tableCode,
      }))
    );
    return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orders]);

  const filteredReservations = useMemo(() => {
    const q = resQuery.trim().toLowerCase();
    return reservations.filter((r) => {
      const statusOk = resFilter === "all" || r.status === resFilter;
      const queryOk =
        !q ||
        r.guestName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.tableNumber ?? "").toLowerCase().includes(q);
      return statusOk && queryOk;
    });
  }, [reservations, resFilter, resQuery]);

  const filteredMenu = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return menuItems.filter((m) => {
      const catOk =
        menuFilter === "all" || normalizeCategory(m.category) === menuFilter;
      const queryOk =
        !q ||
        m.nameEn.toLowerCase().includes(q) ||
        m.nameKa.toLowerCase().includes(q) ||
        m.nameRu.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [menuItems, menuFilter, menuQuery]);

  /* ------------------------------- Order CRUD ------------------------------- */

  async function patchOrderStatus(order: TableOrderRecord, status: string) {
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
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
        showToast("error", data?.message ?? "Order already updated.");
        await refreshAll(true);
        return;
      }
      if (!res.ok || !data?.order) {
        showToast("error", data?.message ?? "Could not update order status.");
        return;
      }
      ordersEtagRef.current = null;
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? data.order! : o))
      );
      showToast("success", `Order ${order.orderNumber} → ${status}.`);
    } catch {
      showToast("error", "Could not update order status.");
    }
  }

  async function handleDeleteOrder(order: TableOrderRecord) {
    if (normalizeOrderStatus(order.status) === "SERVED") {
      showToast("error", "Completed (SERVED) orders cannot be deleted.");
      return;
    }
    if (!window.confirm(`Delete order ${order.orderNumber} from Table ${order.tableCode}?`))
      return;
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        const d = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        showToast("error", d?.message ?? "Could not delete order.");
        return;
      }
      ordersEtagRef.current = null;
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      showToast("success", `Order ${order.orderNumber} deleted.`);
    } catch {
      showToast("error", "Could not delete order.");
    }
  }

  function toggleHistory(id: number) {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /* ---------------------------- Reservation CRUD ---------------------------- */

  async function patchReservation(
    id: number,
    patch: Record<string, unknown>,
    successMsg: string
  ) {
    try {
      const res = await fetch(`/api/admin/reservations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { reservation: ReservationRecord };
      setReservations((prev) =>
        prev.map((r) => (r.id === id ? data.reservation : r))
      );
      if ("tableNumber" in patch || "internalNotes" in patch) {
        setResEdits((prev) => {
          if (!(id in prev)) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
      showToast("success", successMsg);
    } catch {
      showToast("error", "Could not update reservation.");
    }
  }

  async function handleDeleteReservation(id: number) {
    if (!window.confirm("Delete this reservation permanently?")) return;
    try {
      const res = await fetch(`/api/admin/reservations/${id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      setReservations((prev) => prev.filter((r) => r.id !== id));
      setResEdits((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      showToast("success", "Reservation deleted.");
    } catch {
      showToast("error", "Could not delete reservation.");
    }
  }

  async function handleCreateBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingBooking(true);
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...bookingDraft,
          guests: Number(bookingDraft.guests),
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        reservation?: ReservationRecord;
      } | null;
      if (!res.ok || !data?.reservation) {
        showToast("error", "Please fill out all required booking fields.");
        return;
      }
      setReservations((prev) => [data.reservation!, ...prev]);
      setNewBookingOpen(false);
      setBookingDraft({
        guestName: "",
        email: "",
        phone: "",
        guests: "2",
        reservationDate: "",
        status: "confirmed",
        tableNumber: "",
        notes: "",
        internalNotes: "",
      });
      showToast("success", "Booking created.");
    } catch {
      showToast("error", "Could not create booking.");
    } finally {
      setSavingBooking(false);
    }
  }

  /* -------------------------------- Menu CRUD ------------------------------- */

  async function toggleDishFlag(
    item: MenuItemRecord,
    field: "isAvailable" | "isFeatured" | "allowPreorder"
  ) {
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: !item[field] }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as { item: MenuItemRecord };
      setMenuItems((prev) =>
        prev.map((m) => (m.id === item.id ? data.item : m))
      );
      showToast(
        "success",
        field === "isAvailable"
          ? `${item.nameEn} marked ${data.item.isAvailable ? "available" : "hidden"}.`
          : field === "isFeatured"
            ? `${item.nameEn} ${data.item.isFeatured ? "featured" : "unfeatured"}.`
            : `${item.nameEn} ${data.item.allowPreorder ? "enabled" : "disabled"} for pre-order.`
      );
    } catch {
      showToast("error", "Could not update dish.");
    }
  }

  async function handleSaveDish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dishDraft) return;
    setSavingDish(true);

    const isEditing = Boolean(dishDraft.id);
    const url = isEditing
      ? `/api/admin/menu/${dishDraft.id}`
      : "/api/admin/menu";
    const method = isEditing ? "PATCH" : "POST";

    const minQuantity = Math.max(1, Math.floor(Number(dishDraft.minQuantity) || 1));
    const maxQuantity = Math.max(
      minQuantity,
      Math.floor(
        Number(dishDraft.maxQuantity) ||
          (dishDraft.pricingUnit === "piece" ? 100 : 50)
      )
    );
    const quickCounts = dishDraft.quickCountsText
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= minQuantity && n <= maxQuantity);
    const cleanedVariants = dishDraft.variants
      .filter(
        (v) =>
          v.labelEn.trim() ||
          v.labelKa.trim() ||
          v.labelRu.trim() ||
          v.priceGel.trim()
      )
      .map((v) => ({
        key: v.key,
        labelEn: v.labelEn.trim(),
        labelKa: v.labelKa.trim() || v.labelEn.trim(),
        labelRu: v.labelRu.trim() || v.labelEn.trim(),
        priceGel: v.priceGel.trim(),
      }));
    const computedPrice =
      cleanedVariants.length > 0
        ? Number(getMinVariantPrice(cleanedVariants, dishDraft.priceGel))
        : Number(dishDraft.priceGel);

    const cleanedModifiers = dishDraft.modifiers
      .filter(
        (m) =>
          m.labelEn.trim() ||
          m.labelKa.trim() ||
          m.labelRu.trim()
      )
      .map((m) => ({
        key: m.key,
        labelEn: m.labelEn.trim(),
        labelKa: m.labelKa.trim() || m.labelEn.trim(),
        labelRu: m.labelRu.trim() || m.labelEn.trim(),
        priceDeltaGel: m.priceDeltaGel.trim() || "0",
      }));

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(dishDraft.id !== null
            ? dishDraft.slug.trim()
              ? { slug: dishDraft.slug.trim() }
              : {}
            : { slug: dishDraft.slug }),
          category: dishDraft.category,
          priceGel: computedPrice,
          pricingUnit: dishDraft.pricingUnit,
          minQuantity,
          maxQuantity,
          quickCounts,
          variants: cleanedVariants,
          imageUrl: dishDraft.imageUrl.trim() || null,
          station: dishDraft.station,
          dietaryTags: dishDraft.dietaryTags,
          modifiers: cleanedModifiers,
          availableFrom: dishDraft.availableFrom.trim() || null,
          availableUntil: dishDraft.availableUntil.trim() || null,
          sortOrder: Number(dishDraft.sortOrder) || 0,
          isFeatured: dishDraft.isFeatured,
          isAvailable: dishDraft.isAvailable,
          allowPreorder: dishDraft.allowPreorder,
          nameEn: dishDraft.nameEn,
          nameKa: dishDraft.nameKa,
          nameRu: dishDraft.nameRu,
          descriptionEn: dishDraft.descriptionEn,
          descriptionKa: dishDraft.descriptionKa,
          descriptionRu: dishDraft.descriptionRu,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        item?: MenuItemRecord;
      } | null;
      if (res.status === 409) {
        showToast("error", "A dish with that slug already exists.");
        return;
      }
      if (!res.ok || !data?.item) {
        showToast("error", "Please fill out all required dish fields.");
        return;
      }
      setMenuItems((prev) => {
        const next = isEditing
          ? prev.map((m) => (m.id === data.item!.id ? data.item! : m))
          : [...prev, data.item!];
        return next.sort((a, b) =>
          a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.id - b.id
        );
      });
      setDishDraft(null);
      showToast("success", isEditing ? "Dish updated." : "Dish added to menu.");
    } catch {
      showToast("error", "Could not save dish.");
    } finally {
      setSavingDish(false);
    }
  }

  async function handleDeleteDish(item: MenuItemRecord) {
    if (!window.confirm(`Delete "${item.nameEn}" from the menu?`)) return;
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("Failed");
      setMenuItems((prev) => prev.filter((m) => m.id !== item.id));
      showToast("success", "Dish deleted.");
    } catch {
      showToast("error", "Could not delete dish.");
    }
  }

  /* -------------------------------- Settings -------------------------------- */

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serviceChargePercent = Number(settingsNumDrafts.serviceChargePercent);
    const openingHour = Number(settingsNumDrafts.openingHour);
    const closingHour = Number(settingsNumDrafts.closingHour);
    const totalSeats = Number(settingsNumDrafts.totalSeats);
    const maxPartySize = Number(settingsNumDrafts.maxPartySize);

    if (
      settingsNumDrafts.serviceChargePercent.trim() === "" ||
      !Number.isInteger(serviceChargePercent) ||
      serviceChargePercent < 0 ||
      serviceChargePercent > 30 ||
      settingsNumDrafts.openingHour.trim() === "" ||
      !Number.isInteger(openingHour) ||
      openingHour < 0 ||
      openingHour > 23 ||
      settingsNumDrafts.closingHour.trim() === "" ||
      !Number.isInteger(closingHour) ||
      closingHour < 1 ||
      closingHour > 24 ||
      settingsNumDrafts.totalSeats.trim() === "" ||
      !Number.isInteger(totalSeats) ||
      totalSeats < 1 ||
      totalSeats > 500 ||
      settingsNumDrafts.maxPartySize.trim() === "" ||
      !Number.isInteger(maxPartySize) ||
      maxPartySize < 1 ||
      maxPartySize > 100
    ) {
      showToast("error", "Please enter valid whole numbers for capacity, hours, and service charge.");
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantName: settings.restaurantName,
          phone: settings.phone,
          email: settings.email,
          addressEn: settings.addressEn,
          addressKa: settings.addressKa,
          addressRu: settings.addressRu,
          hoursEn: settings.hoursEn,
          hoursKa: settings.hoursKa,
          hoursRu: settings.hoursRu,
          maxPartySize,
          reservationsOpen: settings.reservationsOpen,
          publicBaseUrl: settings.publicBaseUrl,
          serviceChargePercent,
          openingHour,
          closingHour,
          totalSeats,
          takeawayEnabled: settings.takeawayEnabled,
          wifiName: settings.wifiName,
          wifiPassword: settings.wifiPassword,
          instagramUrl: settings.instagramUrl,
          googleMapsUrl: settings.googleMapsUrl,
          googleReviewUrl: settings.googleReviewUrl,
          telegramBotToken: settings.telegramBotToken,
          telegramChatId: settings.telegramChatId,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        settings?: RestaurantSettingsRecord;
        error?: string;
      } | null;
      if (!res.ok || !data?.settings) {
        if (data?.error === "invalid_hours_range") {
          showToast("error", "Opening hour must be earlier than closing hour.");
          return;
        }
        showToast("error", "Please check all settings fields.");
        return;
      }
      setSettings(data.settings);
      showToast("success", "Restaurant settings saved.");
    } catch {
      showToast("error", "Could not save settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function compressImageForUpload(file: File): Promise<File> {
    if (file.size <= 350 * 1024) return file;
    return new Promise((resolve) => {
      const img = new window.Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxDim = 1000;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            resolve(
              new File([blob], "dish.jpg", { type: "image/jpeg" })
            );
          },
          "image/jpeg",
          0.82
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      };
      img.src = objUrl;
    });
  }

  async function handleUploadPhoto(file: File) {
    if (!dishDraft) return;
    const targetId = dishDraft.id;
    setUploadingPhoto(true);
    try {
      const optimized = await compressImageForUpload(file);

      // Prefer UploadThing direct upload; fall back to /api/admin/upload if token unset locally
      try {
        const uploaded = await startUpload([optimized]);
        const utUrl = uploaded?.[0]?.ufsUrl || uploaded?.[0]?.url;
        if (utUrl) {
          setDishDraft((prev) =>
            prev && prev.id === targetId ? { ...prev, imageUrl: utUrl } : prev
          );
          showToast("success", "Dish photo uploaded to UploadThing.");
          return;
        }
      } catch {
        // fallback below
      }

      const fd = new FormData();
      fd.append("file", optimized);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const d = (await res.json().catch(() => null)) as { url?: string; message?: string } | null;
      if (!res.ok || !d?.url) {
        showToast("error", d?.message ?? "Photo upload failed.");
        return;
      }
      setDishDraft((prev) =>
        prev && prev.id === targetId ? { ...prev, imageUrl: d.url! } : prev
      );
      showToast("success", "Dish photo uploaded.");
    } catch {
      showToast("error", "Photo upload failed.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleTestTelegram() {
    setTestingTelegram(true);
    try {
      const res = await fetch("/api/admin/telegram-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: settings.telegramBotToken,
          chatId: settings.telegramChatId,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const d = (await res.json().catch(() => null)) as { message?: string } | null;
      if (!res.ok) {
        showToast("error", d?.message ?? "Telegram test failed.");
        return;
      }
      showToast("success", "Test Telegram alert sent!");
    } catch {
      showToast("error", "Could not test Telegram.");
    } finally {
      setTestingTelegram(false);
    }
  }

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    { key: "overview", label: tx(locale, "Overview", "მიმოხილვა") },
    {
      key: "orders",
      label: tx(locale, "Orders", "შეკვეთები"),
      count: stats.activeOrders > 0 ? stats.activeOrders : undefined,
    },
    {
      key: "tables",
      label: tx(locale, "Tables & QR", "მაგიდები და QR"),
      count: stats.totalTables,
    },
    {
      key: "reservations",
      label: tx(locale, "Reservations", "ჯავშნები"),
      count: stats.pendingRes > 0 ? stats.pendingRes : undefined,
    },
    {
      key: "menu",
      label: tx(locale, "Menu", "მენიუ"),
      count: stats.totalMenu,
    },
    {
      key: "reviews",
      label: tx(locale, "Reviews", "შეფასებები"),
      count: reviews.length > 0 ? reviews.length : undefined,
    },
    { key: "settings", label: tx(locale, "Settings", "პარამეტრები") },
  ];

  return (
    <div className="min-h-screen bg-noir text-ivory">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <span className="h-2.5 w-2.5 rotate-45 border border-champagne bg-champagne/30" />
            <div>
              <p className="font-serif text-xl font-light uppercase tracking-[0.22em] text-ivory">
                {settings.restaurantName}
              </p>
              <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">
                {tx(locale, "Admin Console", "ადმინ პანელი")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <StaffLangToggle />
            <span
              className={`rounded-[6px] border px-3 py-2 text-xs uppercase tracking-wider ${
                sseConnected
                  ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                  : "border-champagne/25 text-ivory/60"
              }`}
            >
              {sseConnected
                ? tx(locale, "● Live", "● ცოცხალი")
                : tx(locale, "Syncing", "სინქრ.")}
            </span>

            <button
              type="button"
              onClick={() => refreshAll(false)}
              disabled={isRefreshing}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-ivory/80 transition-colors hover:border-champagne hover:text-champagne-light disabled:opacity-50"
            >
              {isRefreshing
                ? tx(locale, "Refreshing…", "განახლება…")
                : tx(locale, "Refresh", "განახლება")}
            </button>

            <Link
              href={locale === "ka" ? "/ka" : "/en"}
              prefetch={false}
              target="_blank"
              className="rounded-[6px] border border-champagne/25 px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-ivory/80 transition-colors hover:border-champagne hover:text-champagne-light"
            >
              {tx(locale, "View Site ↗", "საიტის ნახვა ↗")}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3.5 py-2 text-xs uppercase tracking-[0.16em] text-red-200/90 transition-colors hover:border-red-400/70 hover:bg-red-500/10"
            >
              {tx(locale, "Sign Out", "გასვლა")}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-4 sm:px-6 lg:px-8">
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`relative flex cursor-pointer items-center gap-2 whitespace-nowrap pb-3.5 pt-1 text-[13px] uppercase tracking-[0.2em] transition-colors ${
                  active
                    ? "text-champagne-light"
                    : "text-ivory/55 hover:text-ivory"
                }`}
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="rounded-[4px] border border-champagne/30 bg-champagne/10 px-1.5 py-0.5 text-[11px] leading-none text-champagne-light">
                    {item.count}
                  </span>
                )}
                {active && (
                  <span className="double-rule absolute inset-x-0 bottom-0" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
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

        {(!settings.hasCustomAdminPassword ||
          !settings.hasCustomKitchenPassword) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            <p>
              {tx(
                locale,
                "Security notice: You are still using a default password for",
                "უსაფრთხოების შეტყობინება: ჯერ კიდევ იყენებთ ნაგულისხმევ პაროლს:"
              )}{" "}
              <strong>
                {!settings.hasCustomAdminPassword && !settings.hasCustomKitchenPassword
                  ? tx(locale, "Admin and Kitchen", "ადმინი და სამზარეულო")
                  : !settings.hasCustomAdminPassword
                    ? tx(locale, "Admin", "ადმინი")
                    : tx(locale, "Kitchen", "სამზარეულო")}
              </strong>
              . {tx(
                locale,
                "Change it before launching to customers.",
                "შეცვალეთ გაშვებამდე."
              )}
            </p>
            <button
              type="button"
              onClick={() => setTab("settings")}
              className="cursor-pointer rounded-[6px] border border-red-300/50 px-3 py-1.5 text-xs uppercase tracking-wider text-red-100 hover:bg-red-400/20"
            >
              {tx(locale, "Change Passwords", "პაროლების შეცვლა")}
            </button>
          </div>
        )}

        <ServiceRequestsBar
          requests={serviceRequests}
          onResolve={resolveRequest}
        />

        {/* -------------------------------- OVERVIEW -------------------------------- */}
        {tab === "overview" && (
          <div className="space-y-8">
            <AdminAnalytics orders={orders} nowMs={nowMs} />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  {tx(locale, "Active Table Orders", "აქტიური შეკვეთები")}
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.activeOrders}
                  <span className="text-xl text-ivory/40">
                    {" "}
                    / {stats.totalOrders}
                  </span>
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  {stats.newOrders} {tx(locale, "new", "ახალი")}
                  {stats.delayedOrders > 0 && (
                    <span className="text-red-300">
                      {" "}
                      · {stats.delayedOrders}{" "}
                      {tx(locale, "delayed", "დაგვიანებული")}
                    </span>
                  )}{" "}
                  · {stats.orderRevenue} ₾
                </p>
              </div>

              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  {tx(locale, "QR Tables", "QR მაგიდები")}
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.activeTables}
                  <span className="text-xl text-ivory/40">
                    {" "}
                    / {stats.totalTables}
                  </span>
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  {tx(locale, "Accepting scans", "იღებს შეკვეთებს")}
                </p>
              </div>

              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  {tx(locale, "Reservations", "ჯავშნები")}
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.totalRes}
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  {stats.pendingRes} {tx(locale, "pending", "მოლოდინში")} ·{" "}
                  {tx(locale, "max", "მაქს.")} {settings.maxPartySize}{" "}
                  {tx(locale, "guests", "სტუმარი")}
                </p>
              </div>

              <div className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <p className="text-xs uppercase tracking-[0.2em] text-ivory-dim">
                  {tx(locale, "Menu Dishes", "მენიუს კერძები")}
                </p>
                <p className="mt-3 font-serif text-4xl font-light text-champagne-light">
                  {stats.availableMenu}
                  <span className="text-xl text-ivory/40">
                    {" "}
                    / {stats.totalMenu}
                  </span>
                </p>
                <p className="mt-2 text-sm text-ivory/70">
                  {tx(locale, "Visible on site", "ჩანს საიტზე")}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-serif text-2xl font-light text-ivory">
                    {tx(locale, "Recent QR Orders", "ბოლო QR შეკვეთები")}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("orders")}
                    className="btn-lux cursor-pointer px-4! py-2!"
                  >
                    {tx(locale, "All Orders", "ყველა შეკვეთა")}
                  </button>
                </div>

                {orders.length === 0 ? (
                  <p className="mt-6 rounded-[6px] border border-dashed border-champagne/20 py-10 text-center text-sm text-ivory-dim">
                    {tx(locale, "No QR table orders yet.", "QR შეკვეთები ჯერ არ არის.")}
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-champagne/10">
                    {orders.slice(0, 4).map((o) => (
                      <div key={o.id} className="py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="font-serif text-xl text-champagne-light">
                              {o.tableCode}
                            </span>
                            <span
                              className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                                ORDER_STATUS_STYLES[
                                  normalizeOrderStatus(o.status)
                                ] ?? ORDER_STATUS_STYLES.NEW
                              }`}
                            >
                              {staffOrderStatusLabel(locale, o.status)}
                            </span>
                          </div>
                          <span className="text-sm text-ivory">
                            {Number(o.totalGel).toFixed(2)} ₾
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-ivory/75">
                          {o.items
                            .map(
                              (it) =>
                                `${formatQuantityLabel(it.quantity, it.pricingUnit, unit)} ${staffDishName(locale, it)}${staffVariantName(locale, it) ? ` (${staffVariantName(locale, it)})` : ""}`
                            )
                            .join(", ")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-serif text-2xl font-light text-ivory">
                    {tx(locale, "Recent Reservations", "ბოლო ჯავშნები")}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("reservations")}
                    className="btn-lux cursor-pointer px-4! py-2!"
                  >
                    {tx(locale, "Manage All", "ყველას მართვა")}
                  </button>
                </div>

                {reservations.length === 0 ? (
                  <p className="mt-6 rounded-[6px] border border-dashed border-champagne/20 py-10 text-center text-sm text-ivory-dim">
                    {tx(locale, "No reservations yet.", "ჯავშნები ჯერ არ არის.")}
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-champagne/10">
                    {reservations.slice(0, 4).map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                      >
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-serif text-xl text-ivory">
                              {r.guestName}
                            </span>
                            <span
                              className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                                STATUS_STYLES[r.status] ?? STATUS_STYLES.pending
                              }`}
                            >
                              {staffReservationStatusLabel(locale, r.status)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-ivory/70">
                            {r.guests} {tx(locale, "guests", "სტუმარი")} ·{" "}
                            {formatDateTime(r.reservationDate)}
                          </p>
                        </div>
                        {r.status === "pending" && (
                          <button
                            type="button"
                            onClick={() =>
                              patchReservation(
                                r.id,
                                { status: "confirmed" },
                                tx(
                                  locale,
                                  `Confirmed ${r.guestName}.`,
                                  `${r.guestName} დადასტურდა.`
                                )
                              )
                            }
                            className="cursor-pointer rounded-[6px] border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-xs uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20"
                          >
                            {tx(locale, "Confirm", "დადასტურება")}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* --------------------------------- ORDERS --------------------------------- */}
        {tab === "orders" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOrderView("orders")}
                  className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.16em] ${
                    orderView === "orders"
                      ? "border-champagne bg-champagne text-noir"
                      : "border-champagne/25 text-ivory/75 hover:border-champagne"
                  }`}
                >
                  {tx(locale, "Orders", "შეკვეთები")} ({orders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOrderView("activity")}
                  className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.16em] ${
                    orderView === "activity"
                      ? "border-champagne bg-champagne text-noir"
                      : "border-champagne/25 text-ivory/75 hover:border-champagne"
                  }`}
                >
                  {tx(locale, "Staff Activity", "პერსონალის აქტივობა")} ({activityFeed.length})
                </button>
              </div>

              {orderView === "orders" && (
                <button
                  type="button"
                  onClick={() => setDelayedOnly((v) => !v)}
                  className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.14em] ${
                    delayedOnly
                      ? "border-red-400/60 bg-red-500/20 text-red-100"
                      : "border-red-400/25 text-red-200/80 hover:border-red-400/60"
                  }`}
                >
                  Delayed Only ({stats.delayedOrders})
                </button>
              )}
            </div>

            {orderView === "activity" ? (
              activityFeed.length === 0 ? (
                <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
                  No staff activity recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-champagne/10 rounded-[6px] border border-champagne/20 bg-noir-2">
                  {activityFeed.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm text-ivory">
                          <span className="font-medium text-champagne-light">
                            {entry.changedByName}
                          </span>{" "}
                          <span className="rounded-[4px] border border-champagne/25 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-ivory-dim">
                            {entry.changedByRole}
                          </span>{" "}
                          <span className="text-ivory/80">
                            moved <strong>Table {entry.tableCode}</strong> (
                            {entry.orderNumber}):{" "}
                            {entry.fromStatus ? `${entry.fromStatus} → ` : ""}
                            <span className="text-champagne-light">
                              {entry.toStatus}
                            </span>
                          </span>
                        </p>
                        {entry.note && (
                          <p className="text-xs italic text-ivory-dim">
                            {entry.note}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-ivory-dim">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <>
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="flex flex-wrap gap-2">
                    {(["all", ...ORDER_STATUSES] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderStatusFilter(st)}
                        className={`cursor-pointer rounded-[6px] border px-3 py-2 text-xs uppercase tracking-[0.14em] transition-colors ${
                          orderStatusFilter === st
                            ? "border-champagne bg-champagne text-noir"
                            : "border-champagne/20 text-ivory/70 hover:border-champagne/60"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={orderTableFilter}
                      onChange={(e) => setOrderTableFilter(e.target.value)}
                      className="cursor-pointer rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                    >
                      <option value="all">All Tables</option>
                      {tables.map((t) => (
                        <option key={t.id} value={t.code}>
                          {t.code} — {t.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="search"
                      value={orderQuery}
                      onChange={(e) => setOrderQuery(e.target.value)}
                      placeholder="Search order #, table, dish…"
                      className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne sm:w-60"
                    />
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
                    No table orders match your filter.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredOrders.map((order) => {
                      const status = normalizeOrderStatus(order.status);
                      const timing = getOrderDelayInfo(order, nowMs);
                      const histOpen = expandedHistoryIds.has(order.id);

                      return (
                        <article
                          key={order.id}
                          className={`rounded-[6px] border bg-noir-2 p-6 ${
                            timing.isDelayed
                              ? "border-red-400/60"
                              : "border-champagne/20"
                          }`}
                        >
                          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                            <div>
                              <div className="flex flex-wrap items-center gap-3">
                                <span
                                  className={`rounded-[6px] border px-3 py-1 font-serif text-xl ${
                                    order.orderType === "TAKEAWAY"
                                      ? "border-violet-400/50 bg-violet-500/20 text-violet-200"
                                      : "border-champagne/45 bg-champagne/15 text-champagne-light"
                                  }`}
                                >
                                  {order.orderType === "TAKEAWAY"
                                    ? "TAKEAWAY"
                                    : `Table ${order.tableCode}`}
                                </span>
                                <span
                                  className={`rounded-[4px] border px-2.5 py-0.5 text-[11px] uppercase tracking-[0.14em] ${
                                    ORDER_STATUS_STYLES[status] ??
                                    ORDER_STATUS_STYLES.NEW
                                  }`}
                                >
                                  {status}
                                </span>
                                <span
                                  className={`rounded-[4px] border px-2 py-0.5 text-[10px] uppercase tracking-wider ${
                                    order.paymentStatus === "PAID"
                                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                                      : "border-amber-400/35 bg-amber-500/10 text-amber-200"
                                  }`}
                                >
                                  {order.paymentStatus}
                                  {order.paymentMethod
                                    ? ` (${order.paymentMethod.toUpperCase()})`
                                    : ""}
                                </span>
                                {timing.isDelayed && (
                                  <span className="rounded-[4px] border border-red-400/50 bg-red-500/20 px-2 py-0.5 text-[10px] uppercase tracking-wider text-red-200">
                                    Delayed ({timing.stageMinutes}m in {status})
                                  </span>
                                )}
                                <span className="text-xs uppercase tracking-wider text-ivory-dim">
                                  {order.orderNumber} · {order.tableName}
                                </span>
                              </div>
                              <p className="mt-2 text-sm text-ivory/75">
                                Created {formatDateTime(order.createdAt)}
                                {order.guestName
                                  ? ` · Guest: ${order.guestName}`
                                  : ""}
                                {order.guestPhone
                                  ? ` · ${order.guestPhone}`
                                  : ""}
                              </p>
                              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ivory-dim">
                                <span>
                                  Prep time:{" "}
                                  <span className="text-ivory">
                                    {timing.prepMinutes !== null
                                      ? `${timing.prepMinutes}m`
                                      : "—"}
                                  </span>
                                </span>
                                <span>
                                  Ready at:{" "}
                                  <span className="text-ivory">
                                    {formatClock(order.readyAt)}
                                  </span>
                                </span>
                                <span>
                                  Served at:{" "}
                                  <span className="text-ivory">
                                    {formatClock(order.servedAt)}
                                  </span>
                                </span>
                                {order.servedBy && (
                                  <span>
                                    Served by:{" "}
                                    <span className="text-champagne-light">
                                      {order.servedBy}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="mr-2 text-right">
                                <p className="font-serif text-2xl text-champagne-light">
                                  {Number(order.totalGel).toFixed(2)} ₾
                                </p>
                                {order.serviceChargePercent > 0 && (
                                  <p className="text-[11px] text-ivory-dim">
                                    incl. {order.serviceChargePercent}% ({order.serviceChargeGel} ₾)
                                  </p>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => printGuestBill(order)}
                                className="cursor-pointer rounded-[6px] border border-ivory/25 px-3 py-2 text-xs uppercase tracking-wider text-ivory/80 hover:border-champagne"
                              >
                                {tx(locale, "Print Bill", "ჩეკის ბეჭდვა")}
                              </button>

                              {status !== "CANCELLED" &&
                                order.paymentStatus !== "PAID" && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        markOrderAsPaid(order, "cash")
                                      }
                                      className="cursor-pointer rounded-[6px] border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/20"
                                    >
                                      {tx(locale, "Paid Cash", "ნაღდი")}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        markOrderAsPaid(order, "card")
                                      }
                                      className="cursor-pointer rounded-[6px] border border-sky-400/40 bg-sky-500/10 px-3 py-2 text-xs uppercase tracking-wider text-sky-200 hover:bg-sky-500/20"
                                    >
                                      {tx(locale, "Paid Card", "ბარათი")}
                                    </button>
                                  </>
                                )}

                              {status === "NEW" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchOrderStatus(order, "ACCEPTED")
                                  }
                                  className="cursor-pointer rounded-[6px] border border-champagne bg-champagne/20 px-3 py-2 text-xs uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
                                >
                                  {tx(locale, "Accept Order", "მიღება")}
                                </button>
                              )}
                              {status === "ACCEPTED" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchOrderStatus(order, "PREPARING")
                                  }
                                  className="cursor-pointer rounded-[6px] border border-sky-400/50 bg-sky-500/20 px-3 py-2 text-xs uppercase tracking-wider text-sky-100 hover:bg-sky-500/35"
                                >
                                  {tx(locale, "Start Preparing", "მომზადება")}
                                </button>
                              )}
                              {status === "PREPARING" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchOrderStatus(order, "READY")
                                  }
                                  className="cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/20 px-3 py-2 text-xs uppercase tracking-wider text-emerald-100 hover:bg-emerald-500/35"
                                >
                                  {tx(locale, "Mark as Ready", "მზადაა")}
                                </button>
                              )}
                              {status === "READY" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchOrderStatus(order, "SERVED")
                                  }
                                  className="cursor-pointer rounded-[6px] border border-champagne bg-champagne px-3 py-2 text-xs uppercase tracking-wider text-noir hover:bg-champagne-light"
                                >
                                  {tx(locale, "Mark as Served", "მიტანილია")}
                                </button>
                              )}
                              {status !== "SERVED" && status !== "CANCELLED" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchOrderStatus(order, "CANCELLED")
                                  }
                                  className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-2 text-xs uppercase tracking-wider text-red-200 hover:bg-red-500/10"
                                >
                                  {tx(locale, "Cancel", "გაუქმება")}
                                </button>
                              )}
                              {status !== "SERVED" && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOrder(order)}
                                  className="cursor-pointer rounded-[6px] border border-red-400/25 px-3 py-2 text-xs uppercase tracking-wider text-red-200/80 hover:bg-red-500/10"
                                >
                                  {tx(locale, "Delete", "წაშლა")}
                                </button>
                              )}
                            </div>
                          </div>

                          <ul className="mt-4 divide-y divide-champagne/10 rounded-[6px] border border-champagne/15 bg-noir px-4">
                            {order.items.map((it) => (
                              <li
                                key={it.id}
                                className="flex items-center justify-between gap-4 py-2.5 text-sm"
                              >
                                <span className="text-ivory">
                                  <span className="mr-2 text-champagne-light">
                                    {formatQuantityLabel(
                                      it.quantity,
                                      it.pricingUnit,
                                      "pcs"
                                    )}
                                  </span>
                                  {it.itemNameEn}
                                  {it.variantLabelEn && (
                                    <span className="ml-2 rounded-[4px] border border-champagne/35 bg-champagne/10 px-1.5 py-0.5 text-[11px] uppercase tracking-wider text-champagne-light">
                                      {it.variantLabelEn}
                                    </span>
                                  )}
                                  {it.selectedModifiers?.length > 0 && (
                                    <span className="ml-2 text-xs text-emerald-200/80">
                                      (+{" "}
                                      {it.selectedModifiers
                                        .map((m) => m.labelEn)
                                        .join(", ")}
                                      )
                                    </span>
                                  )}
                                </span>
                                <span className="text-champagne-light">
                                  {(
                                    Number(it.unitPriceGel) * it.quantity
                                  ).toFixed(2)}{" "}
                                  ₾
                                </span>
                              </li>
                            ))}
                          </ul>

                          {order.notes && (
                            <p className="mt-3 rounded-[6px] border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-sm text-amber-100">
                              Kitchen note: {order.notes}
                            </p>
                          )}

                          {/* Expandable Status History */}
                          <div className="mt-4 border-t border-champagne/10 pt-3">
                            <button
                              type="button"
                              onClick={() => toggleHistory(order.id)}
                              className="cursor-pointer text-xs uppercase tracking-[0.18em] text-ivory-dim hover:text-champagne-light"
                            >
                              {histOpen ? "Hide" : "Show"} Status History (
                              {order.history?.length ?? 0})
                            </button>

                            {histOpen && order.history?.length > 0 && (
                              <ul className="mt-3 space-y-1.5 text-xs text-ivory/80">
                                {order.history.map((h) => (
                                  <li
                                    key={h.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] bg-noir px-3 py-2"
                                  >
                                    <span>
                                      {h.fromStatus ? `${h.fromStatus} → ` : ""}
                                      <strong className="font-medium text-champagne-light">
                                        {h.toStatus}
                                      </strong>{" "}
                                      · {h.changedByName} ({h.changedByRole})
                                    </span>
                                    <span className="text-ivory-dim">
                                      {formatDateTime(h.createdAt)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ------------------------------ TABLES & QR ------------------------------- */}
        {tab === "tables" && (
          <TablesManager
            tables={tables}
            restaurantName={settings.restaurantName}
            publicBaseUrl={settings.publicBaseUrl}
            onTablesChange={setTables}
            onTabClosed={() => refreshAll(true)}
            onOpenSettings={() => setTab("settings")}
            onToast={showToast}
            onUnauthorized={() => router.refresh()}
          />
        )}

        {/* -------------------------------- REVIEWS --------------------------------- */}
        {tab === "reviews" && (
          <ReviewsManager
            reviews={reviews}
            onReviewsChange={setReviews}
            onToast={showToast}
            onUnauthorized={() => router.refresh()}
          />
        )}

        {/* ------------------------------ RESERVATIONS ------------------------------ */}
        {tab === "reservations" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex flex-wrap gap-2">
                {(["all", ...STATUSES] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setResFilter(status)}
                    className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      resFilter === status
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/20 text-ivory/70 hover:border-champagne/60"
                    }`}
                  >
                    {staffReservationStatusLabel(locale, status)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={resQuery}
                  onChange={(e) => setResQuery(e.target.value)}
                  placeholder={tx(
                    locale,
                    "Search name, email, phone…",
                    "ძებნა: სახელი, ელ-ფოსტა, ტელ…"
                  )}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne sm:w-64"
                />
                <button
                  type="button"
                  onClick={() => setNewBookingOpen(true)}
                  className="btn-lux-solid cursor-pointer whitespace-nowrap px-5! py-2.5!"
                >
                  {tx(locale, "+ New Booking", "+ ახალი ჯავშანი")}
                </button>
              </div>
            </div>

            {filteredReservations.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
                {tx(
                  locale,
                  "No reservations match your filter.",
                  "ფილტრის მიხედვით ჯავშნები არ მოიძებნა."
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredReservations.map((r) => {
                  const edit = resEdits[r.id] ?? {
                    tableNumber: r.tableNumber ?? "",
                    internalNotes: r.internalNotes ?? "",
                  };
                  const dirty =
                    edit.tableNumber !== (r.tableNumber ?? "") ||
                    edit.internalNotes !== (r.internalNotes ?? "");

                  return (
                    <article
                      key={r.id}
                      className="rounded-[6px] border border-champagne/20 bg-noir-2 p-6"
                    >
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="font-serif text-2xl font-light text-ivory">
                              {r.guestName}
                            </h3>
                            <span
                              className={`rounded-[4px] border px-2.5 py-0.5 text-[11px] uppercase tracking-[0.14em] ${
                                STATUS_STYLES[r.status] ?? STATUS_STYLES.pending
                              }`}
                            >
                              {r.status}
                            </span>
                            <span className="text-xs uppercase tracking-wider text-ivory-dim">
                              #{r.id} · {r.locale.toUpperCase()}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ivory/80">
                            <a
                              href={`mailto:${r.email}`}
                              className="text-champagne-light hover:underline"
                            >
                              {r.email}
                            </a>
                            <a
                              href={`tel:${r.phone}`}
                              className="hover:text-champagne-light"
                            >
                              {r.phone}
                            </a>
                            <span>{r.guests} guests</span>
                            <span>{formatDateTime(r.reservationDate)}</span>
                          </div>

                          {r.notes && (
                            <p className="text-sm italic text-ivory/75">
                              Guest note: “{r.notes}”
                            </p>
                          )}

                          {r.items.length > 0 && (
                            <div className="mt-3 rounded-[6px] border border-champagne/20 bg-noir/70 px-4 py-3">
                              <p className="text-[11px] uppercase tracking-[0.2em] text-champagne">
                                Pre-Ordered Dishes
                              </p>
                              <ul className="mt-2 space-y-1 text-sm text-ivory/85">
                                {r.items.map((it) => (
                                  <li
                                    key={it.id}
                                    className="flex items-center justify-between gap-4"
                                  >
                                    <span>
                                      {formatQuantityLabel(
                                        it.quantity,
                                        it.pricingUnit,
                                        "pcs"
                                      )}{" "}
                                      {it.itemNameEn}
                                      {it.variantLabelEn && (
                                        <span className="ml-2 rounded-[4px] border border-champagne/30 bg-champagne/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-champagne-light">
                                          {it.variantLabelEn}
                                        </span>
                                      )}
                                      {it.selectedModifiers &&
                                        it.selectedModifiers.length > 0 && (
                                          <span className="mt-0.5 block pl-4 text-xs text-ivory-dim">
                                            +{" "}
                                            {it.selectedModifiers
                                              .map((m) => staffModifierName(locale, m))
                                              .join(", ")}
                                          </span>
                                        )}
                                    </span>
                                    <span className="shrink-0 text-champagne-light">
                                      {(
                                        Number(it.unitPriceGel) * it.quantity
                                      ).toFixed(2)}{" "}
                                      ₾
                                    </span>
                                  </li>
                                ))}
                              </ul>
                              <div className="mt-2 flex items-center justify-between border-t border-champagne/15 pt-2 text-sm">
                                <span className="text-ivory-dim">
                                  Pre-order Total
                                </span>
                                <span className="font-medium text-champagne-light">
                                  {r.totalGel} ₾
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <select
                            aria-label={`Status for ${r.guestName}`}
                            value={r.status}
                            onChange={(e) =>
                              patchReservation(
                                r.id,
                                { status: e.target.value },
                                `Status updated to ${e.target.value}.`
                              )
                            }
                            className="cursor-pointer rounded-[6px] border border-champagne/30 bg-noir px-3 py-2 text-xs uppercase tracking-wider text-ivory outline-none focus:border-champagne"
                          >
                            {STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleDeleteReservation(r.id)}
                            className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-2 text-xs uppercase tracking-wider text-red-200 transition-colors hover:bg-red-500/10"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="mt-5 grid gap-3 border-t border-champagne/10 pt-4 sm:grid-cols-[160px_1fr_auto]">
                        <input
                          type="text"
                          value={edit.tableNumber}
                          onChange={(e) =>
                            setResEdits((prev) => ({
                              ...prev,
                              [r.id]: {
                                ...edit,
                                tableNumber: e.target.value,
                              },
                            }))
                          }
                          placeholder="Table # (e.g. T-4)"
                          className="rounded-[6px] border border-champagne/20 bg-noir px-3 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
                        />
                        <input
                          type="text"
                          value={edit.internalNotes}
                          onChange={(e) =>
                            setResEdits((prev) => ({
                              ...prev,
                              [r.id]: {
                                ...edit,
                                internalNotes: e.target.value,
                              },
                            }))
                          }
                          placeholder="Internal staff notes…"
                          className="rounded-[6px] border border-champagne/20 bg-noir px-3 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne"
                        />
                        <button
                          type="button"
                          disabled={!dirty}
                          onClick={() =>
                            patchReservation(
                              r.id,
                              {
                                tableNumber: edit.tableNumber,
                                internalNotes: edit.internalNotes,
                              },
                              "Table & staff notes saved."
                            )
                          }
                          className="cursor-pointer rounded-[6px] border border-champagne/40 px-4 py-2 text-xs uppercase tracking-wider text-champagne-light transition-colors hover:bg-champagne hover:text-noir disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          Save
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------- MENU ---------------------------------- */}
        {tab === "menu" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex flex-wrap gap-2">
                {(["all", ...CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMenuFilter(cat)}
                    className={`cursor-pointer rounded-[6px] border px-3.5 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      menuFilter === cat
                        ? "border-champagne bg-champagne text-noir"
                        : "border-champagne/20 text-ivory/70 hover:border-champagne/60"
                    }`}
                  >
                    {staffCategoryLabel(locale, cat)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder={tx(locale, "Search dishes…", "კერძის ძებნა…")}
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir-2 px-4 py-2 text-sm text-ivory outline-none placeholder:text-ivory/35 focus:border-champagne sm:w-56"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDishDraft(emptyDishDraft(menuItems.length))
                  }
                  className="btn-lux-solid cursor-pointer whitespace-nowrap px-5! py-2.5!"
                >
                  {tx(locale, "+ Add Dish", "+ კერძის დამატება")}
                </button>
              </div>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-champagne/20 bg-noir-2 py-16 text-center text-sm text-ivory-dim">
                No dishes match your filter.
              </div>
            ) : (
              <div className="overflow-hidden rounded-[6px] border border-champagne/20 bg-noir-2">
                <div className="divide-y divide-champagne/10">
                  {filteredMenu.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-3">
                          <h3 className="font-serif text-2xl font-light text-champagne-light">
                            {item.nameEn}
                          </h3>
                          <span className="rounded-[4px] border border-champagne/25 px-2 py-0.5 text-[11px] uppercase tracking-wider text-ivory/75">
                            {staffCategoryLabel(locale, item.category)}
                          </span>
                          <span className="font-sans text-base text-ivory">
                            {formatMenuItemPriceRange(item, "₾", "pc")}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-ivory/70">
                          {item.nameKa} · {item.nameRu}
                        </p>
                        <p className="mt-1.5 text-sm font-light text-ivory/60">
                          {item.descriptionEn}
                        </p>
                        {(item.variants.length > 0 ||
                          item.pricingUnit === "piece" ||
                          item.quickCounts.length > 0) && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {item.variants.map((v) => (
                              <span
                                key={v.key}
                                className="rounded-[4px] border border-champagne/25 bg-noir px-2 py-0.5 text-[11px] text-champagne-light"
                              >
                                {v.labelEn} {formatPrice(v.priceGel)} ₾
                              </span>
                            ))}
                            {item.pricingUnit === "piece" && (
                              <span className="rounded-[4px] border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-200">
                                Per piece · Min {item.minQuantity} · Max{" "}
                                {item.maxQuantity}
                              </span>
                            )}
                            {item.quickCounts.length > 0 && (
                              <span className="rounded-[4px] border border-ivory/20 bg-white/5 px-2 py-0.5 text-[11px] text-ivory/70">
                                Quick: {item.quickCounts.join(", ")}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleDishFlag(item, "isFeatured")}
                          className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider transition-colors ${
                            item.isFeatured
                              ? "border-champagne bg-champagne/20 text-champagne-light"
                              : "border-champagne/20 text-ivory/55 hover:border-champagne/50"
                          }`}
                        >
                          {item.isFeatured ? "★ Featured" : "Feature"}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleDishFlag(item, "isAvailable")}
                          className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider transition-colors ${
                            item.isAvailable
                              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                              : "border-ivory/20 bg-white/5 text-ivory/50"
                          }`}
                        >
                          {item.isAvailable ? "Visible" : "Hidden"}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleDishFlag(item, "allowPreorder")}
                          className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-xs uppercase tracking-wider transition-colors ${
                            item.allowPreorder
                              ? "border-sky-400/40 bg-sky-500/15 text-sky-200"
                              : "border-ivory/20 bg-white/5 text-ivory/50"
                          }`}
                        >
                          {item.allowPreorder ? "Pre-order" : "No Pre-order"}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDishDraft(dishToDraft(item))}
                          className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/85 transition-colors hover:border-champagne hover:text-champagne-light"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteDish(item)}
                          className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-1.5 text-xs uppercase tracking-wider text-red-200 transition-colors hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* -------------------------------- SETTINGS -------------------------------- */}
        {tab === "settings" && (
          <div className="space-y-8">
            <form
              onSubmit={handleSaveSettings}
              className="mx-auto max-w-4xl space-y-8 rounded-[6px] border border-champagne/20 bg-noir-2 p-7 sm:p-10"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-champagne/15 pb-6">
                <div>
                  <h2 className="font-serif text-3xl font-light text-ivory">
                    Restaurant Settings
                  </h2>
                  <p className="mt-1 text-sm text-ivory-dim">
                    Configure real venue info, QR URL, service charge, opening hours, Wi-Fi, and Telegram alerts.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-[6px] border border-champagne/25 px-3.5 py-2 text-sm text-ivory">
                    <input
                      type="checkbox"
                      checked={settings.reservationsOpen}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          reservationsOpen: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#b89b6a]"
                    />
                    <span>Reservations Open</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-[6px] border border-champagne/25 px-3.5 py-2 text-sm text-ivory">
                    <input
                      type="checkbox"
                      checked={settings.takeawayEnabled}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          takeawayEnabled: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#b89b6a]"
                    />
                    <span>{tx(locale, "Takeaway Enabled", "თან წასაღები ჩართულია")}</span>
                  </label>
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    {tx(locale, "Restaurant Name", "რესტორნის სახელი")}
                  </label>
                  <input
                    type="text"
                    required
                    value={settings.restaurantName}
                    onChange={(e) =>
                      setSettings({ ...settings, restaurantName: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    {tx(locale, "Phone Number", "ტელეფონის ნომერი")}
                  </label>
                  <input
                    type="text"
                    value={settings.phone}
                    onChange={(e) =>
                      setSettings({ ...settings, phone: e.target.value })
                    }
                    placeholder="+995 ..."
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={settings.email}
                    onChange={(e) =>
                      setSettings({ ...settings, email: e.target.value })
                    }
                    placeholder="hello@yourcafe.ge"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Service Charge (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={settingsNumDrafts.serviceChargePercent}
                    onChange={(e) =>
                      setSettingsNumDrafts((prev) => ({
                        ...prev,
                        serviceChargePercent: e.target.value,
                      }))
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Opening Hour (0–23)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settingsNumDrafts.openingHour}
                    onChange={(e) =>
                      setSettingsNumDrafts((prev) => ({
                        ...prev,
                        openingHour: e.target.value,
                      }))
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Closing Hour (1–24)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={settingsNumDrafts.closingHour}
                    onChange={(e) =>
                      setSettingsNumDrafts((prev) => ({
                        ...prev,
                        closingHour: e.target.value,
                      }))
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Total Seats (capacity)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={settingsNumDrafts.totalSeats}
                    onChange={(e) =>
                      setSettingsNumDrafts((prev) => ({
                        ...prev,
                        totalSeats: e.target.value,
                      }))
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Max Party Size
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={settingsNumDrafts.maxPartySize}
                    onChange={(e) =>
                      setSettingsNumDrafts((prev) => ({
                        ...prev,
                        maxPartySize: e.target.value,
                      }))
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Public Base URL (for QR)
                  </label>
                  <input
                    type="url"
                    value={settings.publicBaseUrl}
                    onChange={(e) =>
                      setSettings({ ...settings, publicBaseUrl: e.target.value })
                    }
                    placeholder="https://yourrestaurant.ge"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                  />
                </div>
              </div>

              <div className="grid gap-6 border-t border-champagne/10 pt-6 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Address (EN)
                  </label>
                  <input
                    type="text"
                    value={settings.addressEn}
                    onChange={(e) =>
                      setSettings({ ...settings, addressEn: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Address (KA)
                  </label>
                  <input
                    type="text"
                    value={settings.addressKa}
                    onChange={(e) =>
                      setSettings({ ...settings, addressKa: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Address (RU)
                  </label>
                  <input
                    type="text"
                    value={settings.addressRu}
                    onChange={(e) =>
                      setSettings({ ...settings, addressRu: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Hours (EN)
                  </label>
                  <input
                    type="text"
                    value={settings.hoursEn}
                    onChange={(e) =>
                      setSettings({ ...settings, hoursEn: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Hours (KA)
                  </label>
                  <input
                    type="text"
                    value={settings.hoursKa}
                    onChange={(e) =>
                      setSettings({ ...settings, hoursKa: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Hours (RU)
                  </label>
                  <input
                    type="text"
                    value={settings.hoursRu}
                    onChange={(e) =>
                      setSettings({ ...settings, hoursRu: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div className="grid gap-6 border-t border-champagne/10 pt-6 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Guest Wi-Fi Name
                  </label>
                  <input
                    type="text"
                    value={settings.wifiName}
                    onChange={(e) =>
                      setSettings({ ...settings, wifiName: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Guest Wi-Fi Password
                  </label>
                  <input
                    type="text"
                    value={settings.wifiPassword}
                    onChange={(e) =>
                      setSettings({ ...settings, wifiPassword: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Instagram URL
                  </label>
                  <input
                    type="url"
                    value={settings.instagramUrl}
                    onChange={(e) =>
                      setSettings({ ...settings, instagramUrl: e.target.value })
                    }
                    placeholder="https://instagram.com/..."
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Google Maps URL
                  </label>
                  <input
                    type="url"
                    value={settings.googleMapsUrl}
                    onChange={(e) =>
                      setSettings({ ...settings, googleMapsUrl: e.target.value })
                    }
                    placeholder="https://maps.google.com/..."
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs uppercase tracking-[0.2em] text-champagne">
                    Google Review Link (for 4–5★ guests)
                  </label>
                  <input
                    type="url"
                    value={settings.googleReviewUrl}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        googleReviewUrl: e.target.value,
                      })
                    }
                    placeholder="https://g.page/r/.../review"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div className="space-y-4 border-t border-champagne/10 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-xl font-light text-ivory">
                      Telegram Staff Alerts
                    </h3>
                    <p className="text-xs text-ivory-dim">
                      Instant pings for new QR orders, takeaway orders, bookings, waiter calls, and low ratings.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={testingTelegram}
                    onClick={handleTestTelegram}
                    className="cursor-pointer rounded-[6px] border border-sky-400/40 bg-sky-500/10 px-3.5 py-2 text-xs uppercase tracking-wider text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
                  >
                    {testingTelegram ? "Sending…" : "Test Telegram"}
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    value={settings.telegramBotToken}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        telegramBotToken: e.target.value,
                      })
                    }
                    placeholder="Bot Token (from @BotFather)"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 font-mono text-xs text-ivory outline-none focus:border-champagne"
                  />
                  <input
                    type="text"
                    value={settings.telegramChatId}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        telegramChatId: e.target.value,
                      })
                    }
                    placeholder="Chat / Group ID (e.g. -1001234567890)"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-4 py-2.5 font-mono text-xs text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {savingSettings ? "Saving…" : "Save Settings"}
                </button>
              </div>
            </form>

            <PasswordManager
              hasCustomAdminPassword={settings.hasCustomAdminPassword}
              hasCustomKitchenPassword={settings.hasCustomKitchenPassword}
              onToast={showToast}
              onUnauthorized={() => router.refresh()}
              onUpdated={(a, k) =>
                setSettings((prev) => ({
                  ...prev,
                  hasCustomAdminPassword: a ? true : prev.hasCustomAdminPassword,
                  hasCustomKitchenPassword: k
                    ? true
                    : prev.hasCustomKitchenPassword,
                }))
              }
            />

            <WaitersManager
              onToast={showToast}
              onUnauthorized={() => router.refresh()}
            />
          </div>
        )}
      </main>

      {/* --------------------------- DISH EDITOR MODAL ---------------------------- */}
      {dishDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDishDraft(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative max-h-[90svh] w-full max-w-3xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-2xl sm:p-10"
          >
            <button
              type="button"
              onClick={() => setDishDraft(null)}
              aria-label="Close dish editor"
              className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
            >
              ×
            </button>

            <h2 className="font-serif text-3xl font-light text-ivory">
              {dishDraft.id
                ? tx(locale, "Edit Dish", "კერძის რედაქტირება")
                : tx(locale, "Add New Dish", "ახალი კერძის დამატება")}
            </h2>

            <form onSubmit={handleSaveDish} className="mt-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    {tx(locale, "Category", "კატეგორია")}
                  </label>
                  <select
                    value={dishDraft.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      const isDrink =
                        nextCat === "non_alcohol_drinks" ||
                        nextCat === "alcohol_drinks";
                      setDishDraft({
                        ...dishDraft,
                        category: nextCat,
                        station: isDrink ? "bar" : "kitchen",
                      });
                    }}
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {staffCategoryLabel(locale, c)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    {dishDraft.variants.length > 0
                      ? "Base Price (auto min)"
                      : dishDraft.pricingUnit === "piece"
                        ? "Price per Piece (₾)"
                        : "Price (₾)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required={dishDraft.variants.length === 0}
                    disabled={dishDraft.variants.length > 0}
                    value={
                      dishDraft.variants.length > 0
                        ? getMinVariantPrice(
                            dishDraft.variants,
                            dishDraft.priceGel
                          )
                        : dishDraft.priceGel
                    }
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, priceGel: e.target.value })
                    }
                    placeholder="24.00"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={dishDraft.sortOrder}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, sortOrder: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Slug (optional)
                  </label>
                  <input
                    type="text"
                    value={dishDraft.slug}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, slug: e.target.value })
                    }
                    placeholder="auto-from-name"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                  />
                </div>
              </div>

              <div className="grid gap-4 rounded-[6px] border border-champagne/15 bg-noir/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Pricing Mode
                  </label>
                  <select
                    value={dishDraft.pricingUnit}
                    onChange={(e) => {
                      const nextUnit =
                        e.target.value === "piece" ? "piece" : "portion";
                      setDishDraft({
                        ...dishDraft,
                        pricingUnit: nextUnit,
                        minQuantity:
                          nextUnit === "piece" && dishDraft.minQuantity === "1"
                            ? "5"
                            : dishDraft.minQuantity,
                        maxQuantity:
                          nextUnit === "piece" && dishDraft.maxQuantity === "50"
                            ? "100"
                            : dishDraft.maxQuantity,
                        quickCountsText:
                          nextUnit === "piece" && !dishDraft.quickCountsText
                            ? "5, 10, 15, 20"
                            : dishDraft.quickCountsText,
                      });
                    }}
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  >
                    <option value="portion">Per Portion</option>
                    <option value="piece">Per Piece (e.g. Khinkali)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Min Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={dishDraft.minQuantity}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        minQuantity: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Max Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={dishDraft.maxQuantity}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        maxQuantity: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Quick Counts
                  </label>
                  <input
                    type="text"
                    value={dishDraft.quickCountsText}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        quickCountsText: e.target.value,
                      })
                    }
                    placeholder="5, 10, 15, 20"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                  />
                </div>
              </div>

              {/* Sizes / Options Builder */}
              <div className="space-y-3 rounded-[6px] border border-champagne/15 bg-noir/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-champagne">
                      Sizes / Options (optional)
                    </p>
                    <p className="mt-0.5 text-xs text-ivory-dim">
                      Add Small / Medium / Large, Boiled / Fried, Glass / Bottle, etc.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDishDraft({
                          ...dishDraft,
                          variants: [
                            {
                              key: "small",
                              labelEn: "Small",
                              labelKa: "პატარა",
                              labelRu: "Маленький",
                              priceGel: dishDraft.priceGel || "18.00",
                            },
                            {
                              key: "medium",
                              labelEn: "Medium",
                              labelKa: "საშუალო",
                              labelRu: "Средний",
                              priceGel: "",
                            },
                            {
                              key: "large",
                              labelEn: "Large",
                              labelKa: "დიდი",
                              labelRu: "Большой",
                              priceGel: "",
                            },
                          ],
                        })
                      }
                      className="cursor-pointer rounded-[6px] border border-champagne/30 px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light hover:border-champagne"
                    >
                      + Add S / M / L
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDishDraft({
                          ...dishDraft,
                          variants: [
                            ...dishDraft.variants,
                            {
                              key: "",
                              labelEn: "",
                              labelKa: "",
                              labelRu: "",
                              priceGel: "",
                            },
                          ],
                        })
                      }
                      className="cursor-pointer rounded-[6px] border border-champagne/40 bg-champagne/10 px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
                    >
                      + Add Size
                    </button>
                  </div>
                </div>

                {dishDraft.variants.length > 0 && (
                  <div className="space-y-2">
                    {dishDraft.variants.map((variant, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_100px_auto]"
                      >
                        <input
                          type="text"
                          required
                          placeholder="Label EN (e.g. Large)"
                          value={variant.labelEn}
                          onChange={(e) => {
                            const next = [...dishDraft.variants];
                            next[idx] = { ...variant, labelEn: e.target.value };
                            setDishDraft({ ...dishDraft, variants: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Label KA (დიდი)"
                          value={variant.labelKa}
                          onChange={(e) => {
                            const next = [...dishDraft.variants];
                            next[idx] = { ...variant, labelKa: e.target.value };
                            setDishDraft({ ...dishDraft, variants: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Label RU (Большой)"
                          value={variant.labelRu}
                          onChange={(e) => {
                            const next = [...dishDraft.variants];
                            next[idx] = { ...variant, labelRu: e.target.value };
                            setDishDraft({ ...dishDraft, variants: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          placeholder="Price ₾"
                          value={variant.priceGel}
                          onChange={(e) => {
                            const next = [...dishDraft.variants];
                            next[idx] = {
                              ...variant,
                              priceGel: e.target.value,
                            };
                            setDishDraft({ ...dishDraft, variants: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none placeholder:text-ivory/30 focus:border-champagne"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDishDraft({
                              ...dishDraft,
                              variants: dishDraft.variants.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="cursor-pointer rounded-[6px] border border-red-400/30 px-2.5 py-2 text-xs text-red-200 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Dish Photo, Station, Schedule & Dietary Tags */}
              <div className="grid gap-4 rounded-[6px] border border-champagne/15 bg-noir/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Dish Photo (URL or Upload)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={dishDraft.imageUrl}
                      onChange={(e) =>
                        setDishDraft({ ...dishDraft, imageUrl: e.target.value })
                      }
                      placeholder="https://utfs.io/f/... or Upload"
                      className="min-w-0 flex-1 rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-xs text-ivory outline-none focus:border-champagne"
                    />
                    <label className="inline-flex cursor-pointer items-center rounded-[6px] border border-champagne/40 bg-champagne/10 px-3 py-2 text-xs uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir">
                      {uploadingPhoto ? "…" : "Upload"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingPhoto}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadPhoto(f);
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {(() => {
                    const trimmed = dishDraft.imageUrl.trim();
                    const isValidPreview =
                      /^\/(?!\/)/.test(trimmed) ||
                      (() => {
                        try {
                          const u = new URL(trimmed);
                          return u.protocol === "https:" || u.protocol === "http:";
                        } catch {
                          return false;
                        }
                      })();
                    if (!trimmed || !isValidPreview) return null;
                    return (
                      <div className="relative mt-2 h-20 w-28 overflow-hidden rounded-[6px] border border-champagne/25">
                        <Image
                          src={trimmed}
                          alt="Preview"
                          fill
                          sizes="112px"
                          quality={85}
                          unoptimized={!isNextImageOptimizable(trimmed)}
                          className="object-cover"
                        />
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    {tx(locale, "Station", "სადგური")}
                  </label>
                  <select
                    value={dishDraft.station}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        station: e.target.value === "bar" ? "bar" : "kitchen",
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  >
                    <option value="kitchen">
                      {tx(locale, "Kitchen (Food)", "სამზარეულო (კერძები)")}
                    </option>
                    <option value="bar">
                      {tx(locale, "Bar (Drinks)", "ბარი (სასმელები)")}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Time Window (optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="09:00"
                      value={dishDraft.availableFrom}
                      onChange={(e) =>
                        setDishDraft({
                          ...dishDraft,
                          availableFrom: e.target.value,
                        })
                      }
                      className="w-full rounded-[6px] border border-champagne/25 bg-noir px-2 py-2 text-xs text-ivory outline-none"
                    />
                    <span className="text-ivory-dim">–</span>
                    <input
                      type="text"
                      placeholder="12:00"
                      value={dishDraft.availableUntil}
                      onChange={(e) =>
                        setDishDraft({
                          ...dishDraft,
                          availableUntil: e.target.value,
                        })
                      }
                      className="w-full rounded-[6px] border border-champagne/25 bg-noir px-2 py-2 text-xs text-ivory outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-2 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Dietary / Allergen Tags
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DIETARY_TAGS.map((tag) => {
                      const active = dishDraft.dietaryTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setDishDraft({
                              ...dishDraft,
                              dietaryTags: active
                                ? dishDraft.dietaryTags.filter((t) => t !== tag)
                                : [...dishDraft.dietaryTags, tag],
                            })
                          }
                          className={`cursor-pointer rounded-[4px] border px-2.5 py-1 text-[11px] uppercase tracking-wider ${
                            active
                              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                              : "border-ivory/20 text-ivory/65"
                          }`}
                        >
                          {tag.replace("_", " ")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Modifiers / Add-ons Builder */}
              <div className="space-y-3 rounded-[6px] border border-champagne/15 bg-noir/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-champagne">
                      Modifiers / Add-ons (optional)
                    </p>
                    <p className="mt-0.5 text-xs text-ivory-dim">
                      E.g. Oat Milk (+2 ₾), Extra Cheese (+4 ₾), No Cilantro (+0 ₾).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDishDraft({
                        ...dishDraft,
                        modifiers: [
                          ...dishDraft.modifiers,
                          {
                            key: "",
                            labelEn: "",
                            labelKa: "",
                            labelRu: "",
                            priceDeltaGel: "0",
                          },
                        ],
                      })
                    }
                    className="cursor-pointer rounded-[6px] border border-champagne/40 bg-champagne/10 px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light hover:bg-champagne hover:text-noir"
                  >
                    + Add Modifier
                  </button>
                </div>

                {dishDraft.modifiers.length > 0 && (
                  <div className="space-y-2">
                    {dishDraft.modifiers.map((mod, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_100px_auto]"
                      >
                        <input
                          type="text"
                          required
                          placeholder="Label EN"
                          value={mod.labelEn}
                          onChange={(e) => {
                            const next = [...dishDraft.modifiers];
                            next[idx] = { ...mod, labelEn: e.target.value };
                            setDishDraft({ ...dishDraft, modifiers: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none focus:border-champagne"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Label KA"
                          value={mod.labelKa}
                          onChange={(e) => {
                            const next = [...dishDraft.modifiers];
                            next[idx] = { ...mod, labelKa: e.target.value };
                            setDishDraft({ ...dishDraft, modifiers: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none focus:border-champagne"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Label RU"
                          value={mod.labelRu}
                          onChange={(e) => {
                            const next = [...dishDraft.modifiers];
                            next[idx] = { ...mod, labelRu: e.target.value };
                            setDishDraft({ ...dishDraft, modifiers: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none focus:border-champagne"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="+₾"
                          value={mod.priceDeltaGel}
                          onChange={(e) => {
                            const next = [...dishDraft.modifiers];
                            next[idx] = {
                              ...mod,
                              priceDeltaGel: e.target.value,
                            };
                            setDishDraft({ ...dishDraft, modifiers: next });
                          }}
                          className="rounded-[6px] border border-champagne/25 bg-noir px-2.5 py-2 text-xs text-ivory outline-none focus:border-champagne"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDishDraft({
                              ...dishDraft,
                              modifiers: dishDraft.modifiers.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          className="cursor-pointer rounded-[6px] border border-red-400/30 px-2.5 py-2 text-xs text-red-200 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ivory">
                  <input
                    type="checkbox"
                    checked={dishDraft.isAvailable}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        isAvailable: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#b89b6a]"
                  />
                  Visible on menu
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ivory">
                  <input
                    type="checkbox"
                    checked={dishDraft.isFeatured}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        isFeatured: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#b89b6a]"
                  />
                  Featured pick
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ivory">
                  <input
                    type="checkbox"
                    checked={dishDraft.allowPreorder}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        allowPreorder: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#b89b6a]"
                  />
                  Allow pre-order during booking
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Name (EN)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishDraft.nameEn}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, nameEn: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Name (KA)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishDraft.nameKa}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, nameKa: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Name (RU)
                  </label>
                  <input
                    type="text"
                    required
                    value={dishDraft.nameRu}
                    onChange={(e) =>
                      setDishDraft({ ...dishDraft, nameRu: e.target.value })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Description (EN)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dishDraft.descriptionEn}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        descriptionEn: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Description (KA)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dishDraft.descriptionKa}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        descriptionKa: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Description (RU)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dishDraft.descriptionRu}
                    onChange={(e) =>
                      setDishDraft({
                        ...dishDraft,
                        descriptionRu: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDishDraft(null)}
                  className="cursor-pointer rounded-[6px] border border-champagne/25 px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-ivory/75 hover:border-champagne"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDish}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {savingDish
                    ? "Saving…"
                    : dishDraft.id
                      ? "Save Changes"
                      : "Create Dish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --------------------------- NEW BOOKING MODAL ---------------------------- */}
      {newBookingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/85 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewBookingOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in relative max-h-[90svh] w-full max-w-xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-7 shadow-2xl sm:p-9"
          >
            <button
              type="button"
              onClick={() => setNewBookingOpen(false)}
              aria-label="Close booking dialog"
              className="absolute top-5 right-5 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-champagne/25 text-ivory/80 hover:border-champagne"
            >
              ×
            </button>

            <h2 className="font-serif text-3xl font-light text-ivory">
              New Reservation
            </h2>

            <form onSubmit={handleCreateBooking} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                  Guest Name
                </label>
                <input
                  type="text"
                  required
                  value={bookingDraft.guestName}
                  onChange={(e) =>
                    setBookingDraft({
                      ...bookingDraft,
                      guestName: e.target.value,
                    })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={bookingDraft.email}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        email: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={bookingDraft.phone}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        phone: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Guests
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={bookingDraft.guests}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        guests: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={bookingDraft.reservationDate}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        reservationDate: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Status
                  </label>
                  <select
                    value={bookingDraft.status}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        status: e.target.value,
                      })
                    }
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                    Table #
                  </label>
                  <input
                    type="text"
                    value={bookingDraft.tableNumber}
                    onChange={(e) =>
                      setBookingDraft({
                        ...bookingDraft,
                        tableNumber: e.target.value,
                      })
                    }
                    placeholder="T-4"
                    className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2.5 text-sm text-ivory outline-none focus:border-champagne"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs uppercase tracking-[0.18em] text-champagne">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={bookingDraft.notes}
                  onChange={(e) =>
                    setBookingDraft({ ...bookingDraft, notes: e.target.value })
                  }
                  className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setNewBookingOpen(false)}
                  className="cursor-pointer rounded-[6px] border border-champagne/25 px-5 py-2.5 text-xs uppercase tracking-[0.2em] text-ivory/75 hover:border-champagne"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBooking}
                  className="btn-lux-solid cursor-pointer disabled:opacity-60"
                >
                  {savingBooking ? "Creating…" : "Create Booking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
