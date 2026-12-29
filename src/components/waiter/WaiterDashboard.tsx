"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StaffLangToggle } from "@/components/StaffLangToggle";
import {
  formatPrice,
  formatQuantityLabel,
  getRestaurantDateYMD,
  parseRestaurantLocalDateMs,
  RESTAURANT_TIMEZONE,
} from "@/lib/menu-helpers";
import {
  staffActionTypeLabel,
  staffDishName,
  staffElapsedLabel,
  staffModifierName,
  staffOrderStatusLabel,
  staffPaymentMethodLabel,
  staffPieceUnit,
  staffRequestTypeLabel,
  staffReservationStatusLabel,
  staffTableStatusLabel,
  staffVariantName,
  tx,
  useStaffLocale,
} from "@/lib/staff-i18n";
import type {
  ReservationRecord,
  ServiceRequestRecord,
  TableOrderRecord,
  WaiterActivityRecord,
} from "@/lib/store";
import type {
  WaiterOverviewStats,
  WaiterTableStatus,
  WaiterTableSummary,
} from "@/lib/waiter-helpers";
import { WaiterOrderModal } from "./WaiterOrderModal";

type TabKey =
  | "ready"
  | "tables"
  | "calls"
  | "billing"
  | "reservations"
  | "activity";

type WaiterOverviewPayload = {
  waiter: { id: number; fullName: string; role: string };
  stats: WaiterOverviewStats;
  tables: WaiterTableSummary[];
  readyOrders: TableOrderRecord[];
  activeOrders: TableOrderRecord[];
  serviceRequests: ServiceRequestRecord[];
  reservations: ReservationRecord[];
  activity: WaiterActivityRecord[];
};

const TABLE_STATUS_STYLE: Record<
  WaiterTableStatus,
  { badge: string; card: string }
> = {
  AVAILABLE: {
    badge: "border-ivory/20 bg-white/5 text-ivory/70",
    card: "border-champagne/18 bg-noir-2/80",
  },
  OCCUPIED: {
    badge: "border-sky-400/40 bg-sky-500/15 text-sky-200",
    card: "border-sky-400/35 bg-noir-2",
  },
  RESERVED: {
    badge: "border-champagne/50 bg-champagne/15 text-champagne-light",
    card: "border-champagne/40 bg-noir-2",
  },
  NEEDS_ATTENTION: {
    badge: "border-amber-400/60 bg-amber-500/20 text-amber-200",
    card: "border-amber-400/55 bg-amber-500/5",
  },
  BILL_REQUESTED: {
    badge: "border-red-400/60 bg-red-500/20 text-red-200",
    card: "border-red-400/55 bg-red-500/5",
  },
};

