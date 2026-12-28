import { EventEmitter } from "node:events";

export type OrderEventPayload = {
  type:
    | "created"
    | "updated"
    | "deleted"
    | "service_request"
    | "menu_updated"
    | "review_created";
  orderId?: number;
  orderNumber?: string;
  status?: string;
  tableCode?: string;
  at: string;
};

type GlobalWithEmitter = typeof globalThis & {
  __nrOrderEvents?: EventEmitter;
};

function getEmitter(): EventEmitter {
  const g = globalThis as GlobalWithEmitter;
  if (!g.__nrOrderEvents) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    g.__nrOrderEvents = emitter;
  }
  return g.__nrOrderEvents;
}

export function emitOrderEvent(
  event: Omit<OrderEventPayload, "at">
): void {
  const payload: OrderEventPayload = {
    ...event,
    at: new Date().toISOString(),
  };
  getEmitter().emit("order", payload);
}

export function subscribeOrderEvents(
  listener: (event: OrderEventPayload) => void
): () => void {
  const emitter = getEmitter();
  emitter.on("order", listener);
  return () => {
    emitter.off("order", listener);
  };
}
