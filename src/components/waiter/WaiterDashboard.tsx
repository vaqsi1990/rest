"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatPrice, formatQuantityLabel } from "@/lib/menu-helpers";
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

const TABLE_STATUS_META: Record<
  WaiterTableStatus,
  { label: string; badge: string; card: string }
> = {
  AVAILABLE: {
    label: "Available",
    badge: "border-ivory/20 bg-white/5 text-ivory/70",
    card: "border-champagne/18 bg-noir-2/80",
  },
  OCCUPIED: {
    label: "Occupied",
    badge: "border-sky-400/40 bg-sky-500/15 text-sky-200",
    card: "border-sky-400/35 bg-noir-2",
  },
  RESERVED: {
    label: "Reserved",
    badge: "border-champagne/50 bg-champagne/15 text-champagne-light",
    card: "border-champagne/40 bg-noir-2",
  },
  NEEDS_ATTENTION: {
    label: "Needs Attention",
    badge: "border-amber-400/60 bg-amber-500/20 text-amber-200",
    card: "border-amber-400/55 bg-amber-500/5",
  },
  BILL_REQUESTED: {
    label: "Bill Requested",
    badge: "border-red-400/60 bg-red-500/20 text-red-200",
    card: "border-red-400/55 bg-red-500/5",
  },
};

const REQUEST_LABELS: Record<string, string> = {
  CALL_WAITER: "Waiter Called",
  REQUEST_BILL_CASH: "Bill Requested (Cash)",
  REQUEST_BILL_CARD: "Bill Requested (Card)",
};

