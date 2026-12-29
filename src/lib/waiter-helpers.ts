import { getRestaurantDateYMD, parseRestaurantLocalDateMs } from "./menu-helpers";
import type { OrderStatus } from "./order-workflow";
import type {
  ReservationRecord,
  ServiceRequestRecord,
  TableOrderRecord,
  TableRecord,
} from "./store";

export type WaiterTableStatus =
  | "AVAILABLE"
  | "OCCUPIED"
  | "RESERVED"
  | "NEEDS_ATTENTION"
  | "BILL_REQUESTED";

export type WaiterTableRecord = Omit<TableRecord, "qrToken" | "tablePin"> & {
  hasPin: boolean;
};

export function sanitizeTableForWaiter(table: TableRecord): WaiterTableRecord {
  const { qrToken: _qr, tablePin, ...rest } = table;
  void _qr;
  return {
    ...rest,
    hasPin: Boolean(tablePin),
  };
}

export type WaiterTableSummary = {
  table: WaiterTableRecord;
  status: WaiterTableStatus;
  activeOrderCount: number;
  readyOrderCount: number;
  unpaidOrderCount: number;
  unpaidSubtotalGel: string;
  unpaidServiceChargeGel: string;
  unpaidTotalGel: string;
  latestOrderStatus: OrderStatus | null;
  activeOrders: TableOrderRecord[];
  unpaidOrders: TableOrderRecord[];
  openRequests: ServiceRequestRecord[];
  todayReservation: ReservationRecord | null;
  guestLabel: string | null;
};

export type WaiterOverviewStats = {
  totalActiveTables: number;
  totalTables: number;
  tablesRequiringAttention: number;
  ordersReadyToServe: number;
  openWaiterCalls: number;
  pendingBillRequests: number;
  reservationsAwaitingSeating: number;
};

function isSameDay(isoOrDate: string, refDate: Date): boolean {
  const ymd = getRestaurantDateYMD(isoOrDate);
  const refYmd = getRestaurantDateYMD(refDate);
  return ymd !== null && refYmd !== null && ymd === refYmd;
}

export function isUpcomingOrTodayReservation(
  reservationDate: string,
  refDate: Date
): boolean {
  const ymd = getRestaurantDateYMD(reservationDate);
  const todayYmd = getRestaurantDateYMD(refDate);
  if (!ymd || !todayYmd) return false;
  return ymd >= todayYmd;
}

