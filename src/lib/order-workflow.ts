export const ORDER_STATUSES = [
  "NEW",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "SERVED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STAFF_ROLES = ["admin", "kitchen", "waiter", "server"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  NEW: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["SERVED", "CANCELLED"],
  SERVED: [],
  CANCELLED: [],
};

export const DELAY_THRESHOLDS_MIN: Record<
  Exclude<OrderStatus, "SERVED" | "CANCELLED">,
  number
> = {
  NEW: 10,
  ACCEPTED: 10,
  PREPARING: 20,
  READY: 8,
};

export function normalizeOrderStatus(raw: string): OrderStatus {
  const upper = raw.trim().toUpperCase();
  if (upper === "PAID") return "SERVED";
  if ((ORDER_STATUSES as readonly string[]).includes(upper)) {
    return upper as OrderStatus;
  }
  return "NEW";
}

export function canRolePerformTransition(
  role: StaffRole,
  from: OrderStatus,
  to: OrderStatus
): { ok: true } | { ok: false; reason: "invalid_transition" | "forbidden_role" } {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    return { ok: false, reason: "invalid_transition" };
  }

  if (role === "admin") {
    return { ok: true };
  }

  if (to === "ACCEPTED" || to === "PREPARING" || to === "READY") {
    return role === "kitchen"
      ? { ok: true }
      : { ok: false, reason: "forbidden_role" };
  }

  if (to === "SERVED") {
    return role === "kitchen" || role === "waiter" || role === "server"
      ? { ok: true }
      : { ok: false, reason: "forbidden_role" };
  }

  if (to === "CANCELLED") {
    if (from === "READY") {
      return { ok: false, reason: "forbidden_role" };
    }
    return role === "kitchen"
      ? { ok: true }
      : { ok: false, reason: "forbidden_role" };
  }

  return { ok: false, reason: "forbidden_role" };
}

export type OrderTimingInput = {
  status: string;
  createdAt: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  cancelledAt?: string | null;
};

export type OrderDelayInfo = {
  isDelayed: boolean;
  stageMinutes: number;
  prepMinutes: number | null;
  totalMinutes: number;
};

function diffMinutes(startIso: string | null, endMs: number): number {
  if (!startIso || !Number.isFinite(endMs)) return 0;
  const startMs = new Date(startIso).getTime();
  if (Number.isNaN(startMs)) return 0;
  return Math.max(0, Math.floor((endMs - startMs) / 60000));
}

export function getOrderDelayInfo(
  order: OrderTimingInput,
  nowMs: number
): OrderDelayInfo {
  const status = normalizeOrderStatus(order.status);

  const prepMinutes = order.preparingAt
    ? order.readyAt
      ? diffMinutes(order.preparingAt, new Date(order.readyAt).getTime())
      : status === "PREPARING"
        ? diffMinutes(order.preparingAt, nowMs)
        : null
    : null;

  const terminalIso = order.servedAt ?? order.cancelledAt ?? null;
  const endMs = terminalIso ? new Date(terminalIso).getTime() : nowMs;
  const totalMinutes = diffMinutes(order.createdAt, endMs);

  if (status === "SERVED" || status === "CANCELLED") {
    return {
      isDelayed: false,
      stageMinutes: 0,
      prepMinutes,
      totalMinutes,
    };
  }

  const stageStart =
    status === "NEW"
      ? order.createdAt
      : status === "ACCEPTED"
        ? order.acceptedAt ?? order.createdAt
        : status === "PREPARING"
          ? order.preparingAt ?? order.acceptedAt ?? order.createdAt
          : order.readyAt ?? order.preparingAt ?? order.createdAt;

  const stageMinutes = diffMinutes(stageStart, nowMs);
  const threshold = DELAY_THRESHOLDS_MIN[status];

  return {
    isDelayed: stageMinutes >= threshold,
    stageMinutes,
    prepMinutes,
    totalMinutes,
  };
}

export function getOrderStatusLabel(status: string): string {
  switch (normalizeOrderStatus(status)) {
    case "NEW":
      return "NEW";
    case "ACCEPTED":
      return "ACCEPTED";
    case "PREPARING":
      return "PREPARING";
    case "READY":
      return "READY";
    case "SERVED":
      return "SERVED";
    case "CANCELLED":
      return "CANCELLED";
  }
}