const ACTION_LABELS: Record<string, string> = {
  ORDER_SERVED: "Order Served",
  REQUEST_ACCEPTED: "Request Accepted",
  REQUEST_RESOLVED: "Request Resolved",
  PAYMENT_RECORDED: "Payment Recorded",
  TABLE_CLOSED: "Table Closed",
  RESERVATION_SEATED: "Guests Seated",
  RESERVATION_COMPLETED: "Reservation Completed",
  TABLE_NOTE_UPDATED: "Table Note Updated",
};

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
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function elapsedLabel(iso: string | null, nowMs: number): string {
  if (!iso) return "—";
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "—";
  const mins = Math.max(0, Math.floor((nowMs - ms) / 60000));
  return mins === 0 ? "Just now" : `${mins}m ago`;
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    !Number.isNaN(d.getTime()) &&
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function WaiterDashboard({
  restaurantName,
  initialData,
}: {
  restaurantName: string;
  initialData: WaiterOverviewPayload;
}) {
  const router = useRouter();
  const [data, setData] = useState<WaiterOverviewPayload>(initialData);
  const [tab, setTab] = useState<TabKey>("ready");
  const [connected, setConnected] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Table details modal state
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [payMethodByTable, setPayMethodByTable] = useState<
    Record<number, "cash" | "card">
  >({});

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

  const billingTables = useMemo(
    () => data.tables.filter((s) => s.unpaidOrderCount > 0),
    [data.tables]
  );

  const openRequests = useMemo(
    () => data.serviceRequests.filter((r) => r.status !== "RESOLVED"),
    [data.serviceRequests]
  );

  const todayReservations = useMemo(
    () => data.reservations.filter((r) => isToday(r.reservationDate)),
    [data.reservations]
  );

  const upcomingReservations = useMemo(
    () => data.reservations.filter((r) => !isToday(r.reservationDate)),
    [data.reservations]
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
        showToast("error", body?.message ?? "Order was already served.");
        await syncOverview(true);
        return;
      }
      if (!res.ok) {
        showToast("error", body?.message ?? "Could not mark order as served.");
        return;
      }
      showToast(
        "success",
        `Order ${order.orderNumber} (Table ${order.tableCode}) marked as SERVED.`
      );
      etagRef.current = null;
      await syncOverview(true);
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
        showToast("error", body?.message ?? "Could not update request.");
        await syncOverview(true);
        return;
      }
      showToast(
        "success",
        action === "accept"
          ? `Accepted request for Table ${req.tableCode}.`
          : `Resolved request for Table ${req.tableCode}.`
      );
      etagRef.current = null;
      await syncOverview(true);
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePayOrder(
    order: TableOrderRecord,
    paymentMethod: "cash" | "card"
  ) {
    if (
      !window.confirm(
        `Confirm physical ${paymentMethod.toUpperCase()} payment of ${order.totalGel} ₾ for order ${order.orderNumber} (Table ${order.tableCode})?`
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
        showToast("error", body?.message ?? "Could not record payment.");
        await syncOverview(true);
        return;
      }
      showToast(
        "success",
        `Recorded ${paymentMethod.toUpperCase()} payment (${order.totalGel} ₾).`
      );
      etagRef.current = null;
      await syncOverview(true);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCloseTableTab(
    summary: WaiterTableSummary,
    paymentMethod: "cash" | "card"
  ) {
    if (
      !window.confirm(
        `Close Table ${summary.table.code} tab? Mark all ${summary.unpaidOrderCount} unpaid order(s) totaling ${summary.unpaidTotalGel} ₾ as PAID (${paymentMethod.toUpperCase()})?`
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
        showToast("error", body?.message ?? "Could not close table tab.");
        await syncOverview(true);
        return;
      }
      showToast(
        "success",
        `Table ${summary.table.code} closed · ${body?.totalGel ?? summary.unpaidTotalGel} ₾ (${paymentMethod.toUpperCase()}).`
      );
      etagRef.current = null;
      await syncOverview(true);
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
        showToast("error", "Could not save table note.");
        return;
      }
      showToast("success", "Table note saved.");
      etagRef.current = null;
      await syncOverview(true);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReservationAction(
    r: ReservationRecord,
    status: "seated" | "completed"
  ) {
    if (
      !window.confirm(
        `Mark ${r.guestName}'s reservation (${r.guests} guests) as ${status.toUpperCase()}?`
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
        showToast("error", body?.message ?? "Could not update reservation.");
        return;
      }
      showToast("success", `${r.guestName} marked as ${status}.`);
      etagRef.current = null;
      await syncOverview(true);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/waiter/logout", { method: "POST" });
    router.refresh();
  }

  const statCards: {
    label: string;
    value: string | number;
    targetTab: TabKey;
    highlight?: "amber" | "emerald" | "red";
  }[] = [
    {
      label: "Active Tables",
      value: `${data.stats.totalActiveTables}/${data.stats.totalTables}`,
      targetTab: "tables",
    },
    {
      label: "Needs Attention",
      value: data.stats.tablesRequiringAttention,
      targetTab: "tables",
      highlight: data.stats.tablesRequiringAttention > 0 ? "amber" : undefined,
    },
    {
      label: "Ready to Serve",
      value: data.stats.ordersReadyToServe,
      targetTab: "ready",
      highlight: data.stats.ordersReadyToServe > 0 ? "emerald" : undefined,
    },
    {
      label: "Open Waiter Calls",
      value: data.stats.openWaiterCalls,
      targetTab: "calls",
      highlight: data.stats.openWaiterCalls > 0 ? "amber" : undefined,
    },
    {
      label: "Pending Bills",
      value: data.stats.pendingBillRequests,
      targetTab: "calls",
      highlight: data.stats.pendingBillRequests > 0 ? "red" : undefined,
    },
    {
      label: "Awaiting Seating",
      value: data.stats.reservationsAwaitingSeating,
      targetTab: "reservations",
    },
  ];

  const tabs: { key: TabKey; label: string; count?: number }[] = [
    {
      key: "ready",
      label: "Ready to Serve",
      count: data.stats.ordersReadyToServe || undefined,
    },
    { key: "tables", label: "Tables", count: data.stats.totalTables },
    {
      key: "calls",
      label: "Calls & Bills",
      count: openRequests.length || undefined,
    },
    {
      key: "billing",
      label: "Billing",
      count: billingTables.length || undefined,
    },
    {
      key: "reservations",
      label: "Reservations",
      count: data.stats.reservationsAwaitingSeating || undefined,
    },
    { key: "activity", label: "My Activity" },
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
              {r.status}
            </span>
            {r.tableNumber && (
              <span className="rounded-[4px] border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200">
                Table {r.tableNumber}
              </span>
            )}
          </div>
          <p className="text-sm text-ivory/80">
            {formatDateTime(r.reservationDate)} · {r.guests} guest(s) ·{" "}
            <a
              href={`tel:${r.phone}`}
              className="text-champagne-light underline decoration-champagne/40"
            >
              {r.phone}
            </a>
          </p>
          {r.notes && (
            <p className="text-xs italic text-amber-200/90">Note: {r.notes}</p>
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
              Mark Seated
            </button>
          )}
          {(r.status === "confirmed" || r.status === "seated") && (
            <button
              type="button"
              disabled={busyKey === `res-${r.id}-completed`}
              onClick={() => void handleReservationAction(r, "completed")}
              className="cursor-pointer rounded-[6px] border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-xs uppercase tracking-[0.16em] text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              Complete
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-noir text-ivory">
      {/* Sticky header */}
      <header className="sticky top-0 z-40 border-b border-champagne/15 bg-noir/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <p className="eyebrow">{restaurantName}</p>
            <h1 className="font-serif text-2xl font-light tracking-[0.12em] text-ivory sm:text-3xl">
              Waiter Dashboard
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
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
              {connected ? "Live" : "Offline"}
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
              Sound {soundEnabled ? "On" : "Off"}
            </button>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void syncOverview(true)}
              className="cursor-pointer rounded-[6px] border border-champagne/25 px-3 py-1.5 text-[11px] uppercase tracking-wider text-ivory/85 hover:border-champagne disabled:opacity-50"
            >
              {isRefreshing ? "Syncing…" : "Refresh"}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="cursor-pointer rounded-[6px] border border-red-400/30 px-3 py-1.5 text-[11px] uppercase tracking-wider text-red-200 hover:bg-red-500/15"
            >
              Sign Out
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

        {/* Urgent banner */}
        {(data.stats.ordersReadyToServe > 0 || openRequests.length > 0) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-amber-400/50 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            <span>
              {data.stats.ordersReadyToServe > 0
                ? `${data.stats.ordersReadyToServe} order(s) READY to serve`
                : ""}
              {data.stats.ordersReadyToServe > 0 && openRequests.length > 0
                ? " · "
                : ""}
              {openRequests.length > 0
                ? `${openRequests.length} active table request(s)`
                : ""}
            </span>
            <div className="flex gap-2">
              {data.stats.ordersReadyToServe > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("ready")}
                  className="cursor-pointer rounded-[6px] border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-xs uppercase tracking-wider text-emerald-100"
                >
                  View Ready
                </button>
              )}
              {openRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("calls")}
                  className="cursor-pointer rounded-[6px] border border-amber-300/50 bg-amber-500/20 px-3 py-1 text-xs uppercase tracking-wider text-amber-100"
                >
                  View Calls
                </button>
              )}
            </div>
          </div>
        )}

        {/* Overview cards */}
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

        {/* Navigation tabs */}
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

        {/* ------------------------------ READY TO SERVE ------------------------------ */}
        {tab === "ready" && (
          <section className="mt-6">
            {data.readyOrders.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="font-serif text-2xl font-light text-champagne-light">
                  All caught up
                </p>
                <p className="mt-2 text-sm text-ivory-dim">
                  New orders marked READY by the kitchen will appear here
                  automatically.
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
                              ? "Takeaway Pickup"
                              : `Table ${order.tableCode}`}
                          </p>
                          <h2 className="mt-1 font-serif text-2xl text-ivory">
                            {order.orderNumber}
                          </h2>
                        </div>
                        <div className="text-right text-xs text-ivory-dim">
                          <p>Ready {formatClock(order.readyAt)}</p>
                          <p className="mt-0.5 font-medium text-amber-200">
                            {elapsedLabel(order.readyAt ?? order.createdAt, nowMs)}
                          </p>
                        </div>
                      </div>

                      <ul className="mt-4 space-y-2 border-t border-champagne/15 pt-4 text-sm">
                        {order.items.map((it) => (
                          <li key={it.id} className="text-ivory/90">
                            <span className="font-medium text-champagne-light">
                              {formatQuantityLabel(it.quantity, it.pricingUnit, "pcs")}
                            </span>{" "}
                            {it.itemNameEn}
                            {it.variantLabelEn && (
                              <span className="text-ivory-dim">
                                {" "}
                                ({it.variantLabelEn})
                              </span>
                            )}
                            {it.selectedModifiers.length > 0 && (
                              <p className="pl-4 text-xs text-ivory-dim">
                                +{" "}
                                {it.selectedModifiers
                                  .map((m) => m.labelEn)
                                  .join(", ")}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>

                      {order.notes && (
                        <p className="mt-3 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs italic text-amber-200">
                          Note: {order.notes}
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
                        ? "Marking…"
                        : "MARK AS SERVED"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ---------------------------------- TABLES ---------------------------------- */}
        {tab === "tables" && (
          <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.tables.map((summary) => {
              const meta = TABLE_STATUS_META[summary.status];
              return (
                <button
                  key={summary.table.id}
                  type="button"
                  onClick={() => {
                    setSelectedTableId(summary.table.id);
                    setNoteDraft(summary.table.internalNote ?? "");
                  }}
                  className={`flex cursor-pointer flex-col justify-between rounded-[6px] border p-5 text-left transition-colors hover:border-champagne ${meta.card}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-2xl text-champagne-light">
                          {summary.table.code}
                        </h3>
                        <p className="text-xs text-ivory-dim">
                          {summary.table.name} · {summary.table.seats} seats
                        </p>
                      </div>
                      <span
                        className={`rounded-[4px] border px-2 py-0.5 text-[10px] uppercase tracking-wider ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-[4px] border border-champagne/10 bg-noir px-2.5 py-2">
                        <span className="block text-[10px] uppercase text-ivory-dim">
                          Active Orders
                        </span>
                        <span className="text-sm text-ivory">
                          {summary.activeOrderCount}
                        </span>
                      </div>
                      <div className="rounded-[4px] border border-champagne/10 bg-noir px-2.5 py-2">
                        <span className="block text-[10px] uppercase text-ivory-dim">
                          Unpaid Balance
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
                        ? `Latest: ${summary.latestOrderStatus}`
                        : summary.todayReservation
                          ? `Res: ${formatClock(summary.todayReservation.reservationDate)}`
                          : "No active orders"}
                    </span>
                    <span className="text-champagne">Details →</span>
                  </div>
                </button>
              );
            })}
          </section>
        )}

        {/* ------------------------------ CALLS & BILLS ------------------------------ */}
        {tab === "calls" && (
          <section className="mt-6 space-y-3">
            {openRequests.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="font-serif text-2xl font-light text-champagne-light">
                  No open waiter calls or bill requests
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
                          Table {req.tableCode}
                        </span>
                        <span
                          className={`rounded-[4px] border px-2 py-0.5 text-[11px] uppercase tracking-wider ${
                            req.type === "CALL_WAITER"
                              ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                              : "border-red-400/45 bg-red-500/15 text-red-200"
                          }`}
                        >
                          {REQUEST_LABELS[req.type] ?? req.type}
                        </span>
                        {req.status === "ACCEPTED" && (
                          <span className="rounded-[4px] border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200">
                            Accepted by {req.assignedWaiterName}
                          </span>
                        )}
                      </div>
                      {req.note && (
                        <p className="text-sm italic text-ivory/85">
                          “{req.note}”
                        </p>
                      )}
                      <p className="text-xs text-ivory-dim">
                        Created {formatClock(req.createdAt)} ·{" "}
                        {elapsedLabel(req.createdAt, nowMs)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {req.status === "OPEN" && (
                        <button
                          type="button"
                          disabled={busyKey === `req-${req.id}-accept`}
                          onClick={() => void handleServiceRequest(req, "accept")}
                          className="btn-lux cursor-pointer px-4! py-2.5! disabled:opacity-50"
                        >
                          Accept Request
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
                        Mark as Resolved
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* --------------------------------- BILLING --------------------------------- */}
        {tab === "billing" && (
          <section className="mt-6 space-y-5">
            {billingTables.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="font-serif text-2xl font-light text-champagne-light">
                  No unpaid table bills
                </p>
                <p className="mt-2 text-sm text-ivory-dim">
                  Physical Cash and Card payments recorded at the table appear
                  here.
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
                          Table {summary.table.code} · {summary.table.name}
                        </h3>
                        <p className="text-xs text-ivory-dim">
                          {summary.unpaidOrderCount} unpaid order(s) · Subtotal{" "}
                          {summary.unpaidSubtotalGel} ₾ · Service{" "}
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
                          <option value="cash">Cash</option>
                          <option value="card">Card</option>
                        </select>
                        <button
                          type="button"
                          disabled={busyKey === `close-tab-${summary.table.id}`}
                          onClick={() => void handleCloseTableTab(summary, method)}
                          className="btn-lux-solid cursor-pointer px-4! py-2.5! disabled:opacity-50"
                        >
                          Close Table Tab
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
                              ({order.status}) · {formatClock(order.createdAt)}
                            </span>
                            <p className="text-xs text-ivory/75">
                              {order.items
                                .map(
                                  (i) =>
                                    `${formatQuantityLabel(i.quantity, i.pricingUnit, "pcs")} ${i.itemNameEn}`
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
                              Paid Cash
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `pay-order-${order.id}`}
                              onClick={() => void handlePayOrder(order, "card")}
                              className="cursor-pointer rounded-[6px] border border-sky-400/40 px-3 py-1.5 text-[11px] uppercase tracking-wider text-sky-200 hover:bg-sky-500/15 disabled:opacity-50"
                            >
                              Paid Card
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

        {/* ------------------------------ RESERVATIONS ------------------------------ */}
        {tab === "reservations" && (
          <section className="mt-6 space-y-6">
            <div>
              <h2 className="mb-3 text-xs uppercase tracking-[0.2em] text-champagne">
                Today ({todayReservations.length})
              </h2>
              {todayReservations.length === 0 ? (
                <p className="rounded-[6px] border border-champagne/15 bg-noir-2 p-6 text-sm text-ivory-dim">
                  No reservations for today.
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
                  Upcoming ({upcomingReservations.length})
                </h2>
                <div className="space-y-3">
                  {upcomingReservations.map(renderReservationCard)}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ------------------------------- MY ACTIVITY ------------------------------- */}
        {tab === "activity" && (
          <section className="mt-6">
            {data.activity.length === 0 ? (
              <div className="rounded-[6px] border border-champagne/15 bg-noir-2 p-10 text-center">
                <p className="text-sm text-ivory-dim">
                  Your served orders, accepted/resolved requests, payments, and
                  table updates will be logged here.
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
                          {ACTION_LABELS[item.actionType] ?? item.actionType}
                        </span>
                        {item.tableCode && (
                          <span className="text-xs text-ivory/85">
                            Table {item.tableCode}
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
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* --------------------------- TABLE DETAILS MODAL --------------------------- */}
      {selectedTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-noir/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[6px] border border-champagne/30 bg-noir-2 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-champagne/15 pb-4">
              <div>
                <p className="eyebrow">{TABLE_STATUS_META[selectedTable.status].label}</p>
                <h2 className="mt-1 font-serif text-3xl text-champagne-light">
                  Table {selectedTable.table.code} · {selectedTable.table.name}
                </h2>
                <p className="text-xs text-ivory-dim">
                  {selectedTable.table.seats} seats
                  {selectedTable.guestLabel
                    ? ` · Guest: ${selectedTable.guestLabel}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTableId(null)}
                className="cursor-pointer rounded-[6px] border border-ivory/25 px-3 py-1.5 text-xs uppercase tracking-wider text-ivory/80 hover:border-ivory"
              >
                Close
              </button>
            </div>

            {/* Active & unpaid orders */}
            <div className="mt-5 space-y-3">
              <h3 className="text-xs uppercase tracking-[0.18em] text-champagne">
                Active & Unpaid Orders ({selectedTable.unpaidOrders.length})
              </h3>
              {selectedTable.unpaidOrders.length === 0 ? (
                <p className="text-sm text-ivory-dim">
                  No unpaid orders at this table.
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
                          · {order.status} · {order.paymentStatus}
                        </span>
                      </div>
                      <span className="text-sm text-ivory">{order.totalGel} ₾</span>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-ivory/85">
                      {order.items.map((it) => (
                        <li key={it.id} className="flex justify-between gap-2">
                          <span>
                            {formatQuantityLabel(it.quantity, it.pricingUnit, "pcs")}{" "}
                            {it.itemNameEn}
                            {it.variantLabelEn ? ` (${it.variantLabelEn})` : ""}
                          </span>
                          <span className="text-ivory-dim">
                            {formatPrice(Number(it.unitPriceGel) * it.quantity)} ₾
                          </span>
                        </li>
                      ))}
                    </ul>
                    {order.notes && (
                      <p className="mt-2 text-xs italic text-amber-200/90">
                        Note: {order.notes}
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
                          Mark Served
                        </button>
                      )}
                      {order.paymentStatus === "UNPAID" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handlePayOrder(order, "cash")}
                            className="cursor-pointer rounded-[6px] border border-champagne/30 px-3 py-1.5 text-[11px] uppercase tracking-wider text-champagne-light"
                          >
                            Pay Cash
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePayOrder(order, "card")}
                            className="cursor-pointer rounded-[6px] border border-sky-400/40 px-3 py-1.5 text-[11px] uppercase tracking-wider text-sky-200"
                          >
                            Pay Card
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
                    <span>Subtotal</span>
                    <span>{selectedTable.unpaidSubtotalGel} ₾</span>
                  </div>
                  <div className="mt-1 flex justify-between text-ivory-dim">
                    <span>Service Charge</span>
                    <span>{selectedTable.unpaidServiceChargeGel} ₾</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-champagne/15 pt-2 text-base text-champagne-light">
                    <span>Total Unpaid</span>
                    <span>{selectedTable.unpaidTotalGel} ₾</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCloseTableTab(selectedTable, "cash")
                      }
                      className="btn-lux-solid flex-1 cursor-pointer py-2.5! text-xs!"
                    >
                      Close Tab (Cash)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCloseTableTab(selectedTable, "card")
                      }
                      className="btn-lux flex-1 cursor-pointer py-2.5! text-xs!"
                    >
                      Close Tab (Card)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Internal table note */}
            <div className="mt-5 border-t border-champagne/15 pt-4">
              <label className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-champagne">
                Internal Table Note
              </label>
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="e.g., Birthday dessert requested after mains…"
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
                    ? "Saving…"
                    : "Save Note"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