function playChime() {
  try {
    const g = window as unknown as { __nrWaiterAudioCtx?: AudioContext };
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx =
      g.__nrWaiterAudioCtx && g.__nrWaiterAudioCtx.state !== "closed"
        ? g.__nrWaiterAudioCtx
        : (g.__nrWaiterAudioCtx = new AudioCtx());
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1046, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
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

function formatDateTime(iso: string | null, locale: "en" | "ka"): string {
  if (!iso) return "—";
  const ms = parseRestaurantLocalDateMs(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleString(locale === "ka" ? "ka-GE" : "en-GB", {
    timeZone: RESTAURANT_TIMEZONE,
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isToday(iso: string, nowMs: number): boolean {
  const ymd = getRestaurantDateYMD(iso);
  const todayYmd = getRestaurantDateYMD(new Date(nowMs));
  return ymd !== null && todayYmd !== null && ymd === todayYmd;
}

export function WaiterDashboard({
  restaurantName,
  initialData,
  initialNowMs,
}: {
  restaurantName: string;
  initialData: WaiterOverviewPayload;
  initialNowMs: number;
}) {
  const router = useRouter();
  const [locale] = useStaffLocale();
  const unit = staffPieceUnit(locale);

  const [data, setData] = useState<WaiterOverviewPayload>(initialData);
  const [tab, setTab] = useState<TabKey>("ready");
  const [connected, setConnected] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(initialNowMs);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [payMethodByTable, setPayMethodByTable] = useState<
    Record<number, "cash" | "card">
  >({});
  const [orderModal, setOrderModal] = useState<{
    tableId: number | null;
    guestName?: string | null;
    sourceRequest?: ServiceRequestRecord | null;
  } | null>(null);

  const etagRef = useRef<string | null>(null);
  const seenReadyIdsRef = useRef<Set<number>>(
    new Set(initialData.readyOrders.map((o) => o.id))
  );
  const seenReqIdsRef = useRef<Set<number>>(
    new Set(
      initialData.serviceRequests
        .filter((r) => r.status !== "RESOLVED")
        .map((r) => r.id)
    )
  );
  const seenPendingResIdsRef = useRef<Set<number>>(
    new Set(
      initialData.reservations
        .filter((r) => r.status === "pending" || r.status === "confirmed")
        .map((r) => r.id)
    )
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

  const syncOverview = useCallback(
    async (force = false) => {
      if (force) setIsRefreshing(true);
      try {
        const res = await fetch("/api/waiter/overview", {
          cache: "no-store",
          headers:
            !force && etagRef.current
              ? { "If-None-Match": etagRef.current }
              : undefined,
        });
        if (res.status === 401) {
          router.refresh();
          return;
        }
        if (res.status === 304) {
          setConnected(true);
          return;
        }
        if (!res.ok) {
          setConnected(false);
          return;
        }
        const etag = res.headers.get("etag");
        if (etag) etagRef.current = etag;
        const next = (await res.json()) as WaiterOverviewPayload;
        setConnected(true);

        const newReady = next.readyOrders.some(
          (o) => !seenReadyIdsRef.current.has(o.id)
        );
        const openReqs = next.serviceRequests.filter(
          (r) => r.status !== "RESOLVED"
        );
        const newReq = openReqs.some((r) => !seenReqIdsRef.current.has(r.id));
        const newPendingRes = next.reservations.some(
          (r) =>
            (r.status === "pending" || r.status === "confirmed") &&
            !seenPendingResIdsRef.current.has(r.id)
        );

        if (soundEnabled && (newReady || newReq || newPendingRes)) {
          playChime();
        }
        seenReadyIdsRef.current = new Set(next.readyOrders.map((o) => o.id));
        seenReqIdsRef.current = new Set(openReqs.map((r) => r.id));
        seenPendingResIdsRef.current = new Set(
          next.reservations
            .filter((r) => r.status === "pending" || r.status === "confirmed")
            .map((r) => r.id)
        );
        setData(next);
      } catch {
        setConnected(false);
      } finally {
        if (force) setIsRefreshing(false);
      }
    },
    [router, soundEnabled]
  );

  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState === "visible") {
        void syncOverview(false);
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
  }, [syncOverview]);

  const selectedTable = useMemo(
    () => data.tables.find((s) => s.table.id === selectedTableId) ?? null,
    [data.tables, selectedTableId]
  );

  useEffect(() => {
    if (selectedTableId === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedTableId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedTableId]);

  const billingTables = useMemo(
    () => data.tables.filter((s) => s.unpaidOrderCount > 0),
    [data.tables]
  );

  const openRequests = useMemo(
    () => data.serviceRequests.filter((r) => r.status !== "RESOLVED"),
    [data.serviceRequests]
  );

  const todayReservations = useMemo(
    () => data.reservations.filter((r) => isToday(r.reservationDate, nowMs)),
    [data.reservations, nowMs]
  );

  const upcomingReservations = useMemo(
    () => data.reservations.filter((r) => !isToday(r.reservationDate, nowMs)),
    [data.reservations, nowMs]
  );

  async function handleServeOrder(order: TableOrderRecord) {
    const key = `serve-${order.id}`;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/waiter/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "SERVED",
          expectedVersion: order.version,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (res.status === 409) {
        showToast(
          "error",
          body?.message ??
            tx(locale, "Order was already served.", "შეკვეთა უკვე მიტანილია.")
        );
        await syncOverview(true);
        return;
      }
      if (!res.ok) {
        showToast(
          "error",
          body?.message ??
            tx(
              locale,
              "Could not mark order as served.",
              "სტატუსის განახლება ვერ მოხერხდა."
            )
        );
        return;
      }
      showToast(
        "success",
        tx(
          locale,
          `Order ${order.orderNumber} (Table ${order.tableCode}) marked as SERVED.`,
          `შეკვეთა ${order.orderNumber} (მაგიდა ${order.tableCode}) — მიტანილია.`
        )
      );
      etagRef.current = null;
      await syncOverview(true);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleServiceRequest(
    req: ServiceRequestRecord,
    action: "accept" | "resolve"
  ) {
    const key = `req-${req.id}-${action}`;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/waiter/service-requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        showToast(
          "error",
          body?.message ??
            tx(locale, "Could not update request.", "მოთხოვნის განახლება ვერ მოხერხდა.")
        );
        await syncOverview(true);
        return;
      }
      showToast(
        "success",
        action === "accept"
          ? tx(
              locale,
              `Accepted request for Table ${req.tableCode}.`,
              `მოთხოვნა მიღებულია (მაგიდა ${req.tableCode}).`
            )
          : tx(
              locale,
              `Resolved request for Table ${req.tableCode}.`,
              `მოთხოვნა დასრულებულია (მაგიდა ${req.tableCode}).`
            )
      );
      etagRef.current = null;
      await syncOverview(true);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePayOrder(
    order: TableOrderRecord,
    paymentMethod: "cash" | "card"
  ) {
    const methodLabel = staffPaymentMethodLabel(locale, paymentMethod);
    if (
      !window.confirm(
        tx(
          locale,
          `Confirm physical ${paymentMethod.toUpperCase()} payment of ${order.totalGel} ₾ for order ${order.orderNumber} (Table ${order.tableCode})?`,
          `დაადასტუროთ ${methodLabel} გადახდა ${order.totalGel} ₾ — შეკვეთა ${order.orderNumber} (მაგიდა ${order.tableCode})?`
        )
      )
    ) {
      return;
    }
    const key = `pay-order-${order.id}`;
    setBusyKey(key);
    try {
      const res = await fetch("/api/waiter/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "order",
          orderId: order.id,
          paymentMethod,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        showToast(
          "error",
          body?.message ??
            tx(locale, "Could not record payment.", "გადახდის დაფიქსირება ვერ მოხერხდა.")
        );
        await syncOverview(true);
        return;
      }
      showToast(
        "success",
        tx(
          locale,
          `Recorded ${paymentMethod.toUpperCase()} payment (${order.totalGel} ₾).`,
          `გადახდა დაფიქსირდა: ${methodLabel} (${order.totalGel} ₾).`
        )
      );
      etagRef.current = null;
      await syncOverview(true);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCloseTableTab(
    summary: WaiterTableSummary,
    paymentMethod: "cash" | "card"
  ) {
    const methodLabel = staffPaymentMethodLabel(locale, paymentMethod);
    if (
      !window.confirm(
        tx(
          locale,
          `Close Table ${summary.table.code} tab? Mark all ${summary.unpaidOrderCount} unpaid order(s) totaling ${summary.unpaidTotalGel} ₾ as PAID (${paymentMethod.toUpperCase()})?`,
          `დავხუროთ მაგიდა ${summary.table.code}? ${summary.unpaidOrderCount} გადაუხდელი შეკვეთა (${summary.unpaidTotalGel} ₾) მოინიშნება გადახდილად (${methodLabel}).`
        )
      )
    ) {
      return;
    }
    const key = `close-tab-${summary.table.id}`;
    setBusyKey(key);
    try {
      const res = await fetch("/api/waiter/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "table",
          tableId: summary.table.id,
          paymentMethod,
        }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        message?: string;
        totalGel?: string;
      } | null;
      if (!res.ok) {
        showToast(
          "error",
          body?.message ??
            tx(locale, "Could not close table tab.", "მაგიდის დახურვა ვერ მოხერხდა.")
        );
        await syncOverview(true);
        return;
      }
      showToast(
        "success",
        tx(
          locale,
          `Table ${summary.table.code} closed · ${body?.totalGel ?? summary.unpaidTotalGel} ₾ (${paymentMethod.toUpperCase()}).`,
          `მაგიდა ${summary.table.code} დაიხურა · ${body?.totalGel ?? summary.unpaidTotalGel} ₾ (${methodLabel}).`
        )
      );
      etagRef.current = null;
      await syncOverview(true);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveTableNote(tableId: number) {
    setBusyKey(`note-${tableId}`);
    try {
      const res = await fetch(`/api/waiter/tables/${tableId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ internalNote: noteDraft }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        showToast(
          "error",
          tx(locale, "Could not save table note.", "შენიშვნის შენახვა ვერ მოხერხდა.")
        );
        return;
      }
      showToast(
        "success",
        tx(locale, "Table note saved.", "მაგიდის შენიშვნა შენახულია.")
      );
      etagRef.current = null;
      await syncOverview(true);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReservationAction(
    r: ReservationRecord,
    status: "seated" | "completed"
  ) {
    const label = staffReservationStatusLabel(locale, status);
    if (
      !window.confirm(
        tx(
          locale,
          `Mark ${r.guestName}'s reservation (${r.guests} guests) as ${status.toUpperCase()}?`,
          `მოვნიშნოთ ${r.guestName}-ის ჯავშანი (${r.guests} სტუმარი) როგორც „${label}“?`
        )
      )
    ) {
      return;
    }
    setBusyKey(`res-${r.id}-${status}`);
    try {
      const res = await fetch(`/api/waiter/reservations/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        showToast(
          "error",
          body?.message ??
            tx(locale, "Could not update reservation.", "ჯავშნის განახლება ვერ მოხერხდა.")
        );
        return;
      }
      showToast(
        "success",
        tx(
          locale,
          `${r.guestName} marked as ${status}.`,
          `${r.guestName} — ${label}.`
        )
      );
      etagRef.current = null;
      await syncOverview(true);
    } catch {
      showToast(
        "error",
        tx(locale, "Network error. Please try again.", "ქსელის შეცდომა. სცადეთ თავიდან.")
      );
    } finally {
      setBusyKey(null);
    }
  }

  const handleUnauthorized = useCallback(() => {
    router.refresh();
  }, [router]);

  const handleCloseOrderModal = useCallback(() => {
    setOrderModal(null);
  }, [setOrderModal]);

  async function handleLogout() {
    await fetch("/api/waiter/logout", { method: "POST" });
    router.refresh();
  }

  function openOrderModalForRequest(req: ServiceRequestRecord) {
    const matchedTable = data.tables.find(
      (s) =>
        s.table.id === req.tableId ||
        (req.tableId === null &&
          s.table.code.toUpperCase() === req.tableCode.toUpperCase())
    );
    if (!matchedTable) {
      showToast(
        "error",
        tx(
          locale,
          `Table ${req.tableCode} is inactive or unavailable for orders.`,
          `მაგიდა ${req.tableCode} არააქტიურია ან შეკვეთისთვის მიუწვდომელია.`
        )
      );
      return;
    }
    setOrderModal({
      tableId: matchedTable.table.id,
      guestName: matchedTable.guestLabel ?? null,
      sourceRequest: req,
    });
  }

  const statCards: {
    label: string;
    value: string | number;
    targetTab: TabKey;
    highlight?: "amber" | "emerald" | "red";
  }[] = [
    {
      label: tx(locale, "Active Tables", "აქტიური მაგიდები"),
      value: `${data.stats.totalActiveTables}/${data.stats.totalTables}`,
      targetTab: "tables",
    },
    {
      label: tx(locale, "Needs Attention", "საჭიროებს ყურადღებას"),
      value: data.stats.tablesRequiringAttention,
      targetTab: "tables",
      highlight: data.stats.tablesRequiringAttention > 0 ? "amber" : undefined,
    },
    {
      label: tx(locale, "Ready to Serve", "მზადაა მისატანად"),
      value: data.stats.ordersReadyToServe,
      targetTab: "ready",
      highlight: data.stats.ordersReadyToServe > 0 ? "emerald" : undefined,
    },
    {
      label: tx(locale, "Open Waiter Calls", "გამოძახებები"),
      value: data.stats.openWaiterCalls,
      targetTab: "calls",
      highlight: data.stats.openWaiterCalls > 0 ? "amber" : undefined,
    },
    {
      label: tx(locale, "Pending Bills", "მოთხოვნილი ანგარიში"),
      value: data.stats.pendingBillRequests,
      targetTab: "calls",
      highlight: data.stats.pendingBillRequests > 0 ? "red" : undefined,
    },
    {
      label: tx(locale, "Awaiting Seating", "დასასმელი სტუმრები"),
      value: data.stats.reservationsAwaitingSeating,
      targetTab: "reservations",
    },
  ];

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    {
      key: "ready",
      label: tx(locale, "Ready to Serve", "მზადაა მისატანად"),
      count: data.stats.ordersReadyToServe || undefined,
    },
    {
      key: "tables",
      label: tx(locale, "Tables", "მაგიდები"),
      count: data.stats.totalTables,
    },
    {
      key: "calls",
      label: tx(locale, "Calls & Bills", "გამოძახება და ანგარიში"),
      count: openRequests.length || undefined,
    },
    {
      key: "billing",
      label: tx(locale, "Billing", "გადახდები"),
      count: billingTables.length || undefined,
    },
    {
      key: "reservations",
      label: tx(locale, "Reservations", "ჯავშნები"),
      count: data.stats.reservationsAwaitingSeating || undefined,
    },
    { key: "activity", label: tx(locale, "My Activity", "ჩემი აქტივობა") },
  ];

  function renderReservationCard(r: ReservationRecord) {
    return (
      <div
        key={r.id}
        className="flex flex-col justify-between gap-4 rounded-[6px] border border-champagne/20 bg-noir-2 p-5 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="font-serif text-xl text-champagne-light">
              {r.guestName}
            </h4>
            <span className="rounded-[4px] border border-champagne/30 px-2 py-0.5 text-[11px] uppercase tracking-wider text-ivory/80">
              {staffReservationStatusLabel(locale, r.status)}
            </span>
            {r.tableNumber && (
              <span className="rounded-[4px] border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200">
                {tx(locale, "Table", "მაგიდა")} {r.tableNumber}
              </span>
            )}
          </div>
          <p className="text-sm text-ivory/80">
            {formatDateTime(r.reservationDate, locale)} · {r.guests}{" "}
            {tx(locale, "guest(s)", "სტუმარი")} ·{" "}
            <a
              href={`tel:${r.phone}`}
              className="text-champagne-light underline decoration-champagne/40"
            >
              {r.phone}
            </a>
          </p>
          {r.notes && (
            <p className="text-xs italic text-amber-200/90">
              {tx(locale, "Note", "შენიშვნა")}: {r.notes}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {(r.status === "pending" || r.status === "confirmed") && (
            <button
              type="button"
              disabled={busyKey === `res-${r.id}-seated`}
              onClick={() => void handleReservationAction(r, "seated")}
              className="btn-lux-solid cursor-pointer px-4! py-2.5! disabled:opacity-50"
            >
              {tx(locale, "Mark Seated", "დასმულია")}
            </button>
          )}
          {(r.status === "confirmed" || r.status === "seated") && (
            <button
              type="button"
              disabled={busyKey === `res-${r.id}-completed`}
              onClick={() => void handleReservationAction(r, "completed")}
              className="cursor-pointer rounded-[6px] border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-xs uppercase tracking-[0.16em] text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {tx(locale, "Complete", "დასრულება")}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-noir text-ivory">
      <header className="sticky top-0 z-40 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <p className="eyebrow">{restaurantName}</p>
            <h1 className="font-serif text-2xl font-light tracking-[0.12em] text-ivory sm:text-3xl">
              {tx(locale, "Waiter Dashboard", "მიმტანის პანელი")}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={data.tables.length === 0}
              onClick={() =>
                setOrderModal({
                  tableId: data.tables.length === 1 ? data.tables[0].table.id : null,
                })
              }
              className="btn-lux-solid cursor-pointer px-3.5! py-1.5! text-[11px]! disabled:opacity-50"
            >
              {tx(locale, "+ New Order", "+ შეკვეთა")}
            </button>
            <StaffLangToggle />
            <span className="rounded-[6px] border border-champagne/25 bg-noir-2 px-3 py-1.5 text-xs text-champagne-light">
              {data.waiter.fullName}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-[11px] uppercase tracking-wider ${
                connected
                  ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                  : "border-red-400/35 bg-red-500/10 text-red-200"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-300" : "bg-red-300"}`}
              />
              {connected
                ? tx(locale, "Live", "ცოცხალი")
                : tx(locale, "Offline", "ოფლაინი")}
            </span>
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`cursor-pointer rounded-[6px] border px-3 py-1.5 text-[11px] uppercase tracking-wider ${
                soundEnabled
                  ? "border-champagne/50 bg-champagne/15 text-champagne-light"
                  : "border-ivory/20 text-ivory-dim"
              }`}
            >
              {tx(locale, "Sound", "ხმა")}{" "}
              {soundEnabled
                ? tx(locale, "On", "ჩართ.")
                : tx(locale, "Off", "გამორთ.")}
            </button>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void syncOverview(true)}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-1.5 text-[11px] uppercase tracking-wider text-ivory/85 hover:border-champagne disabled:opacity-50"
            >
              {isRefreshing
                ? tx(locale, "Syncing…", "განახლება…")
                : tx(locale, "Refresh", "განახლება")}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-1.5 text-[11px] uppercase tracking-wider text-red-200 hover:bg-red-500/15"
            >
              {tx(locale, "Sign Out", "გასვლა")}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {toast && (
          <div
            role="status"
            className={`fixed right-4 bottom-4 z-50 rounded-[6px] border px-4 py-3 text-sm shadow-2xl ${
              toast.type === "success"
                ? "border-emerald-400/45 bg-noir-2 text-emerald-200"
                : "border-red-400/45 bg-noir-2 text-red-200"
            }`}
          >
            {toast.message}
          </div>
        )}

        {(data.stats.ordersReadyToServe > 0 || openRequests.length > 0) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-amber-400/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            <span>
              {data.stats.ordersReadyToServe > 0
                ? tx(
                    locale,
                    `${data.stats.ordersReadyToServe} order(s) READY to serve`,
                    `${data.stats.ordersReadyToServe} შეკვეთა მზადაა მისატანად`
                  )
                : ""}
              {data.stats.ordersReadyToServe > 0 && openRequests.length > 0
                ? " · "
                : ""}
              {openRequests.length > 0
                ? tx(
                    locale,
                    `${openRequests.length} active table request(s)`,
                    `${openRequests.length} აქტიური მოთხოვნა`
                  )
                : ""}
            </span>
            <div className="flex gap-2">
              {data.stats.ordersReadyToServe > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("ready")}
                  className="cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-xs uppercase tracking-wider text-emerald-100"
                >
                  {tx(locale, "View Ready", "მზა შეკვეთები")}
                </button>
              )}
              {openRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("calls")}
                  className="cursor-pointer rounded-[6px] border border-amber-300/50 bg-amber-500/20 px-3 py-1 text-xs uppercase tracking-wider text-amber-100"
                >
                  {tx(locale, "View Calls", "გამოძახებები")}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statCards.map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() => setTab(card.targetTab)}
              className={`cursor-pointer rounded-[6px] border p-4 text-left transition-colors ${
                card.highlight === "red"
                  ? "border-red-400/50 bg-red-500/10"
                  : card.highlight === "amber"
                    ? "border-amber-400/50 bg-amber-500/10"
                    : card.highlight === "emerald"
                      ? "border-emerald-400/50 bg-emerald-500/10"
                      : "border-champagne/20 bg-noir-2 hover:border-champagne/50"
              }`}
            >
              <p className="text-[10px] uppercase tracking-[0.18em] text-ivory-dim">
                {card.label}
              </p>
              <p className="mt-2 font-serif text-3xl font-light text-ivory">
                {card.value}
              </p>
            </button>
          ))}
        </div>

        <div className="mt-6 flex gap-2 overflow-x-auto border-b border-champagne/15 pb-3">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-[6px] border px-4 py-2.5 text-xs uppercase tracking-[0.16em] transition-colors ${
                tab === item.key
                  ? "border-champagne bg-champagne text-noir"
                  : "border-champagne/20 bg-noir-2 text-ivory/80 hover:border-champagne/50"
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    tab === item.key
                      ? "bg-noir/20 text-noir"
                      : "bg-champagne/20 text-champagne-light"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* READY TO SERVE */}
        {tab === "ready" && (
          <section className="mt-6">
            {data.readyOrders.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="font-serif text-2xl font-light text-champagne-light">
                  {tx(locale, "All caught up", "ყველა შეკვეთა მიტანილია")}
                </p>
                <p className="mt-2 text-sm text-ivory-dim">
                  {tx(
                    locale,
                    "New orders marked READY by the kitchen will appear here automatically.",
                    "სამზარეულოდან მზა შეკვეთები აქ ავტომატურად გამოჩნდება."
                  )}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.readyOrders.map((order) => (
                  <article
                    key={order.id}
                    className="flex flex-col justify-between rounded-[6px] border border-emerald-400/50 bg-noir-2 p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.18em] text-emerald-300">
                            {order.orderType === "TAKEAWAY"
                              ? tx(locale, "Takeaway Pickup", "თან წასაღები")
                              : `${tx(locale, "Table", "მაგიდა")} ${order.tableCode}`}
                          </p>
                          <h2 className="mt-1 font-serif text-2xl text-ivory">
                            {order.orderNumber}
                          </h2>
                        </div>
                        <div className="text-right text-xs text-ivory-dim">
                          <p>
                            {tx(locale, "Ready", "მზადაა")}{" "}
                            {formatClock(order.readyAt)}
                          </p>
                          <p className="mt-0.5 font-medium text-amber-200">
                            {staffElapsedLabel(
                              locale,
                              order.readyAt ?? order.createdAt,
                              nowMs
                            )}
                          </p>
                        </div>
                      </div>

                      <ul className="mt-4 space-y-2 border-t border-champagne/15 pt-4 text-sm">
                        {order.items.map((it) => {
                          const vLabel = staffVariantName(locale, it);
                          return (
                            <li key={it.id} className="text-ivory/90">
                              <span className="font-medium text-champagne-light">
                                {formatQuantityLabel(it.quantity, it.pricingUnit, unit)}
                              </span>{" "}
                              {staffDishName(locale, it)}
                              {vLabel && (
                                <span className="text-ivory-dim">
                                  {" "}
                                  ({vLabel})
                                </span>
                              )}
                              {it.selectedModifiers.length > 0 && (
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

                      {order.notes && (
                        <p className="mt-3 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs italic text-amber-200">
                          {tx(locale, "Note", "შენიშვნა")}: {order.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busyKey === `serve-${order.id}`}
                      onClick={() => void handleServeOrder(order)}
                      className="btn-lux-solid mt-5 w-full cursor-pointer py-3.5! text-sm! disabled:opacity-50"
                    >
                      {busyKey === `serve-${order.id}`
                        ? tx(locale, "Marking…", "ინიშნება…")
                        : tx(locale, "MARK AS SERVED", "მიტანილია")}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TABLES */}
        {tab === "tables" && (
          <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.tables.map((summary) => {
              const style = TABLE_STATUS_STYLE[summary.status];
              return (
                <button
                  key={summary.table.id}
                  type="button"
                  onClick={() => {
                    setSelectedTableId(summary.table.id);
                    setNoteDraft(summary.table.internalNote ?? "");
                  }}
                  className={`flex cursor-pointer flex-col justify-between rounded-[6px] border p-5 text-left transition-colors hover:border-champagne ${style.card}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-2xl text-champagne-light">
                          {summary.table.code}
                        </h3>
                        <p className="text-xs text-ivory-dim">
                          {summary.table.name} · {summary.table.seats}{" "}
                          {tx(locale, "seats", "ადგილი")}
                        </p>
                      </div>
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[10px] uppercase tracking-wider ${style.badge}`}
                      >
                        {staffTableStatusLabel(locale, summary.status)}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-[4px] border border-champagne/10 bg-noir px-2.5 py-2">
                        <span className="block text-[10px] uppercase text-ivory-dim">
                          {tx(locale, "Active Orders", "აქტ. შეკვეთა")}
                        </span>
                        <span className="text-sm text-ivory">
                          {summary.activeOrderCount}
                        </span>
                      </div>
                      <div className="rounded-[4px] border border-champagne/10 bg-noir px-2.5 py-2">
                        <span className="block text-[10px] uppercase text-ivory-dim">
                          {tx(locale, "Unpaid Balance", "გადაუხდელი")}
                        </span>
                        <span className="text-sm text-champagne-light">
                          {summary.unpaidTotalGel} ₾
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-ivory-dim">
                    <span>
                      {summary.latestOrderStatus
                        ? `${tx(locale, "Latest", "ბოლო")}: ${staffOrderStatusLabel(locale, summary.latestOrderStatus)}`
                        : summary.todayReservation
                          ? `${tx(locale, "Res", "ჯავშ.")}: ${formatClock(summary.todayReservation.reservationDate)}`
                          : tx(locale, "No active orders", "შეკვეთა არ არის")}
                    </span>
                    <span className="text-champagne">
                      {tx(locale, "Details →", "დეტალები →")}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        )}

        {/* CALLS & BILLS */}
        {tab === "calls" && (
          <section className="mt-6 space-y-3">
            {openRequests.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="font-serif text-2xl font-light text-champagne-light">
                  {tx(
                    locale,
                    "No open waiter calls or bill requests",
                    "აქტიური გამოძახებები არ არის"
                  )}
                </p>
              </div>
            ) : (
              openRequests.map((req) => {
                const isMine = req.assignedWaiterId === data.waiter.id;
                const isOther =
                  req.status === "ACCEPTED" &&
                  req.assignedWaiterId &&
                  !isMine;
                return (
                  <div
                    key={req.id}
                    className={`flex flex-col justify-between gap-4 rounded-[6px] border p-5 sm:flex-row sm:items-center ${
                      req.type === "CALL_WAITER"
                        ? "border-amber-400/45 bg-noir-2"
                        : "border-red-400/45 bg-noir-2"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-serif text-2xl text-champagne-light">
                          {tx(locale, "Table", "მაგიდა")} {req.tableCode}
                        </span>
                        <span
                          className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                            req.type === "CALL_WAITER"
                              ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                              : "border-red-400/45 bg-red-500/15 text-red-200"
                          }`}
                        >
                          {staffRequestTypeLabel(locale, req.type)}
                        </span>
                        {req.status === "ACCEPTED" && (
                          <span className="rounded-[4px] border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200">
                            {tx(locale, "Accepted by", "მიიღო:")}{" "}
                            {req.assignedWaiterName}
                          </span>
                        )}
                      </div>
                      {req.note && (
                        <p className="text-sm italic text-ivory/85">
                          “{req.note}”
                        </p>
                      )}
                      <p className="text-xs text-ivory-dim">
                        {formatClock(req.createdAt)} ·{" "}
                        {staffElapsedLabel(locale, req.createdAt, nowMs)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openOrderModalForRequest(req)}
                        className={`${
                          req.type === "CALL_WAITER"
                            ? "btn-lux-solid"
                            : "btn-lux"
                        } cursor-pointer px-4! py-2.5! text-xs!`}
                      >
                        {tx(locale, "Take Order", "შეკვეთის მიღება")}
                      </button>
                      {req.status === "OPEN" && (
                        <button
                          type="button"
                          disabled={busyKey === `req-${req.id}-accept`}
                          onClick={() => void handleServiceRequest(req, "accept")}
                          className="btn-lux cursor-pointer px-4! py-2.5! disabled:opacity-50"
                        >
                          {tx(locale, "Accept Request", "მიღება")}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          Boolean(isOther) ||
                          busyKey === `req-${req.id}-resolve`
                        }
                        onClick={() => void handleServiceRequest(req, "resolve")}
                        className="cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs uppercase tracking-[0.16em] text-emerald-200 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {tx(locale, "Mark as Resolved", "დასრულება")}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* BILLING */}
        {tab === "billing" && (
          <section className="mt-6 space-y-5">
            {billingTables.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="font-serif text-2xl font-light text-champagne-light">
                  {tx(locale, "No unpaid table bills", "გადაუხდელი ანგარიშები არ არის")}
                </p>
                <p className="mt-2 text-sm text-ivory-dim">
                  {tx(
                    locale,
                    "Physical Cash and Card payments recorded at the table appear here.",
                    "მაგიდაზე ნაღდი ან ბარათით გადახდები აქ ფიქსირდება."
                  )}
                </p>
              </div>
            ) : (
              billingTables.map((summary) => {
                const method = payMethodByTable[summary.table.id] ?? "cash";
                return (
                  <div
                    key={summary.table.id}
                    className="rounded-[6px] border border-champagne/25 bg-noir-2 p-5 sm:p-6"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-champagne/15 pb-4 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="font-serif text-2xl text-champagne-light">
                          {tx(locale, "Table", "მაგიდა")} {summary.table.code} ·{" "}
                          {summary.table.name}
                        </h3>
                        <p className="text-xs text-ivory-dim">
                          {summary.unpaidOrderCount}{" "}
                          {tx(locale, "unpaid order(s)", "გადაუხდელი შეკვეთა")} ·{" "}
                          {tx(locale, "Subtotal", "ჯამი")}{" "}
                          {summary.unpaidSubtotalGel} ₾ ·{" "}
                          {tx(locale, "Service", "მომსახ.")}{" "}
                          {summary.unpaidServiceChargeGel} ₾
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-serif text-2xl text-ivory">
                          {summary.unpaidTotalGel} ₾
                        </span>
                        <select
                          value={method}
                          onChange={(e) =>
                            setPayMethodByTable((prev) => ({
                              ...prev,
                              [summary.table.id]:
                                e.target.value === "card" ? "card" : "cash",
                            }))
                          }
                          className="rounded-[6px] border border-champagne/30 bg-noir px-3 py-2 text-xs uppercase tracking-wider text-ivory"
                        >
                          <option value="cash">
                            {tx(locale, "Cash", "ნაღდი")}
                          </option>
                          <option value="card">
                            {tx(locale, "Card", "ბარათი")}
                          </option>
                        </select>
                        <button
                          type="button"
                          disabled={busyKey === `close-tab-${summary.table.id}`}
                          onClick={() => void handleCloseTableTab(summary, method)}
                          className="btn-lux-solid cursor-pointer px-4! py-2.5! disabled:opacity-50"
                        >
                          {tx(locale, "Close Table Tab", "მაგიდის დახურვა")}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-champagne/10">
                      {summary.unpaidOrders.map((order) => (
                        <div
                          key={order.id}
                          className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                        >
                          <div className="text-sm">
                            <span className="font-medium text-champagne-light">
                              {order.orderNumber}
                            </span>{" "}
                            <span className="text-xs text-ivory-dim">
                              ({staffOrderStatusLabel(locale, order.status)}) ·{" "}
                              {formatClock(order.createdAt)}
                            </span>
                            <p className="text-xs text-ivory/75">
                              {order.items
                                .map(
                                  (i) =>
                                    `${formatQuantityLabel(i.quantity, i.pricingUnit, unit)} ${staffDishName(locale, i)}`
                                )
                                .join(", ")}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-ivory">
                              {order.totalGel} ₾
                            </span>
                            <button
                              type="button"
                              disabled={busyKey === `pay-order-${order.id}`}
                              onClick={() => void handlePayOrder(order, "cash")}
                              className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light hover:bg-champagne/15 disabled:opacity-50"
                            >
                              {tx(locale, "Paid Cash", "ნაღდი")}
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `pay-order-${order.id}`}
                              onClick={() => void handlePayOrder(order, "card")}
                              className="cursor-pointer rounded-[6px] border border-sky-400/40 px-3 py-1.5 text-[11px] uppercase tracking-wider text-sky-200 hover:bg-sky-500/15 disabled:opacity-50"
                            >
                              {tx(locale, "Paid Card", "ბარათი")}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* RESERVATIONS */}
        {tab === "reservations" && (
          <section className="mt-6 space-y-6">
            <div>
              <h2 className="mb-3 text-xs uppercase tracking-[0.2em] text-champagne">
                {tx(locale, "Today", "დღეს")} ({todayReservations.length})
              </h2>
              {todayReservations.length === 0 ? (
                <p className="rounded-[6px] border border-champagne/15 bg-noir-2 p-6 text-sm text-ivory-dim">
                  {tx(locale, "No reservations for today.", "დღეისთვის ჯავშნები არ არის.")}
                </p>
              ) : (
                <div className="space-y-3">
                  {todayReservations.map(renderReservationCard)}
                </div>
              )}
            </div>

            {upcomingReservations.length > 0 && (
              <div>
                <h2 className="mb-3 text-xs uppercase tracking-[0.2em] text-champagne">
                  {tx(locale, "Upcoming", "მომავალი")} ({upcomingReservations.length})
                </h2>
                <div className="space-y-3">
                  {upcomingReservations.map(renderReservationCard)}
                </div>
              </div>
            )}
          </section>
        )}

        {/* MY ACTIVITY */}
        {tab === "activity" && (
          <section className="mt-6">
            {data.activity.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="text-sm text-ivory-dim">
                  {tx(
                    locale,
                    "Your served orders, accepted/resolved requests, payments, and table updates will be logged here.",
                    "თქვენი მიტანილი შეკვეთები, გამოძახებები, გადახდები და ცვლილებები აქ აისახება."
                  )}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-champagne/10 rounded-[6px] border border-champagne/20 bg-noir-2">
                {data.activity.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-[4px] border border-champagne/30 bg-champagne/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-champagne-light">
                          {staffActionTypeLabel(locale, item.actionType)}
                        </span>
                        {item.tableCode && (
                          <span className="text-xs text-ivory/85">
                            {tx(locale, "Table", "მაგიდა")} {item.tableCode}
                          </span>
                        )}
                        {item.reference && (
                          <span className="text-xs text-ivory-dim">
                            {item.reference}
                          </span>
                        )}
                      </div>
                      {item.details && (
                        <p className="mt-1 text-xs text-ivory/75">
                          {item.details}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-ivory-dim">
                      {formatDateTime(item.createdAt, locale)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* TABLE DETAILS MODAL */}
      {selectedTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTableId(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-champagne/15 pb-4">
              <div>
                <p className="eyebrow">
                  {staffTableStatusLabel(locale, selectedTable.status)}
                </p>
                <h2 className="mt-1 font-serif text-3xl text-champagne-light">
                  {tx(locale, "Table", "მაგიდა")} {selectedTable.table.code} ·{" "}
                  {selectedTable.table.name}
                </h2>
                <p className="text-xs text-ivory-dim">
                  {selectedTable.table.seats} {tx(locale, "seats", "ადგილი")}
                  {selectedTable.guestLabel
                    ? ` · ${tx(locale, "Guest", "სტუმარი")}: ${selectedTable.guestLabel}`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const tableId = selectedTable.table.id;
                    const guestName = selectedTable.guestLabel;
                    const sourceRequest =
                      selectedTable.openRequests.find(
                        (r) => r.type === "CALL_WAITER"
                      ) ?? null;
                    setSelectedTableId(null);
                    setOrderModal({ tableId, guestName, sourceRequest });
                  }}
                  className="btn-lux-solid cursor-pointer px-3.5! py-1.5! text-xs!"
                >
                  {tx(locale, "+ Take Order", "+ შეკვეთის მიღება")}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTableId(null)}
                  className="cursor-pointer rounded-[6px] border border-ivory/25 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/80 hover:border-ivory"
                >
                  {tx(locale, "Close", "დახურვა")}
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <h3 className="text-xs uppercase tracking-[0.18em] text-champagne">
                {tx(locale, "Active & Unpaid Orders", "აქტიური და გადაუხდელი შეკვეთები")} (
                {selectedTable.unpaidOrders.length})
              </h3>
              {selectedTable.unpaidOrders.length === 0 ? (
                <p className="text-sm text-ivory-dim">
                  {tx(
                    locale,
                    "No unpaid orders at this table.",
                    "ამ მაგიდაზე გადაუხდელი შეკვეთები არ არის."
                  )}
                </p>
              ) : (
                selectedTable.unpaidOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-[6px] border border-champagne/15 bg-noir p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-champagne-light">
                          {order.orderNumber}
                        </span>{" "}
                        <span className="text-xs text-ivory-dim">
                          · {staffOrderStatusLabel(locale, order.status)} ·{" "}
                          {staffOrderStatusLabel(locale, order.paymentStatus)}
                        </span>
                      </div>
                      <span className="text-sm text-ivory">{order.totalGel} ₾</span>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-ivory/85">
                      {order.items.map((it) => {
                        const vLabel = staffVariantName(locale, it);
                        return (
                          <li key={it.id} className="flex justify-between gap-2">
                            <span>
                              {formatQuantityLabel(it.quantity, it.pricingUnit, unit)}{" "}
                              {staffDishName(locale, it)}
                              {vLabel ? ` (${vLabel})` : ""}
                            </span>
                            <span className="text-ivory-dim">
                              {formatPrice(Number(it.unitPriceGel) * it.quantity)} ₾
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {order.notes && (
                      <p className="mt-2 text-xs italic text-amber-200/90">
                        {tx(locale, "Note", "შენიშვნა")}: {order.notes}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {order.status === "READY" && (
                        <button
                          type="button"
                          disabled={busyKey === `serve-${order.id}`}
                          onClick={() => void handleServeOrder(order)}
                          className="btn-lux-solid cursor-pointer px-3! py-1.5! text-[11px]!"
                        >
                          {tx(locale, "Mark Served", "მიტანილია")}
                        </button>
                      )}
                      {order.paymentStatus === "UNPAID" && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `pay-order-${order.id}`}
                            onClick={() => void handlePayOrder(order, "cash")}
                            className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light disabled:opacity-50"
                          >
                            {tx(locale, "Pay Cash", "ნაღდი")}
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `pay-order-${order.id}`}
                            onClick={() => void handlePayOrder(order, "card")}
                            className="cursor-pointer rounded-[6px] border border-sky-400/40 px-3 py-1.5 text-[11px] uppercase tracking-wider text-sky-200 disabled:opacity-50"
                          >
                            {tx(locale, "Pay Card", "ბარათი")}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}

              {selectedTable.unpaidOrderCount > 0 && (
                <div className="rounded-[6px] border border-champagne/25 bg-noir p-4 text-sm">
                  <div className="flex justify-between text-ivory-dim">
                    <span>{tx(locale, "Subtotal", "ჯამი")}</span>
                    <span>{selectedTable.unpaidSubtotalGel} ₾</span>
                  </div>
                  <div className="mt-1 flex justify-between text-ivory-dim">
                    <span>{tx(locale, "Service Charge", "მომსახურების პროცენტი")}</span>
                    <span>{selectedTable.unpaidServiceChargeGel} ₾</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-champagne/15 pt-2 text-base text-champagne-light">
                    <span>{tx(locale, "Total Unpaid", "სულ გადასახდელი")}</span>
                    <span>{selectedTable.unpaidTotalGel} ₾</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyKey === `close-tab-${selectedTable.table.id}`}
                      onClick={() =>
                        void handleCloseTableTab(selectedTable, "cash")
                      }
                      className="btn-lux-solid flex-1 cursor-pointer py-2.5! text-xs! disabled:opacity-50"
                    >
                      {tx(locale, "Close Tab (Cash)", "დახურვა (ნაღდი)")}
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `close-tab-${selectedTable.table.id}`}
                      onClick={() =>
                        void handleCloseTableTab(selectedTable, "card")
                      }
                      className="btn-lux flex-1 cursor-pointer py-2.5! text-xs! disabled:opacity-50"
                    >
                      {tx(locale, "Close Tab (Card)", "დახურვა (ბარათი)")}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 border-t border-champagne/15 pt-4">
              <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                {tx(locale, "Internal Table Note", "მაგიდის შიდა შენიშვნა")}
              </label>
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder={tx(
                  locale,
                  "e.g., Birthday dessert requested after mains…",
                  "მაგ., სადღესასწაულო დესერტი ძირითადის შემდეგ…"
                )}
                className="w-full rounded-[6px] border border-champagne/25 bg-noir px-3 py-2 text-sm text-ivory outline-none focus:border-champagne"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  disabled={busyKey === `note-${selectedTable.table.id}`}
                  onClick={() => void handleSaveTableNote(selectedTable.table.id)}
                  className="btn-lux cursor-pointer px-4! py-2! text-xs! disabled:opacity-50"
                >
                  {busyKey === `note-${selectedTable.table.id}`
                    ? tx(locale, "Saving…", "ინახება…")
                    : tx(locale, "Save Note", "შენიშვნის შენახვა")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {orderModal && (
        <WaiterOrderModal
          tables={data.tables}
          currentWaiterId={data.waiter.id}
          initialTableId={orderModal.tableId}
          initialGuestName={orderModal.guestName}
          sourceRequest={orderModal.sourceRequest}
          onClose={handleCloseOrderModal}
          onUnauthorized={handleUnauthorized}
          onOrderCreated={async (order, resolvedRequest) => {
            setOrderModal(null);
            showToast(
              "success",
              resolvedRequest
                ? tx(
                    locale,
                    `Order ${order.orderNumber} sent for Table ${order.tableCode} (call resolved).`,
                    `შეკვეთა ${order.orderNumber} გაიგზავნა (მაგიდა ${order.tableCode}, გამოძახება დასრულდა).`
                  )
                : tx(
                    locale,
                    `Order ${order.orderNumber} sent for Table ${order.tableCode}.`,
                    `შეკვეთა ${order.orderNumber} გაიგზავნა (მაგიდა ${order.tableCode}).`
                  )
            );
            etagRef.current = null;
            await syncOverview(true);
          }}
        />
      )}
    </div>
  );
}