export function computeWaiterTablesSummary(
  tables: TableRecord[],
  orders: TableOrderRecord[],
  serviceRequests: ServiceRequestRecord[],
  reservations: ReservationRecord[],
  refDate = new Date()
): WaiterTableSummary[] {
  const activeTables = tables.filter((t) => t.isActive);

  return activeTables.map((table) => {
    const tableOrders = orders.filter(
      (o) =>
        o.orderType === "DINE_IN" &&
        (o.tableId === table.id ||
          (o.tableId === null &&
            o.tableCode.toUpperCase() === table.code.toUpperCase())) &&
        o.status !== "CANCELLED"
    );

    const activeOrders = tableOrders.filter((o) => o.status !== "SERVED");
    const unpaidOrders = tableOrders.filter((o) => o.paymentStatus === "UNPAID");
    const readyOrderCount = activeOrders.filter((o) => o.status === "READY").length;

    const openRequests = serviceRequests.filter(
      (r) =>
        r.status !== "RESOLVED" &&
        (r.tableId === table.id ||
          (r.tableId === null &&
            r.tableCode.toUpperCase() === table.code.toUpperCase()))
    );

    const hasBillRequest = openRequests.some(
      (r) => r.type === "REQUEST_BILL_CASH" || r.type === "REQUEST_BILL_CARD"
    );
    const hasWaiterCall = openRequests.some((r) => r.type === "CALL_WAITER");

    const sameDayReservations = reservations.filter((r) => {
      if (r.status === "cancelled" || r.status === "completed") return false;
      if (!r.tableNumber) return false;
      const matchCode =
        r.tableNumber.trim().toUpperCase() === table.code.toUpperCase() ||
        r.tableNumber.trim().toUpperCase() === table.name.toUpperCase();
      return matchCode && isSameDay(r.reservationDate, refDate);
    });
    const todayReservation =
      sameDayReservations.find((r) => r.status === "seated") ??
      [...sameDayReservations].sort((a, b) => {
        const msA = parseRestaurantLocalDateMs(a.reservationDate);
        const msB = parseRestaurantLocalDateMs(b.reservationDate);
        if (Number.isNaN(msA) && Number.isNaN(msB)) return 0;
        if (Number.isNaN(msA)) return 1;
        if (Number.isNaN(msB)) return -1;
        return msA - msB;
      })[0] ??
      null;

    let status: WaiterTableStatus = "AVAILABLE";
    if (hasBillRequest) {
      status = "BILL_REQUESTED";
    } else if (hasWaiterCall || readyOrderCount > 0) {
      status = "NEEDS_ATTENTION";
    } else if (
      unpaidOrders.length > 0 ||
      activeOrders.length > 0 ||
      todayReservation?.status === "seated"
    ) {
      status = "OCCUPIED";
    } else if (
      todayReservation &&
      (todayReservation.status === "confirmed" ||
        todayReservation.status === "pending")
    ) {
      status = "RESERVED";
    }

    const subtotal = unpaidOrders.reduce((acc, o) => acc + Number(o.subtotalGel), 0);
    const fee = unpaidOrders.reduce((acc, o) => acc + Number(o.serviceChargeGel), 0);
    const total = unpaidOrders.reduce((acc, o) => acc + Number(o.totalGel), 0);

    const sortedOrders = [...(activeOrders.length > 0 ? activeOrders : unpaidOrders)].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    );
    const latestOrderStatus = sortedOrders[0]?.status ?? null;

    const guestLabel =
      sortedOrders.find((o) => o.guestName)?.guestName ??
      todayReservation?.guestName ??
      null;

    return {
      table: sanitizeTableForWaiter(table),
      status,
      activeOrderCount: activeOrders.length,
      readyOrderCount,
      unpaidOrderCount: unpaidOrders.length,
      unpaidSubtotalGel: subtotal.toFixed(2),
      unpaidServiceChargeGel: fee.toFixed(2),
      unpaidTotalGel: total.toFixed(2),
      latestOrderStatus,
      activeOrders,
      unpaidOrders,
      openRequests,
      todayReservation,
      guestLabel,
    };
  });
}

export function computeWaiterOverviewStats(
  tableSummaries: WaiterTableSummary[],
  orders: TableOrderRecord[],
  serviceRequests: ServiceRequestRecord[],
  reservations: ReservationRecord[],
  refDate = new Date()
): WaiterOverviewStats {
  const totalActiveTables = tableSummaries.filter(
    (s) => s.status !== "AVAILABLE"
  ).length;
  const tablesRequiringAttention = tableSummaries.filter(
    (s) => s.status === "NEEDS_ATTENTION" || s.status === "BILL_REQUESTED"
  ).length;
  const ordersReadyToServe = orders.filter((o) => o.status === "READY").length;
  const openWaiterCalls = serviceRequests.filter(
    (r) => r.type === "CALL_WAITER" && r.status !== "RESOLVED"
  ).length;
  const pendingBillRequests = serviceRequests.filter(
    (r) =>
      (r.type === "REQUEST_BILL_CASH" || r.type === "REQUEST_BILL_CARD") &&
      r.status !== "RESOLVED"
  ).length;
  const reservationsAwaitingSeating = reservations.filter(
    (r) =>
      (r.status === "pending" || r.status === "confirmed") &&
      isSameDay(r.reservationDate, refDate)
  ).length;

  return {
    totalActiveTables,
    totalTables: tableSummaries.length,
    tablesRequiringAttention,
    ordersReadyToServe,
    openWaiterCalls,
    pendingBillRequests,
    reservationsAwaitingSeating,
  };
}
