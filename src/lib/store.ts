import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, lt, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { getDb, getTxDb, isDatabaseConfigured } from "@/db";
import { sampleMenuItems } from "@/db/sample-data";
import {
  adminSessions,
  guestReviews,
  mediaAssets,
  menuItems,
  reservationItems,
  reservations,
  restaurantSettings,
  restaurantTables,
  serviceRequests,
  tableOrderItems,
  tableOrders,
  tableOrderStatusHistory,
  waiterAccounts,
  waiterActivity,
  type GuestReview,
  type MenuCategory,
  type MenuItem,
  type Reservation,
  type ReservationItem,
  type ReservationStatus,
  type RestaurantSettings,
  type RestaurantTable,
  type ServiceRequest,
  type TableOrder,
  type TableOrderItem,
  type TableOrderStatusHistory,
  type WaiterAccount,
  type WaiterActivity,
} from "@/db/schema";
import {
  computeServiceCharge,
  normalizePricingUnit,
  normalizeStation,
  parseRestaurantLocalDateMs,
  sanitizeDietaryTags,
  sanitizeStoredModifiers,
  sanitizeStoredQuickCounts,
  sanitizeStoredVariants,
  type DietaryTag,
  type MenuItemModifier,
  type MenuItemVariant,
  type MenuStation,
  type PricingUnit,
  type SelectedOrderModifier,
  type ServiceRequestType,
} from "./menu-helpers";
import {
  canRolePerformTransition,
  normalizeOrderStatus,
  type OrderStatus,
  type StaffRole,
} from "./order-workflow";

export type StorageMode = "neon" | "local";

export type StaffSession = {
  role: StaffRole;
  staffName: string;
  waiterId?: number | null;
};

export type MenuItemRecord = {
  id: number;
  slug: string;
  category: MenuCategory | string;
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
  isAvailable: boolean;
  allowPreorder: boolean;
  sortOrder: number;
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
  createdAt: string;
  updatedAt: string;
};

export type ReservationItemRecord = {
  id: number;
  reservationId: number;
  menuItemId: number | null;
  slug: string;
  itemNameEn: string;
  itemNameKa: string;
  itemNameRu: string;
  variantKey: string | null;
  variantLabelEn: string | null;
  variantLabelKa: string | null;
  variantLabelRu: string | null;
  pricingUnit: PricingUnit;
  selectedModifiers: SelectedOrderModifier[];
  unitPriceGel: string;
  quantity: number;
};

export type ReservationItemInput = {
  menuItemId: number | null;
  slug: string;
  itemNameEn: string;
  itemNameKa: string;
  itemNameRu: string;
  variantKey: string | null;
  variantLabelEn: string | null;
  variantLabelKa: string | null;
  variantLabelRu: string | null;
  pricingUnit: PricingUnit;
  selectedModifiers: SelectedOrderModifier[];
  unitPriceGel: string;
  quantity: number;
};

export type ReservationRecord = {
  id: number;
  guestName: string;
  email: string;
  phone: string;
  guests: number;
  reservationDate: string;
  notes: string | null;
  locale: string;
  status: ReservationStatus | string;
  tableNumber: string | null;
  internalNotes: string | null;
  items: ReservationItemRecord[];
  totalGel: string;
  createdAt: string;
  updatedAt: string;
};

export type TableRecord = {
  id: number;
  code: string;
  name: string;
  seats: number;
  qrToken: string;
  tablePin: string | null;
  internalNote: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TableInput = {
  code: string;
  name: string;
  seats: number;
  tablePin?: string | null;
  internalNote?: string | null;
  isActive: boolean;
};

export type TableOrderItemRecord = {
  id: number;
  orderId: number;
  menuItemId: number | null;
  slug: string;
  itemNameEn: string;
  itemNameKa: string;
  itemNameRu: string;
  variantKey: string | null;
  variantLabelEn: string | null;
  variantLabelKa: string | null;
  variantLabelRu: string | null;
  pricingUnit: PricingUnit;
  selectedModifiers: SelectedOrderModifier[];
  station: MenuStation;
  unitPriceGel: string;
  quantity: number;
};

export type TableOrderItemInput = {
  menuItemId: number | null;
  slug: string;
  itemNameEn: string;
  itemNameKa: string;
  itemNameRu: string;
  variantKey: string | null;
  variantLabelEn: string | null;
  variantLabelKa: string | null;
  variantLabelRu: string | null;
  pricingUnit: PricingUnit;
  selectedModifiers: SelectedOrderModifier[];
  station: MenuStation;
  unitPriceGel: string;
  quantity: number;
};

export type OrderStatusHistoryRecord = {
  id: number;
  orderId: number;
  fromStatus: string | null;
  toStatus: string;
  changedByName: string;
  changedByRole: string;
  note: string | null;
  createdAt: string;
};

export type OrderType = "DINE_IN" | "TAKEAWAY";
export type PaymentStatus = "UNPAID" | "PAID";
export type PaymentMethod = "cash" | "card";

export type TableOrderRecord = {
  id: number;
  orderNumber: string;
  orderType: OrderType;
  tableId: number | null;
  tableCode: string;
  tableName: string;
  guestName: string | null;
  guestPhone: string | null;
  notes: string | null;
  locale: string;
  status: OrderStatus;
  version: number;
  subtotalGel: string;
  serviceChargePercent: number;
  serviceChargeGel: string;
  totalGel: string;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paidAt: string | null;
  paidByWaiterId: number | null;
  paidByName: string | null;
  acceptedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  cancelledAt: string | null;
  servedBy: string | null;
  servedByRole: string | null;
  servedByWaiterId: number | null;
  items: TableOrderItemRecord[];
  history: OrderStatusHistoryRecord[];
  createdAt: string;
  updatedAt: string;
};

export type TableOrderInput = {
  orderType?: OrderType;
  tableId: number | null;
  tableCode: string;
  tableName: string;
  guestName: string | null;
  guestPhone?: string | null;
  notes: string | null;
  locale: string;
  serviceChargePercent?: number;
  items: TableOrderItemInput[];
  createdByName?: string;
  createdByRole?: string;
  createdNote?: string;
};

export type ServiceRequestRecord = {
  id: number;
  tableId: number | null;
  tableCode: string;
  tableName: string;
  type: ServiceRequestType;
  note: string | null;
  status: "OPEN" | "ACCEPTED" | "RESOLVED";
  assignedWaiterId: number | null;
  assignedWaiterName: string | null;
  acceptedAt: string | null;
  resolvedByWaiterId: number | null;
  resolvedByName: string | null;
  createdAt: string;
  resolvedAt: string | null;
};

export type WaiterAccountRecord = {
  id: number;
  username: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type WaiterAccountWithHash = WaiterAccountRecord & {
  passwordHash: string;
};

export type WaiterActionType =
  | "ORDER_CREATED"
  | "ORDER_SERVED"
  | "REQUEST_ACCEPTED"
  | "REQUEST_RESOLVED"
  | "PAYMENT_RECORDED"
  | "TABLE_CLOSED"
  | "RESERVATION_SEATED"
  | "RESERVATION_COMPLETED"
  | "TABLE_NOTE_UPDATED";

export type WaiterActivityRecord = {
  id: number;
  waiterId: number | null;
  waiterName: string;
  actionType: WaiterActionType | string;
  tableCode: string | null;
  reference: string | null;
  details: string | null;
  createdAt: string;
};

export type GuestReviewRecord = {
  id: number;
  orderId: number | null;
  tableCode: string;
  guestName: string | null;
  rating: number;
  comment: string | null;
  isPublished: boolean;
  createdAt: string;
};

export type RawSettingsRecord = {
  id: number;
  restaurantName: string;
  phone: string;
  email: string;
  addressEn: string;
  addressKa: string;
  addressRu: string;
  hoursEn: string;
  hoursKa: string;
  hoursRu: string;
  maxPartySize: number;
  reservationsOpen: boolean;
  publicBaseUrl: string;
  serviceChargePercent: number;
  openingHour: number;
  closingHour: number;
  totalSeats: number;
  takeawayEnabled: boolean;
  wifiName: string;
  wifiPassword: string;
  instagramUrl: string;
  googleMapsUrl: string;
  googleReviewUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  adminPasswordHash: string | null;
  kitchenPasswordHash: string | null;
  updatedAt: string;
};

export type PublicSettingsRecord = {
  restaurantName: string;
  phone: string;
  email: string;
  addressEn: string;
  addressKa: string;
  addressRu: string;
  hoursEn: string;
  hoursKa: string;
  hoursRu: string;
  maxPartySize: number;
  reservationsOpen: boolean;
  serviceChargePercent: number;
  openingHour: number;
  closingHour: number;
  totalSeats: number;
  takeawayEnabled: boolean;
  wifiName: string;
  wifiPassword: string;
  instagramUrl: string;
  googleMapsUrl: string;
  googleReviewUrl: string;
};

export type AdminSettingsRecord = {
  id: number;
  restaurantName: string;
  phone: string;
  email: string;
  addressEn: string;
  addressKa: string;
  addressRu: string;
  hoursEn: string;
  hoursKa: string;
  hoursRu: string;
  maxPartySize: number;
  reservationsOpen: boolean;
  publicBaseUrl: string;
  serviceChargePercent: number;
  openingHour: number;
  closingHour: number;
  totalSeats: number;
  takeawayEnabled: boolean;
  wifiName: string;
  wifiPassword: string;
  instagramUrl: string;
  googleMapsUrl: string;
  googleReviewUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  hasCustomAdminPassword: boolean;
  hasCustomKitchenPassword: boolean;
  updatedAt: string;
};

export type RestaurantSettingsRecord = AdminSettingsRecord;

export type MenuItemInput = {
  slug: string;
  category: MenuCategory;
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
  isAvailable: boolean;
  allowPreorder: boolean;
  sortOrder: number;
  nameKa: string;
  nameRu: string;
  nameEn: string;
  descriptionKa: string;
  descriptionRu: string;
  descriptionEn: string;
};

export type ReservationInput = {
  guestName: string;
  email: string;
  phone: string;
  guests: number;
  reservationDate: string;
  notes: string | null;
  locale: string;
  status?: ReservationStatus;
  tableNumber?: string | null;
  internalNotes?: string | null;
  items?: ReservationItemInput[];
};

export class DuplicateSlugError extends Error {
  constructor(slug: string) {
    super(`A menu item with slug "${slug}" already exists.`);
    this.name = "DuplicateSlugError";
  }
}

export class DuplicateTableCodeError extends Error {
  constructor(code: string) {
    super(`A table with code "${code}" already exists.`);
    this.name = "DuplicateTableCodeError";
  }
}

export class InvalidTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus) {
    super(`Cannot transition order from ${from} to ${to}.`);
    this.name = "InvalidTransitionError";
  }
}

export class ForbiddenRoleError extends Error {
  constructor(role: StaffRole, from: OrderStatus, to: OrderStatus) {
    super(`Role "${role}" is not allowed to transition ${from} to ${to}.`);
    this.name = "ForbiddenRoleError";
  }
}

export class OrderConflictError extends Error {
  constructor() {
    super("Order was already updated by another staff member. Refreshing.");
    this.name = "OrderConflictError";
  }
}

export class CompletedOrderDeleteError extends Error {
  constructor() {
    super("Completed (SERVED) orders cannot be deleted.");
    this.name = "CompletedOrderDeleteError";
  }
}

export class DuplicateWaiterUsernameError extends Error {
  constructor(username: string) {
    super(`A waiter account with username "${username}" already exists.`);
    this.name = "DuplicateWaiterUsernameError";
  }
}

export class AlreadyPaidError extends Error {
  constructor(message = "Order is already paid.") {
    super(message);
    this.name = "AlreadyPaidError";
  }
}

export class NoUnpaidOrdersError extends Error {
  constructor() {
    super("No unpaid orders remain for this table.");
    this.name = "NoUnpaidOrdersError";
  }
}

export class ServiceRequestConflictError extends Error {
  constructor(message = "Request was already handled by another waiter.") {
    super(message);
    this.name = "ServiceRequestConflictError";
  }
}

export class CancelledOrderPaymentError extends Error {
  constructor(message = "Cancelled orders cannot be paid.") {
    super(message);
    this.name = "CancelledOrderPaymentError";
  }
}

export class PaidOrderModificationError extends Error {
  constructor(message = "Paid orders cannot be cancelled or deleted without refund handling.") {
    super(message);
    this.name = "PaidOrderModificationError";
  }
}

export class InvalidReservationTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidReservationTransitionError";
  }
}

export class CapacityExceededError extends Error {
  constructor(message = "Selected time slot does not have enough seats available.") {
    super(message);
    this.name = "CapacityExceededError";
  }
}

type LocalSessionEntry = {
  tokenHash: string;
  role: StaffRole;
  staffName: string;
  waiterId?: number | null;
  createdAt: string;
  expiresAt: string;
};

type LocalStoreData = {
  nextMenuId: number;
  nextReservationId: number;
  nextReservationItemId: number;
  nextTableId: number;
  nextOrderId: number;
  nextOrderItemId: number;
  nextHistoryId: number;
  nextServiceRequestId: number;
  nextReviewId: number;
  nextWaiterId: number;
  nextWaiterActivityId: number;
  menuItems: MenuItemRecord[];
  reservations: ReservationRecord[];
  tables: TableRecord[];
  tableOrders: TableOrderRecord[];
  serviceRequests: ServiceRequestRecord[];
  guestReviews: GuestReviewRecord[];
  waiterAccounts: WaiterAccountWithHash[];
  waiterActivity: WaiterActivityRecord[];
  settings: RawSettingsRecord;
  adminSessions: LocalSessionEntry[];
};

const LOCAL_DATA_DIR = path.join(process.cwd(), ".data");
const LOCAL_STORE_PATH = path.join(LOCAL_DATA_DIR, "local-store.json");

function nowIso(): string {
  return new Date().toISOString();
}

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

export function generateQrToken(): string {
  return randomBytes(12).toString("hex");
}

export function generateOrderNumber(): string {
  return `ORD-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export function computeItemsTotal(
  items: { unitPriceGel: string; quantity: number }[]
): string {
  const sum = items.reduce(
    (acc, item) => acc + Number(item.unitPriceGel) * item.quantity,
    0
  );
  return sum.toFixed(2);
}

export function getDefaultRawSettings(): RawSettingsRecord {
  return {
    id: 1,
    restaurantName: "NextRestaurant",
    phone: "",
    email: "",
    addressEn: "",
    addressKa: "",
    addressRu: "",
    hoursEn: "Mon–Sun: 11:00 – 23:00",
    hoursKa: "ორშ–კვი: 11:00 – 23:00",
    hoursRu: "Пн–Вс: 11:00 – 23:00",
    maxPartySize: 20,
    reservationsOpen: true,
    publicBaseUrl: "",
    serviceChargePercent: 10,
    openingHour: 11,
    closingHour: 23,
    totalSeats: 40,
    takeawayEnabled: true,
    wifiName: "",
    wifiPassword: "",
    instagramUrl: "",
    googleMapsUrl: "",
    googleReviewUrl: "",
    telegramBotToken: "",
    telegramChatId: "",
    adminPasswordHash: null,
    kitchenPasswordHash: null,
    updatedAt: nowIso(),
  };
}

export function toPublicSettings(raw: RawSettingsRecord): PublicSettingsRecord {
  return {
    restaurantName: raw.restaurantName,
    phone: raw.phone,
    email: raw.email,
    addressEn: raw.addressEn,
    addressKa: raw.addressKa,
    addressRu: raw.addressRu,
    hoursEn: raw.hoursEn,
    hoursKa: raw.hoursKa,
    hoursRu: raw.hoursRu,
    maxPartySize: raw.maxPartySize,
    reservationsOpen: raw.reservationsOpen,
    serviceChargePercent: raw.serviceChargePercent,
    openingHour: raw.openingHour,
    closingHour: raw.closingHour,
    totalSeats: raw.totalSeats,
    takeawayEnabled: raw.takeawayEnabled,
    wifiName: raw.wifiName,
    wifiPassword: raw.wifiPassword,
    instagramUrl: raw.instagramUrl,
    googleMapsUrl: raw.googleMapsUrl,
    googleReviewUrl: raw.googleReviewUrl,
  };
}

export function toAdminSettings(raw: RawSettingsRecord): AdminSettingsRecord {
  return {
    id: raw.id,
    restaurantName: raw.restaurantName,
    phone: raw.phone,
    email: raw.email,
    addressEn: raw.addressEn,
    addressKa: raw.addressKa,
    addressRu: raw.addressRu,
    hoursEn: raw.hoursEn,
    hoursKa: raw.hoursKa,
    hoursRu: raw.hoursRu,
    maxPartySize: raw.maxPartySize,
    reservationsOpen: raw.reservationsOpen,
    publicBaseUrl: raw.publicBaseUrl,
    serviceChargePercent: raw.serviceChargePercent,
    openingHour: raw.openingHour,
    closingHour: raw.closingHour,
    totalSeats: raw.totalSeats,
    takeawayEnabled: raw.takeawayEnabled,
    wifiName: raw.wifiName,
    wifiPassword: raw.wifiPassword,
    instagramUrl: raw.instagramUrl,
    googleMapsUrl: raw.googleMapsUrl,
    googleReviewUrl: raw.googleReviewUrl,
    telegramBotToken: raw.telegramBotToken,
    telegramChatId: raw.telegramChatId,
    hasCustomAdminPassword: Boolean(raw.adminPasswordHash),
    hasCustomKitchenPassword: Boolean(raw.kitchenPasswordHash),
    updatedAt: raw.updatedAt,
  };
}

function createInitialLocalStore(): LocalStoreData {
  const ts = nowIso();
  const items: MenuItemRecord[] = sampleMenuItems.map((item, idx) => ({
    id: idx + 1,
    slug: item.slug,
    category: item.category,
    priceGel: Number(item.priceGel).toFixed(2),
    pricingUnit: normalizePricingUnit(item.pricingUnit),
    minQuantity: item.minQuantity ?? 1,
    maxQuantity: item.maxQuantity ?? 50,
    quickCounts: sanitizeStoredQuickCounts(item.quickCounts),
    variants: sanitizeStoredVariants(item.variants),
    imageUrl: item.imageUrl ?? null,
    station: normalizeStation(item.station),
    dietaryTags: sanitizeDietaryTags(item.dietaryTags),
    modifiers: sanitizeStoredModifiers(item.modifiers),
    availableFrom: item.availableFrom ?? null,
    availableUntil: item.availableUntil ?? null,
    isFeatured: item.isFeatured ?? false,
    isAvailable: item.isAvailable ?? true,
    allowPreorder: true,
    sortOrder: idx,
    nameKa: item.nameKa,
    nameRu: item.nameRu,
    nameEn: item.nameEn,
    descriptionKa: item.descriptionKa,
    descriptionRu: item.descriptionRu,
    descriptionEn: item.descriptionEn,
    createdAt: ts,
    updatedAt: ts,
  }));

  const defaultTables: TableRecord[] = [
    { id: 1, code: "T-1", name: "Table 1", seats: 2 },
    { id: 2, code: "T-2", name: "Table 2", seats: 4 },
    { id: 3, code: "T-3", name: "Table 3", seats: 4 },
    { id: 4, code: "T-4", name: "Table 4", seats: 6 },
  ].map((t) => ({
    ...t,
    qrToken: generateQrToken(),
    tablePin: null,
    internalNote: null,
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  }));

  return {
    nextMenuId: items.length + 1,
    nextReservationId: 1,
    nextReservationItemId: 1,
    nextTableId: defaultTables.length + 1,
    nextOrderId: 1,
    nextOrderItemId: 1,
    nextHistoryId: 1,
    nextServiceRequestId: 1,
    nextReviewId: 1,
    nextWaiterId: 1,
    nextWaiterActivityId: 1,
    menuItems: items,
    reservations: [],
    tables: defaultTables,
    tableOrders: [],
    serviceRequests: [],
    guestReviews: [],
    waiterAccounts: [],
    waiterActivity: [],
    settings: getDefaultRawSettings(),
    adminSessions: [],
  };
}

let writeQueue: Promise<unknown> = Promise.resolve();

function withLocalLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

async function readLocalStore(): Promise<LocalStoreData> {
  try {
    const raw = await readFile(LOCAL_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    const initial = createInitialLocalStore();
    return {
      nextMenuId:
        typeof parsed.nextMenuId === "number"
          ? parsed.nextMenuId
          : initial.nextMenuId,
      nextReservationId:
        typeof parsed.nextReservationId === "number"
          ? parsed.nextReservationId
          : 1,
      nextReservationItemId:
        typeof parsed.nextReservationItemId === "number"
          ? parsed.nextReservationItemId
          : 1,
      nextTableId:
        typeof parsed.nextTableId === "number"
          ? parsed.nextTableId
          : initial.nextTableId,
      nextOrderId:
        typeof parsed.nextOrderId === "number" ? parsed.nextOrderId : 1,
      nextOrderItemId:
        typeof parsed.nextOrderItemId === "number" ? parsed.nextOrderItemId : 1,
      nextHistoryId:
        typeof parsed.nextHistoryId === "number" ? parsed.nextHistoryId : 1,
      nextServiceRequestId:
        typeof parsed.nextServiceRequestId === "number"
          ? parsed.nextServiceRequestId
          : 1,
      nextReviewId:
        typeof parsed.nextReviewId === "number" ? parsed.nextReviewId : 1,
      nextWaiterId:
        typeof parsed.nextWaiterId === "number" ? parsed.nextWaiterId : 1,
      nextWaiterActivityId:
        typeof parsed.nextWaiterActivityId === "number"
          ? parsed.nextWaiterActivityId
          : 1,
      menuItems: Array.isArray(parsed.menuItems)
        ? parsed.menuItems.map((item) => ({
            ...item,
            pricingUnit: normalizePricingUnit(item.pricingUnit),
            minQuantity:
              typeof item.minQuantity === "number" && item.minQuantity >= 1
                ? Math.floor(item.minQuantity)
                : 1,
            maxQuantity:
              typeof item.maxQuantity === "number" && item.maxQuantity >= 1
                ? Math.floor(item.maxQuantity)
                : 50,
            quickCounts: sanitizeStoredQuickCounts(item.quickCounts),
            variants: sanitizeStoredVariants(item.variants),
            imageUrl: item.imageUrl ?? null,
            station: normalizeStation(item.station),
            dietaryTags: sanitizeDietaryTags(item.dietaryTags),
            modifiers: sanitizeStoredModifiers(item.modifiers),
            availableFrom: item.availableFrom ?? null,
            availableUntil: item.availableUntil ?? null,
            allowPreorder: item.allowPreorder ?? true,
          }))
        : initial.menuItems,
      reservations: Array.isArray(parsed.reservations)
        ? parsed.reservations.map((r) => {
            const items = Array.isArray(r.items)
              ? r.items.map((it) => ({
                  ...it,
                  variantKey: it.variantKey ?? null,
                  variantLabelEn: it.variantLabelEn ?? null,
                  variantLabelKa: it.variantLabelKa ?? null,
                  variantLabelRu: it.variantLabelRu ?? null,
                  pricingUnit: normalizePricingUnit(it.pricingUnit),
                  selectedModifiers: sanitizeStoredModifiers(
                    it.selectedModifiers
                  ),
                }))
              : [];
            return { ...r, items, totalGel: computeItemsTotal(items) };
          })
        : [],
      tables: Array.isArray(parsed.tables)
        ? parsed.tables.map((t) => ({
            ...t,
            tablePin: t.tablePin ?? null,
            internalNote: t.internalNote ?? null,
          }))
        : initial.tables,
      tableOrders: Array.isArray(parsed.tableOrders)
        ? parsed.tableOrders.map((o) => {
            const items = Array.isArray(o.items)
              ? o.items.map((it) => ({
                  ...it,
                  variantKey: it.variantKey ?? null,
                  variantLabelEn: it.variantLabelEn ?? null,
                  variantLabelKa: it.variantLabelKa ?? null,
                  variantLabelRu: it.variantLabelRu ?? null,
                  pricingUnit: normalizePricingUnit(it.pricingUnit),
                  selectedModifiers: sanitizeStoredModifiers(
                    it.selectedModifiers
                  ),
                  station: normalizeStation(it.station),
                }))
              : [];
            const history = Array.isArray(o.history) ? o.history : [];
            const subtotal = computeItemsTotal(items);
            const feePct = o.serviceChargePercent ?? 0;
            const totals = computeServiceCharge(Number(subtotal), feePct);
            return {
              ...o,
              orderType: o.orderType === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN",
              guestPhone: o.guestPhone ?? null,
              status: normalizeOrderStatus(o.status),
              version: typeof o.version === "number" ? o.version : 1,
              subtotalGel: totals.subtotalGel,
              serviceChargePercent: feePct,
              serviceChargeGel: totals.serviceChargeGel,
              totalGel: totals.totalGel,
              paymentStatus: o.paymentStatus === "PAID" ? "PAID" : "UNPAID",
              paymentMethod:
                o.paymentMethod === "cash" || o.paymentMethod === "card"
                  ? o.paymentMethod
                  : null,
              paidAt: o.paidAt ?? null,
              paidByWaiterId: o.paidByWaiterId ?? null,
              paidByName: o.paidByName ?? null,
              acceptedAt: o.acceptedAt ?? null,
              preparingAt: o.preparingAt ?? null,
              readyAt: o.readyAt ?? null,
              servedAt: o.servedAt ?? null,
              cancelledAt: o.cancelledAt ?? null,
              servedBy: o.servedBy ?? null,
              servedByRole: o.servedByRole ?? null,
              servedByWaiterId: o.servedByWaiterId ?? null,
              items,
              history,
            };
          })
        : [],
      serviceRequests: Array.isArray(parsed.serviceRequests)
        ? parsed.serviceRequests.map((r) => ({
            ...r,
            assignedWaiterId: r.assignedWaiterId ?? null,
            assignedWaiterName: r.assignedWaiterName ?? null,
            acceptedAt: r.acceptedAt ?? null,
            resolvedByWaiterId: r.resolvedByWaiterId ?? null,
            resolvedByName: r.resolvedByName ?? null,
          }))
        : [],
      guestReviews: Array.isArray(parsed.guestReviews)
        ? parsed.guestReviews
        : [],
      waiterAccounts: Array.isArray(parsed.waiterAccounts)
        ? parsed.waiterAccounts
        : [],
      waiterActivity: Array.isArray(parsed.waiterActivity)
        ? parsed.waiterActivity
        : [],
      settings: parsed.settings
        ? { ...getDefaultRawSettings(), ...parsed.settings }
        : getDefaultRawSettings(),
      adminSessions: Array.isArray(parsed.adminSessions)
        ? parsed.adminSessions.map((s) => ({
            ...s,
            role: s.role ?? "admin",
            staffName: s.staffName ?? "Administrator",
            waiterId: s.waiterId ?? null,
          }))
        : [],
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      const initial = createInitialLocalStore();
      await writeLocalStore(initial);
      return initial;
    }
    throw err;
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  await mkdir(LOCAL_DATA_DIR, { recursive: true });
  const tmpPath = path.join(
    LOCAL_DATA_DIR,
    `local-store.${process.pid}.${randomBytes(6).toString("hex")}.tmp`
  );
  try {
    await writeFile(tmpPath, JSON.stringify(data, null, 2), "utf8");
    await rename(tmpPath, LOCAL_STORE_PATH);
  } catch (err) {
    await unlink(tmpPath).catch(() => {});
    throw err;
  }
}

function serializeMenuItem(row: MenuItem): MenuItemRecord {
  return {
    id: row.id,
    slug: row.slug,
    category: row.category,
    priceGel: String(row.priceGel),
    pricingUnit: normalizePricingUnit(row.pricingUnit),
    minQuantity: Math.max(1, row.minQuantity ?? 1),
    maxQuantity: Math.max(1, row.maxQuantity ?? 50),
    quickCounts: sanitizeStoredQuickCounts(row.quickCounts),
    variants: sanitizeStoredVariants(row.variants),
    imageUrl: row.imageUrl ?? null,
    station: normalizeStation(row.station),
    dietaryTags: sanitizeDietaryTags(row.dietaryTags),
    modifiers: sanitizeStoredModifiers(row.modifiers),
    availableFrom: row.availableFrom ?? null,
    availableUntil: row.availableUntil ?? null,
    isFeatured: row.isFeatured,
    isAvailable: row.isAvailable,
    allowPreorder: row.allowPreorder,
    sortOrder: row.sortOrder,
    nameKa: row.nameKa,
    nameRu: row.nameRu,
    nameEn: row.nameEn,
    descriptionKa: row.descriptionKa,
    descriptionRu: row.descriptionRu,
    descriptionEn: row.descriptionEn,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function serializeReservationItem(row: ReservationItem): ReservationItemRecord {
  return {
    id: row.id,
    reservationId: row.reservationId,
    menuItemId: row.menuItemId ?? null,
    slug: row.slug,
    itemNameEn: row.itemNameEn,
    itemNameKa: row.itemNameKa,
    itemNameRu: row.itemNameRu,
    variantKey: row.variantKey ?? null,
    variantLabelEn: row.variantLabelEn ?? null,
    variantLabelKa: row.variantLabelKa ?? null,
    variantLabelRu: row.variantLabelRu ?? null,
    pricingUnit: normalizePricingUnit(row.pricingUnit),
    selectedModifiers: sanitizeStoredModifiers(row.selectedModifiers),
    unitPriceGel: String(row.unitPriceGel),
    quantity: row.quantity,
  };
}

function serializeReservation(
  row: Reservation,
  items: ReservationItemRecord[]
): ReservationRecord {
  return {
    id: row.id,
    guestName: row.guestName,
    email: row.email,
    phone: row.phone,
    guests: row.guests,
    reservationDate: row.reservationDate,
    notes: row.notes ?? null,
    locale: row.locale,
    status: row.status,
    tableNumber: row.tableNumber ?? null,
    internalNotes: row.internalNotes ?? null,
    items,
    totalGel: computeItemsTotal(items),
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function serializeTable(row: RestaurantTable): TableRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    seats: row.seats,
    qrToken: row.qrToken,
    tablePin: row.tablePin ?? null,
    internalNote: row.internalNote ?? null,
    isActive: row.isActive,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function serializeTableOrderItem(row: TableOrderItem): TableOrderItemRecord {
  return {
    id: row.id,
    orderId: row.orderId,
    menuItemId: row.menuItemId ?? null,
    slug: row.slug,
    itemNameEn: row.itemNameEn,
    itemNameKa: row.itemNameKa,
    itemNameRu: row.itemNameRu,
    variantKey: row.variantKey ?? null,
    variantLabelEn: row.variantLabelEn ?? null,
    variantLabelKa: row.variantLabelKa ?? null,
    variantLabelRu: row.variantLabelRu ?? null,
    pricingUnit: normalizePricingUnit(row.pricingUnit),
    selectedModifiers: sanitizeStoredModifiers(row.selectedModifiers),
    station: normalizeStation(row.station),
    unitPriceGel: String(row.unitPriceGel),
    quantity: row.quantity,
  };
}

function serializeHistory(
  row: TableOrderStatusHistory
): OrderStatusHistoryRecord {
  return {
    id: row.id,
    orderId: row.orderId,
    fromStatus: row.fromStatus ?? null,
    toStatus: normalizeOrderStatus(row.toStatus),
    changedByName: row.changedByName,
    changedByRole: row.changedByRole,
    note: row.note ?? null,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
  };
}

function serializeTableOrder(
  row: TableOrder,
  items: TableOrderItemRecord[],
  history: OrderStatusHistoryRecord[]
): TableOrderRecord {
  const computedSub = Number(computeItemsTotal(items));
  const rawSub = Number(row.subtotalGel);
  const subtotalGel =
    rawSub > 0 ? rawSub.toFixed(2) : computedSub.toFixed(2);
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    orderType: row.orderType === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN",
    tableId: row.tableId ?? null,
    tableCode: row.tableCode,
    tableName: row.tableName,
    guestName: row.guestName ?? null,
    guestPhone: row.guestPhone ?? null,
    notes: row.notes ?? null,
    locale: row.locale,
    status: normalizeOrderStatus(row.status),
    version: row.version,
    subtotalGel,
    serviceChargePercent: row.serviceChargePercent ?? 0,
    serviceChargeGel: String(row.serviceChargeGel ?? "0.00"),
    totalGel: String(row.totalGel),
    paymentStatus: row.paymentStatus === "PAID" ? "PAID" : "UNPAID",
    paymentMethod:
      row.paymentMethod === "cash" || row.paymentMethod === "card"
        ? row.paymentMethod
        : null,
    paidAt: toIsoOrNull(row.paidAt),
    paidByWaiterId: row.paidByWaiterId ?? null,
    paidByName: row.paidByName ?? null,
    acceptedAt: toIsoOrNull(row.acceptedAt),
    preparingAt: toIsoOrNull(row.preparingAt),
    readyAt: toIsoOrNull(row.readyAt),
    servedAt: toIsoOrNull(row.servedAt),
    cancelledAt: toIsoOrNull(row.cancelledAt),
    servedBy: row.servedBy ?? null,
    servedByRole: row.servedByRole ?? null,
    servedByWaiterId: row.servedByWaiterId ?? null,
    items,
    history,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function serializeServiceRequest(row: ServiceRequest): ServiceRequestRecord {
  const status =
    row.status === "RESOLVED"
      ? "RESOLVED"
      : row.status === "ACCEPTED"
        ? "ACCEPTED"
        : "OPEN";
  return {
    id: row.id,
    tableId: row.tableId ?? null,
    tableCode: row.tableCode,
    tableName: row.tableName,
    type:
      row.type === "REQUEST_BILL_CASH" || row.type === "REQUEST_BILL_CARD"
        ? row.type
        : "CALL_WAITER",
    note: row.note ?? null,
    status,
    assignedWaiterId: row.assignedWaiterId ?? null,
    assignedWaiterName: row.assignedWaiterName ?? null,
    acceptedAt: toIsoOrNull(row.acceptedAt),
    resolvedByWaiterId: row.resolvedByWaiterId ?? null,
    resolvedByName: row.resolvedByName ?? null,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    resolvedAt: toIsoOrNull(row.resolvedAt),
  };
}

function serializeWaiterAccount(row: WaiterAccount): WaiterAccountRecord {
  return {
    id: row.id,
    username: row.username,
    fullName: row.fullName,
    isActive: row.isActive,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function serializeWaiterActivity(row: WaiterActivity): WaiterActivityRecord {
  return {
    id: row.id,
    waiterId: row.waiterId ?? null,
    waiterName: row.waiterName,
    actionType: row.actionType,
    tableCode: row.tableCode ?? null,
    reference: row.reference ?? null,
    details: row.details ?? null,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
  };
}

function serializeGuestReview(row: GuestReview): GuestReviewRecord {
  return {
    id: row.id,
    orderId: row.orderId ?? null,
    tableCode: row.tableCode,
    guestName: row.guestName ?? null,
    rating: row.rating,
    comment: row.comment ?? null,
    isPublished: row.isPublished,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
  };
}

function serializeRawSettings(row: RestaurantSettings): RawSettingsRecord {
  return {
    id: row.id,
    restaurantName: row.restaurantName,
    phone: row.phone,
    email: row.email,
    addressEn: row.addressEn,
    addressKa: row.addressKa,
    addressRu: row.addressRu,
    hoursEn: row.hoursEn,
    hoursKa: row.hoursKa,
    hoursRu: row.hoursRu,
    maxPartySize: row.maxPartySize,
    reservationsOpen: row.reservationsOpen,
    publicBaseUrl: row.publicBaseUrl ?? "",
    serviceChargePercent: row.serviceChargePercent ?? 0,
    openingHour: row.openingHour ?? 11,
    closingHour: row.closingHour ?? 23,
    totalSeats: row.totalSeats ?? 40,
    takeawayEnabled: row.takeawayEnabled ?? true,
    wifiName: row.wifiName ?? "",
    wifiPassword: row.wifiPassword ?? "",
    instagramUrl: row.instagramUrl ?? "",
    googleMapsUrl: row.googleMapsUrl ?? "",
    googleReviewUrl: row.googleReviewUrl ?? "",
    telegramBotToken: row.telegramBotToken ?? "",
    telegramChatId: row.telegramChatId ?? "",
    adminPasswordHash: row.adminPasswordHash ?? null,
    kitchenPasswordHash: row.kitchenPasswordHash ?? null,
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function isPgUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === "23505" || err.cause?.code === "23505";
}

export function getStorageMode(): StorageMode {
  return isDatabaseConfigured() ? "neon" : "local";
}

/* -------------------------------------------------------------------------- */
/*                                 Menu Items                                 */
/* -------------------------------------------------------------------------- */

export async function listMenuItems(options?: {
  onlyAvailable?: boolean;
  onlyPreorder?: boolean;
}): Promise<{ items: MenuItemRecord[]; storage: StorageMode }> {
  const onlyAvailable = options?.onlyAvailable ?? false;
  const onlyPreorder = options?.onlyPreorder ?? false;
  const db = getDb();

  if (db) {
    const conditions = [];
    if (onlyAvailable) conditions.push(eq(menuItems.isAvailable, true));
    if (onlyPreorder) conditions.push(eq(menuItems.allowPreorder, true));

    const baseQuery = db
      .select()
      .from(menuItems)
      .orderBy(asc(menuItems.sortOrder), asc(menuItems.id));

    const rows =
      conditions.length === 0
        ? await baseQuery
        : conditions.length === 1
          ? await baseQuery.where(conditions[0])
          : await baseQuery.where(and(...conditions));

    return { items: rows.map(serializeMenuItem), storage: "neon" };
  }

  const local = await readLocalStore();
  const sorted = [...local.menuItems].sort((a, b) =>
    a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.id - b.id
  );
  const filtered = sorted.filter((item) => {
    if (onlyAvailable && !item.isAvailable) return false;
    if (onlyPreorder && !item.allowPreorder) return false;
    return true;
  });
  return { items: filtered, storage: "local" };
}

export async function createMenuItem(
  input: MenuItemInput
): Promise<MenuItemRecord> {
  const db = getDb();
  if (db) {
    try {
      const [created] = await db
        .insert(menuItems)
        .values({ ...input, updatedAt: new Date() })
        .returning();
      return serializeMenuItem(created);
    } catch (error) {
      if (isPgUniqueViolation(error)) throw new DuplicateSlugError(input.slug);
      throw error;
    }
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    if (local.menuItems.some((item) => item.slug === input.slug)) {
      throw new DuplicateSlugError(input.slug);
    }
    const ts = nowIso();
    const record: MenuItemRecord = {
      id: local.nextMenuId++,
      ...input,
      createdAt: ts,
      updatedAt: ts,
    };
    local.menuItems.push(record);
    await writeLocalStore(local);
    return record;
  });
}

export async function updateMenuItem(
  id: number,
  input: Partial<MenuItemInput>
): Promise<MenuItemRecord | null> {
  const db = getDb();
  if (db) {
    let prevImageUrl: string | null = null;
    if (input.imageUrl !== undefined) {
      const existing = await db
        .select({ imageUrl: menuItems.imageUrl })
        .from(menuItems)
        .where(eq(menuItems.id, id))
        .limit(1);
      prevImageUrl = existing[0]?.imageUrl ?? null;
    }
    try {
      const [updated] = await db
        .update(menuItems)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(menuItems.id, id))
        .returning();
      if (!updated) return null;
      if (prevImageUrl && prevImageUrl !== updated.imageUrl) {
        await deleteMediaAssetIfUnused(prevImageUrl).catch(() => {});
      }
      return serializeMenuItem(updated);
    } catch (error) {
      if (isPgUniqueViolation(error))
        throw new DuplicateSlugError(input.slug ?? "");
      throw error;
    }
  }

  let prevLocalImageUrl: string | null = null;
  const updated = await withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.menuItems.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    if (
      input.slug &&
      local.menuItems.some(
        (item) => item.slug === input.slug && item.id !== id
      )
    ) {
      throw new DuplicateSlugError(input.slug);
    }
    if (input.imageUrl !== undefined) {
      prevLocalImageUrl = local.menuItems[idx].imageUrl ?? null;
    }
    const next: MenuItemRecord = {
      ...local.menuItems[idx],
      ...input,
      updatedAt: nowIso(),
    };
    local.menuItems[idx] = next;
    await writeLocalStore(local);
    return next;
  });
  if (updated && prevLocalImageUrl && prevLocalImageUrl !== updated.imageUrl) {
    await deleteMediaAssetIfUnused(prevLocalImageUrl).catch(() => {});
  }
  return updated;
}

export async function deleteMenuItem(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(menuItems)
      .where(eq(menuItems.id, id))
      .returning({ id: menuItems.id, imageUrl: menuItems.imageUrl });
    if (deleted[0]?.imageUrl) {
      await deleteMediaAssetIfUnused(deleted[0].imageUrl).catch(() => {});
    }
    return deleted.length > 0;
  }

  const removedImageUrl = await withLocalLock(async () => {
    const local = await readLocalStore();
    const target = local.menuItems.find((item) => item.id === id);
    if (!target) return undefined;
    local.menuItems = local.menuItems.filter((item) => item.id !== id);
    await writeLocalStore(local);
    return target.imageUrl ?? null;
  });
  if (removedImageUrl === undefined) return false;
  if (removedImageUrl) {
    await deleteMediaAssetIfUnused(removedImageUrl).catch(() => {});
  }
  return true;
}

/* -------------------------------------------------------------------------- */
/*                                Reservations                                */
/* -------------------------------------------------------------------------- */

export async function listReservations(limit = 200): Promise<ReservationRecord[]> {
  const db = getDb();
  if (db) {
    const resRows = await db
      .select()
      .from(reservations)
      .orderBy(desc(reservations.createdAt), desc(reservations.id))
      .limit(limit);

    if (resRows.length === 0) return [];
    const ids = resRows.map((r) => r.id);
    const itemRows = await db
      .select()
      .from(reservationItems)
      .where(inArray(reservationItems.reservationId, ids))
      .orderBy(asc(reservationItems.id));

    const itemsByResId = new Map<number, ReservationItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsByResId.get(row.reservationId) ?? [];
      list.push(serializeReservationItem(row));
      itemsByResId.set(row.reservationId, list);
    }

    return resRows.map((row) =>
      serializeReservation(row, itemsByResId.get(row.id) ?? [])
    );
  }

  const local = await readLocalStore();
  return [...local.reservations]
    .sort((a, b) =>
      a.createdAt !== b.createdAt
        ? b.createdAt.localeCompare(a.createdAt)
        : b.id - a.id
    )
    .slice(0, limit);
}

export async function listUpcomingReservations(
  fromYmd: string,
  limit = 150
): Promise<ReservationRecord[]> {
  const safeLimit = Math.max(1, Math.min(500, limit));
  const db = getDb();
  if (db) {
    const resRows = await db
      .select()
      .from(reservations)
      .where(
        and(
          gte(reservations.reservationDate, fromYmd),
          notInArray(reservations.status, ["cancelled", "completed"])
        )
      )
      .orderBy(asc(reservations.reservationDate), asc(reservations.id))
      .limit(safeLimit);

    if (resRows.length === 0) return [];
    const ids = resRows.map((r) => r.id);
    const itemRows = await db
      .select()
      .from(reservationItems)
      .where(inArray(reservationItems.reservationId, ids))
      .orderBy(asc(reservationItems.id));

    const itemsByResId = new Map<number, ReservationItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsByResId.get(row.reservationId) ?? [];
      list.push(serializeReservationItem(row));
      itemsByResId.set(row.reservationId, list);
    }

    return resRows.map((row) =>
      serializeReservation(row, itemsByResId.get(row.id) ?? [])
    );
  }

  const local = await readLocalStore();
  return [...local.reservations]
    .filter(
      (r) =>
        r.reservationDate >= fromYmd &&
        r.status !== "cancelled" &&
        r.status !== "completed"
    )
    .sort((a, b) =>
      a.reservationDate !== b.reservationDate
        ? a.reservationDate.localeCompare(b.reservationDate)
        : a.id - b.id
    )
    .slice(0, safeLimit);
}

export async function countBookedGuestsNearSlot(
  reservationDate: string,
  windowHours = 2
): Promise<number> {
  const targetMs = parseRestaurantLocalDateMs(reservationDate);
  if (Number.isNaN(targetMs)) return 0;
  const windowMs = windowHours * 60 * 60 * 1000;

  const db = getDb();
  if (db) {
    const isIsoPrefix = /^\d{4}-\d{2}-\d{2}/.test(reservationDate);
    const whereClause = isIsoPrefix
      ? and(
          notInArray(reservations.status, ["cancelled", "completed"]),
          gte(
            reservations.reservationDate,
            new Date(targetMs - 86_400_000).toISOString().slice(0, 10)
          ),
          lte(
            reservations.reservationDate,
            new Date(targetMs + 2 * 86_400_000).toISOString().slice(0, 10)
          )
        )
      : notInArray(reservations.status, ["cancelled", "completed"]);

    const rows = await db
      .select({
        guests: reservations.guests,
        reservationDate: reservations.reservationDate,
      })
      .from(reservations)
      .where(whereClause);

    let sum = 0;
    for (const r of rows) {
      const ms = parseRestaurantLocalDateMs(r.reservationDate);
      if (Number.isNaN(ms)) continue;
      if (Math.abs(ms - targetMs) < windowMs) {
        sum += r.guests;
      }
    }
    return sum;
  }

  const local = await readLocalStore();
  let sum = 0;
  for (const r of local.reservations) {
    if (r.status === "cancelled" || r.status === "completed") continue;
    const ms = parseRestaurantLocalDateMs(r.reservationDate);
    if (Number.isNaN(ms)) continue;
    if (Math.abs(ms - targetMs) < windowMs) {
      sum += r.guests;
    }
  }
  return sum;
}

export async function createReservation(
  input: ReservationInput,
  capacityCheck?: { totalSeats: number; windowHours?: number }
): Promise<ReservationRecord> {
  const txDb = getTxDb();
  const status = input.status ?? "pending";
  const tableNumber = input.tableNumber ?? null;
  const internalNotes = input.internalNotes ?? null;
  const itemInputs = input.items ?? [];

  if (txDb) {
    return txDb.transaction(async (tx) => {
      if (capacityCheck && capacityCheck.totalSeats > 0) {
        const targetMs = parseRestaurantLocalDateMs(input.reservationDate);
        if (!Number.isNaN(targetMs)) {
          const ymd = input.reservationDate.slice(0, 10);
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${ymd}))`);
          const windowMs = (capacityCheck.windowHours ?? 2) * 60 * 60 * 1000;
          const rows = await tx
            .select({
              guests: reservations.guests,
              reservationDate: reservations.reservationDate,
            })
            .from(reservations)
            .where(
              and(
                notInArray(reservations.status, ["cancelled", "completed"]),
                gte(
                  reservations.reservationDate,
                  new Date(targetMs - 86_400_000).toISOString().slice(0, 10)
                ),
                lte(
                  reservations.reservationDate,
                  new Date(targetMs + 2 * 86_400_000).toISOString().slice(0, 10)
                )
              )
            );
          let bookedNearby = 0;
          for (const r of rows) {
            const ms = parseRestaurantLocalDateMs(r.reservationDate);
            if (!Number.isNaN(ms) && Math.abs(ms - targetMs) < windowMs) {
              bookedNearby += r.guests;
            }
          }
          if (bookedNearby + input.guests > capacityCheck.totalSeats) {
            throw new CapacityExceededError();
          }
        }
      }

      const [created] = await tx
        .insert(reservations)
        .values({
          guestName: input.guestName,
          email: input.email,
          phone: input.phone,
          guests: input.guests,
          reservationDate: input.reservationDate,
          notes: input.notes,
          locale: input.locale,
          status,
          tableNumber,
          internalNotes,
          updatedAt: new Date(),
        })
        .returning();

      let savedItems: ReservationItemRecord[] = [];
      if (itemInputs.length > 0) {
        const insertedItems = await tx
          .insert(reservationItems)
          .values(
            itemInputs.map((item) => ({
              reservationId: created.id,
              ...item,
            }))
          )
          .returning();
        savedItems = insertedItems.map(serializeReservationItem);
      }
      return serializeReservation(created, savedItems);
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    if (capacityCheck && capacityCheck.totalSeats > 0) {
      const targetMs = parseRestaurantLocalDateMs(input.reservationDate);
      if (!Number.isNaN(targetMs)) {
        const windowMs = (capacityCheck.windowHours ?? 2) * 60 * 60 * 1000;
        let bookedNearby = 0;
        for (const r of local.reservations) {
          if (r.status === "cancelled" || r.status === "completed") continue;
          const ms = parseRestaurantLocalDateMs(r.reservationDate);
          if (!Number.isNaN(ms) && Math.abs(ms - targetMs) < windowMs) {
            bookedNearby += r.guests;
          }
        }
        if (bookedNearby + input.guests > capacityCheck.totalSeats) {
          throw new CapacityExceededError();
        }
      }
    }
    const ts = nowIso();
    const reservationId = local.nextReservationId++;
    const savedItems: ReservationItemRecord[] = itemInputs.map((item) => ({
      id: local.nextReservationItemId++,
      reservationId,
      ...item,
    }));
    const record: ReservationRecord = {
      id: reservationId,
      guestName: input.guestName,
      email: input.email,
      phone: input.phone,
      guests: input.guests,
      reservationDate: input.reservationDate,
      notes: input.notes,
      locale: input.locale,
      status,
      tableNumber,
      internalNotes,
      items: savedItems,
      totalGel: computeItemsTotal(savedItems),
      createdAt: ts,
      updatedAt: ts,
    };
    local.reservations.unshift(record);
    await writeLocalStore(local);
    return record;
  });
}

export async function updateReservation(
  id: number,
  input: Partial<Omit<ReservationInput, "items">>
): Promise<ReservationRecord | null> {
  const db = getDb();
  if (db) {
    const [updated] = await db
      .update(reservations)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(reservations.id, id))
      .returning();
    if (!updated) return null;
    const itemRows = await db
      .select()
      .from(reservationItems)
      .where(eq(reservationItems.reservationId, id))
      .orderBy(asc(reservationItems.id));
    return serializeReservation(
      updated,
      itemRows.map(serializeReservationItem)
    );
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.reservations.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const existing = local.reservations[idx];
    const updated: ReservationRecord = {
      ...existing,
      ...input,
      items: existing.items,
      totalGel: computeItemsTotal(existing.items),
      updatedAt: nowIso(),
    };
    local.reservations[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function deleteReservation(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(reservations)
      .where(eq(reservations.id, id))
      .returning({ id: reservations.id });
    return deleted.length > 0;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const prevLen = local.reservations.length;
    local.reservations = local.reservations.filter((r) => r.id !== id);
    if (local.reservations.length === prevLen) return false;
    await writeLocalStore(local);
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/*                              Restaurant Tables                             */
/* -------------------------------------------------------------------------- */

export async function listTables(): Promise<TableRecord[]> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(restaurantTables)
      .orderBy(asc(restaurantTables.code), asc(restaurantTables.id));
    return rows.map(serializeTable);
  }
  const local = await readLocalStore();
  return [...local.tables].sort((a, b) => a.code.localeCompare(b.code));
}

export async function getTableById(id: number): Promise<TableRecord | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(restaurantTables)
      .where(eq(restaurantTables.id, id))
      .limit(1);
    return rows[0] ? serializeTable(rows[0]) : null;
  }
  const local = await readLocalStore();
  return local.tables.find((t) => t.id === id) ?? null;
}

export async function getTableByToken(
  qrToken: string
): Promise<TableRecord | null> {
  const trimmed = qrToken.trim();
  if (!trimmed) return null;
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(restaurantTables)
      .where(eq(restaurantTables.qrToken, trimmed))
      .limit(1);
    return rows[0] ? serializeTable(rows[0]) : null;
  }
  const local = await readLocalStore();
  return local.tables.find((t) => t.qrToken === trimmed) ?? null;
}

export async function createTable(input: TableInput): Promise<TableRecord> {
  const qrToken = generateQrToken();
  const tablePin = input.tablePin?.trim() || null;
  const db = getDb();
  if (db) {
    try {
      const [created] = await db
        .insert(restaurantTables)
        .values({
          code: input.code,
          name: input.name,
          seats: input.seats,
          isActive: input.isActive,
          tablePin,
          qrToken,
          updatedAt: new Date(),
        })
        .returning();
      return serializeTable(created);
    } catch (error) {
      if (isPgUniqueViolation(error))
        throw new DuplicateTableCodeError(input.code);
      throw error;
    }
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    if (
      local.tables.some(
        (t) => t.code.toLowerCase() === input.code.toLowerCase()
      )
    ) {
      throw new DuplicateTableCodeError(input.code);
    }
    const ts = nowIso();
    const record: TableRecord = {
      id: local.nextTableId++,
      code: input.code,
      name: input.name,
      seats: input.seats,
      isActive: input.isActive,
      tablePin,
      internalNote: null,
      qrToken,
      createdAt: ts,
      updatedAt: ts,
    };
    local.tables.push(record);
    await writeLocalStore(local);
    return record;
  });
}

export async function updateTable(
  id: number,
  input: Partial<TableInput>
): Promise<TableRecord | null> {
  const db = getDb();
  if (db) {
    try {
      const [updated] = await db
        .update(restaurantTables)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(restaurantTables.id, id))
        .returning();
      return updated ? serializeTable(updated) : null;
    } catch (error) {
      if (isPgUniqueViolation(error))
        throw new DuplicateTableCodeError(input.code ?? "");
      throw error;
    }
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tables.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    if (
      input.code &&
      local.tables.some(
        (t) =>
          t.id !== id && t.code.toLowerCase() === input.code!.toLowerCase()
      )
    ) {
      throw new DuplicateTableCodeError(input.code);
    }
    const updated: TableRecord = {
      ...local.tables[idx],
      ...input,
      updatedAt: nowIso(),
    };
    local.tables[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function regenerateTableQr(
  id: number
): Promise<TableRecord | null> {
  const newToken = generateQrToken();
  const db = getDb();
  if (db) {
    const [updated] = await db
      .update(restaurantTables)
      .set({ qrToken: newToken, updatedAt: new Date() })
      .where(eq(restaurantTables.id, id))
      .returning();
    return updated ? serializeTable(updated) : null;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tables.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const updated: TableRecord = {
      ...local.tables[idx],
      qrToken: newToken,
      updatedAt: nowIso(),
    };
    local.tables[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function deleteTable(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(restaurantTables)
      .where(eq(restaurantTables.id, id))
      .returning({ id: restaurantTables.id });
    return deleted.length > 0;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const prevLen = local.tables.length;
    local.tables = local.tables.filter((t) => t.id !== id);
    if (local.tables.length === prevLen) return false;
    // Mirror Postgres ON DELETE SET NULL on orders and service requests
    local.tableOrders = local.tableOrders.map((o) =>
      o.tableId === id ? { ...o, tableId: null } : o
    );
    local.serviceRequests = local.serviceRequests.map((r) =>
      r.tableId === id ? { ...r, tableId: null } : r
    );
    await writeLocalStore(local);
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/*                                Table Orders                                */
/* -------------------------------------------------------------------------- */

export async function listTableOrders(options?: {
  limit?: number;
  includeHistory?: boolean;
}): Promise<TableOrderRecord[]> {
  const limit = Math.max(1, Math.min(500, options?.limit ?? 200));
  const includeHistory = options?.includeHistory ?? true;
  const db = getDb();
  if (db) {
    const orderRows = await db
      .select()
      .from(tableOrders)
      .orderBy(desc(tableOrders.createdAt), desc(tableOrders.id))
      .limit(limit);

    if (orderRows.length === 0) return [];
    const ids = orderRows.map((r) => r.id);

    const [itemRows, historyRows] = await Promise.all([
      db
        .select()
        .from(tableOrderItems)
        .where(inArray(tableOrderItems.orderId, ids))
        .orderBy(asc(tableOrderItems.id)),
      includeHistory
        ? db
            .select()
            .from(tableOrderStatusHistory)
            .where(inArray(tableOrderStatusHistory.orderId, ids))
            .orderBy(
              asc(tableOrderStatusHistory.createdAt),
              asc(tableOrderStatusHistory.id)
            )
        : Promise.resolve([]),
    ]);

    const itemsByOrderId = new Map<number, TableOrderItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsByOrderId.get(row.orderId) ?? [];
      list.push(serializeTableOrderItem(row));
      itemsByOrderId.set(row.orderId, list);
    }

    const historyByOrderId = new Map<number, OrderStatusHistoryRecord[]>();
    for (const row of historyRows) {
      const list = historyByOrderId.get(row.orderId) ?? [];
      list.push(serializeHistory(row));
      historyByOrderId.set(row.orderId, list);
    }

    return orderRows.map((row) =>
      serializeTableOrder(
        row,
        itemsByOrderId.get(row.id) ?? [],
        historyByOrderId.get(row.id) ?? []
      )
    );
  }

  const local = await readLocalStore();
  return [...local.tableOrders]
    .sort((a, b) =>
      a.createdAt !== b.createdAt
        ? b.createdAt.localeCompare(a.createdAt)
        : b.id - a.id
    )
    .slice(0, limit);
}

async function hydrateOrderRows(
  orderRows: TableOrder[],
  includeHistory: boolean
): Promise<TableOrderRecord[]> {
  const db = getDb();
  if (!db || orderRows.length === 0) return [];
  const ids = orderRows.map((r) => r.id);
  const [itemRows, historyRows] = await Promise.all([
    db
      .select()
      .from(tableOrderItems)
      .where(inArray(tableOrderItems.orderId, ids))
      .orderBy(asc(tableOrderItems.id)),
    includeHistory
      ? db
          .select()
          .from(tableOrderStatusHistory)
          .where(inArray(tableOrderStatusHistory.orderId, ids))
          .orderBy(
            asc(tableOrderStatusHistory.createdAt),
            asc(tableOrderStatusHistory.id)
          )
      : Promise.resolve([]),
  ]);

  const itemsByOrderId = new Map<number, TableOrderItemRecord[]>();
  for (const row of itemRows) {
    const list = itemsByOrderId.get(row.orderId) ?? [];
    list.push(serializeTableOrderItem(row));
    itemsByOrderId.set(row.orderId, list);
  }

  const historyByOrderId = new Map<number, OrderStatusHistoryRecord[]>();
  for (const row of historyRows) {
    const list = historyByOrderId.get(row.orderId) ?? [];
    list.push(serializeHistory(row));
    historyByOrderId.set(row.orderId, list);
  }

  return orderRows.map((row) =>
    serializeTableOrder(
      row,
      itemsByOrderId.get(row.id) ?? [],
      historyByOrderId.get(row.id) ?? []
    )
  );
}

export async function listKitchenOrders(completedLimit = 50): Promise<TableOrderRecord[]> {
  const db = getDb();
  if (db) {
    const [activeRows, recentDoneRows] = await Promise.all([
      db
        .select()
        .from(tableOrders)
        .where(notInArray(tableOrders.status, ["SERVED", "CANCELLED"]))
        .orderBy(desc(tableOrders.createdAt), desc(tableOrders.id)),
      db
        .select()
        .from(tableOrders)
        .where(inArray(tableOrders.status, ["SERVED", "CANCELLED"]))
        .orderBy(desc(tableOrders.updatedAt), desc(tableOrders.id))
        .limit(Math.max(1, Math.min(200, completedLimit))),
    ]);
    return hydrateOrderRows([...activeRows, ...recentDoneRows], false);
  }

  const local = await readLocalStore();
  const active = local.tableOrders
    .filter((o) => o.status !== "SERVED" && o.status !== "CANCELLED")
    .sort((a, b) =>
      a.createdAt !== b.createdAt
        ? b.createdAt.localeCompare(a.createdAt)
        : b.id - a.id
    );
  const done = local.tableOrders
    .filter((o) => o.status === "SERVED" || o.status === "CANCELLED")
    .sort((a, b) =>
      a.updatedAt !== b.updatedAt
        ? b.updatedAt.localeCompare(a.updatedAt)
        : b.id - a.id
    )
    .slice(0, Math.max(1, Math.min(200, completedLimit)));
  return [...active, ...done];
}

export async function listActiveWaiterOrders(): Promise<TableOrderRecord[]> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(tableOrders)
      .where(
        or(
          notInArray(tableOrders.status, ["SERVED", "CANCELLED"]),
          and(
            eq(tableOrders.paymentStatus, "UNPAID"),
            ne(tableOrders.status, "CANCELLED")
          )
        )
      )
      .orderBy(desc(tableOrders.createdAt), desc(tableOrders.id));
    return hydrateOrderRows(rows, false);
  }

  const local = await readLocalStore();
  return local.tableOrders
    .filter(
      (o) =>
        (o.status !== "SERVED" && o.status !== "CANCELLED") ||
        (o.paymentStatus === "UNPAID" && o.status !== "CANCELLED")
    )
    .sort((a, b) =>
      a.createdAt !== b.createdAt
        ? b.createdAt.localeCompare(a.createdAt)
        : b.id - a.id
    );
}

export async function verifyOrderBelongsToTable(
  orderId: number,
  tableId: number
): Promise<boolean> {
  if (!Number.isInteger(orderId) || orderId <= 0) return false;
  const db = getDb();
  if (db) {
    const rows = await db
      .select({ id: tableOrders.id })
      .from(tableOrders)
      .where(and(eq(tableOrders.id, orderId), eq(tableOrders.tableId, tableId)))
      .limit(1);
    return rows.length > 0;
  }
  const local = await readLocalStore();
  return local.tableOrders.some((o) => o.id === orderId && o.tableId === tableId);
}

export async function listActiveUnpaidOrdersForTable(
  tableId: number
): Promise<TableOrderRecord[]> {
  const db = getDb();
  if (db) {
    const orderRows = await db
      .select()
      .from(tableOrders)
      .where(
        and(
          eq(tableOrders.tableId, tableId),
          eq(tableOrders.orderType, "DINE_IN"),
          eq(tableOrders.paymentStatus, "UNPAID"),
          ne(tableOrders.status, "CANCELLED")
        )
      )
      .orderBy(desc(tableOrders.createdAt), desc(tableOrders.id))
      .limit(30);

    if (orderRows.length === 0) return [];
    const ids = orderRows.map((o) => o.id);
    const itemRows = await db
      .select()
      .from(tableOrderItems)
      .where(inArray(tableOrderItems.orderId, ids))
      .orderBy(asc(tableOrderItems.id));

    const itemsByOrderId = new Map<number, TableOrderItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsByOrderId.get(row.orderId) ?? [];
      list.push(serializeTableOrderItem(row));
      itemsByOrderId.set(row.orderId, list);
    }

    return orderRows.map((row) =>
      serializeTableOrder(row, itemsByOrderId.get(row.id) ?? [], [])
    );
  }

  const local = await readLocalStore();
  return local.tableOrders
    .filter(
      (o) =>
        o.tableId === tableId &&
        o.orderType === "DINE_IN" &&
        o.status !== "CANCELLED" &&
        o.paymentStatus === "UNPAID"
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);
}

export async function getTableOrderByNumberAndToken(
  orderNumber: string,
  qrToken: string
): Promise<TableOrderRecord | null> {
  const table = await getTableByToken(qrToken);
  if (!table) return null;

  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(tableOrders)
      .where(
        and(
          eq(tableOrders.orderNumber, orderNumber),
          eq(tableOrders.tableId, table.id)
        )
      )
      .limit(1);

    if (!rows[0]) return null;
    const [itemRows, historyRows] = await Promise.all([
      db
        .select()
        .from(tableOrderItems)
        .where(eq(tableOrderItems.orderId, rows[0].id))
        .orderBy(asc(tableOrderItems.id)),
      db
        .select()
        .from(tableOrderStatusHistory)
        .where(eq(tableOrderStatusHistory.orderId, rows[0].id))
        .orderBy(asc(tableOrderStatusHistory.id)),
    ]);

    return serializeTableOrder(
      rows[0],
      itemRows.map(serializeTableOrderItem),
      historyRows.map(serializeHistory)
    );
  }

  const local = await readLocalStore();
  return (
    local.tableOrders.find(
      (o) => o.orderNumber === orderNumber && o.tableId === table.id
    ) ?? null
  );
}

export async function createTableOrder(
  input: TableOrderInput
): Promise<TableOrderRecord> {
  const orderType: OrderType =
    input.orderType === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN";
  const subtotalNum = Number(computeItemsTotal(input.items));
  const feePct =
    orderType === "TAKEAWAY"
      ? 0
      : Math.max(0, Math.min(30, input.serviceChargePercent ?? 0));
  const totals = computeServiceCharge(subtotalNum, feePct);
  const txDb = getTxDb();

  if (txDb) {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      const orderNumber = generateOrderNumber();
      try {
        const record = await txDb.transaction(async (tx) => {
          const [created] = await tx
            .insert(tableOrders)
            .values({
              orderNumber,
              orderType,
              tableId: input.tableId,
              tableCode: input.tableCode,
              tableName: input.tableName,
              guestName: input.guestName,
              guestPhone: input.guestPhone ?? null,
              notes: input.notes,
              locale: input.locale,
              status: "NEW",
              version: 1,
              subtotalGel: totals.subtotalGel,
              serviceChargePercent: feePct,
              serviceChargeGel: totals.serviceChargeGel,
              totalGel: totals.totalGel,
              paymentStatus: "UNPAID",
              updatedAt: new Date(),
            })
            .returning();

          const insertedItems = await tx
            .insert(tableOrderItems)
            .values(
              input.items.map((item) => ({
                orderId: created.id,
                ...item,
              }))
            )
            .returning();

          const [hist] = await tx
            .insert(tableOrderStatusHistory)
            .values({
              orderId: created.id,
              fromStatus: null,
              toStatus: "NEW",
              changedByName:
                input.createdByName ||
                input.guestName ||
                (orderType === "TAKEAWAY" ? "Takeaway Guest" : `Table ${input.tableCode}`),
              changedByRole: input.createdByRole || "customer",
              note:
                input.createdNote ||
                (orderType === "TAKEAWAY"
                  ? "Takeaway order placed online"
                  : "Order placed via table QR code"),
            })
            .returning();

          return serializeTableOrder(
            created,
            insertedItems.map(serializeTableOrderItem),
            [serializeHistory(hist)]
          );
        });
        return record;
      } catch (err) {
        if (isPgUniqueViolation(err) && attempt < 2) {
          lastError = err;
          continue;
        }
        throw err;
      }
    }
    throw lastError ?? new Error("Failed to generate unique order number.");
  }

  const record = await withLocalLock(async () => {
    const local = await readLocalStore();
    const ts = nowIso();
    const orderId = local.nextOrderId++;
    let orderNumber = generateOrderNumber();
    let tries = 0;
    while (local.tableOrders.some((o) => o.orderNumber === orderNumber) && tries < 10) {
      orderNumber = generateOrderNumber();
      tries++;
    }
    const savedItems: TableOrderItemRecord[] = input.items.map((item) => ({
      id: local.nextOrderItemId++,
      orderId,
      ...item,
    }));
    const hist: OrderStatusHistoryRecord = {
      id: local.nextHistoryId++,
      orderId,
      fromStatus: null,
      toStatus: "NEW",
      changedByName:
        input.createdByName ||
        input.guestName ||
        (orderType === "TAKEAWAY" ? "Takeaway Guest" : `Table ${input.tableCode}`),
      changedByRole: input.createdByRole || "customer",
      note:
        input.createdNote ||
        (orderType === "TAKEAWAY"
          ? "Takeaway order placed online"
          : "Order placed via table QR code"),
      createdAt: ts,
    };
    const created: TableOrderRecord = {
      id: orderId,
      orderNumber,
      orderType,
      tableId: input.tableId,
      tableCode: input.tableCode,
      tableName: input.tableName,
      guestName: input.guestName,
      guestPhone: input.guestPhone ?? null,
      notes: input.notes,
      locale: input.locale,
      status: "NEW",
      version: 1,
      subtotalGel: totals.subtotalGel,
      serviceChargePercent: feePct,
      serviceChargeGel: totals.serviceChargeGel,
      totalGel: totals.totalGel,
      paymentStatus: "UNPAID",
      paymentMethod: null,
      paidAt: null,
      paidByWaiterId: null,
      paidByName: null,
      acceptedAt: null,
      preparingAt: null,
      readyAt: null,
      servedAt: null,
      cancelledAt: null,
      servedBy: null,
      servedByRole: null,
      servedByWaiterId: null,
      items: savedItems,
      history: [hist],
      createdAt: ts,
      updatedAt: ts,
    };
    local.tableOrders.unshift(created);
    await writeLocalStore(local);
    return created;
  });

  return record;
}

export async function markOrderPaid(
  id: number,
  paymentMethod: PaymentMethod
): Promise<TableOrderRecord | null> {
  const db = getDb();
  if (db) {
    const ts = new Date();
    const [updated] = await db
      .update(tableOrders)
      .set({
        paymentStatus: "PAID",
        paymentMethod,
        paidAt: ts,
        updatedAt: ts,
      })
      .where(eq(tableOrders.id, id))
      .returning();
    if (!updated) return null;
    const [itemRows, historyRows] = await Promise.all([
      db
        .select()
        .from(tableOrderItems)
        .where(eq(tableOrderItems.orderId, id))
        .orderBy(asc(tableOrderItems.id)),
      db
        .select()
        .from(tableOrderStatusHistory)
        .where(eq(tableOrderStatusHistory.orderId, id))
        .orderBy(asc(tableOrderStatusHistory.id)),
    ]);
    return serializeTableOrder(
      updated,
      itemRows.map(serializeTableOrderItem),
      historyRows.map(serializeHistory)
    );
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tableOrders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    const ts = nowIso();
    const updated: TableOrderRecord = {
      ...local.tableOrders[idx],
      paymentStatus: "PAID",
      paymentMethod,
      paidAt: ts,
      updatedAt: ts,
    };
    local.tableOrders[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function closeTableTab(
  tableId: number,
  paymentMethod: PaymentMethod
): Promise<number> {
  const db = getDb();
  if (db) {
    const ts = new Date();
    const rows = await db
      .update(tableOrders)
      .set({
        paymentStatus: "PAID",
        paymentMethod,
        paidAt: ts,
        updatedAt: ts,
      })
      .where(
        and(
          eq(tableOrders.tableId, tableId),
          eq(tableOrders.paymentStatus, "UNPAID"),
          ne(tableOrders.status, "CANCELLED")
        )
      )
      .returning({ id: tableOrders.id });
    return rows.length;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const ts = nowIso();
    let updatedCount = 0;
    local.tableOrders = local.tableOrders.map((o) => {
      if (
        o.tableId === tableId &&
        o.paymentStatus === "UNPAID" &&
        o.status !== "CANCELLED"
      ) {
        updatedCount++;
        return {
          ...o,
          paymentStatus: "PAID",
          paymentMethod,
          paidAt: ts,
          updatedAt: ts,
        };
      }
      return o;
    });
    if (updatedCount > 0) await writeLocalStore(local);
    return updatedCount;
  });
}

export type TransitionOrderInput = {
  id: number;
  toStatus: OrderStatus;
  actorRole: StaffRole;
  actorName: string;
  actorWaiterId?: number | null;
  expectedStatus?: OrderStatus;
  expectedVersion?: number;
  note?: string | null;
};

export async function transitionTableOrderStatus(
  input: TransitionOrderInput
): Promise<TableOrderRecord | null> {
  const txDb = getTxDb();

  if (txDb) {
    const record = await txDb.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(tableOrders)
        .where(eq(tableOrders.id, input.id))
        .for("update");

      if (!current) return null;

      const currentStatus = normalizeOrderStatus(current.status);

      if (input.expectedStatus && currentStatus !== input.expectedStatus) {
        throw new OrderConflictError();
      }
      if (
        input.expectedVersion !== undefined &&
        current.version !== input.expectedVersion
      ) {
        throw new OrderConflictError();
      }

      if (input.toStatus === "CANCELLED" && current.paymentStatus === "PAID") {
        throw new PaidOrderModificationError(
          "Paid orders cannot be cancelled without refund handling."
        );
      }

      const check = canRolePerformTransition(
        input.actorRole,
        currentStatus,
        input.toStatus
      );
      if (!check.ok) {
        if (check.reason === "invalid_transition") {
          throw new InvalidTransitionError(currentStatus, input.toStatus);
        }
        throw new ForbiddenRoleError(
          input.actorRole,
          currentStatus,
          input.toStatus
        );
      }

      const ts = new Date();
      const timestampPatch: Record<string, Date | string | number | null> = {
        status: input.toStatus,
        updatedAt: ts,
      };
      if (input.toStatus === "ACCEPTED") timestampPatch.acceptedAt = ts;
      if (input.toStatus === "PREPARING") timestampPatch.preparingAt = ts;
      if (input.toStatus === "READY") timestampPatch.readyAt = ts;
      if (input.toStatus === "SERVED") {
        timestampPatch.servedAt = ts;
        timestampPatch.servedBy = input.actorName;
        timestampPatch.servedByRole = input.actorRole;
        timestampPatch.servedByWaiterId = input.actorWaiterId ?? null;
      }
      if (input.toStatus === "CANCELLED") timestampPatch.cancelledAt = ts;

      const [updated] = await tx
        .update(tableOrders)
        .set({
          ...timestampPatch,
          version: current.version + 1,
        })
        .where(eq(tableOrders.id, input.id))
        .returning();

      await tx.insert(tableOrderStatusHistory).values({
        orderId: input.id,
        fromStatus: currentStatus,
        toStatus: input.toStatus,
        changedByName: input.actorName,
        changedByRole: input.actorRole,
        note: input.note ?? null,
      });

      const [itemRows, historyRows] = await Promise.all([
        tx
          .select()
          .from(tableOrderItems)
          .where(eq(tableOrderItems.orderId, input.id))
          .orderBy(asc(tableOrderItems.id)),
        tx
          .select()
          .from(tableOrderStatusHistory)
          .where(eq(tableOrderStatusHistory.orderId, input.id))
          .orderBy(asc(tableOrderStatusHistory.id)),
      ]);

      return serializeTableOrder(
        updated,
        itemRows.map(serializeTableOrderItem),
        historyRows.map(serializeHistory)
      );
    });

    return record;
  }

  const record = await withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tableOrders.findIndex((o) => o.id === input.id);
    if (idx === -1) return null;

    const current = local.tableOrders[idx];
    const currentStatus = normalizeOrderStatus(current.status);

    if (input.expectedStatus && currentStatus !== input.expectedStatus) {
      throw new OrderConflictError();
    }
    if (
      input.expectedVersion !== undefined &&
      current.version !== input.expectedVersion
    ) {
      throw new OrderConflictError();
    }

    if (input.toStatus === "CANCELLED" && current.paymentStatus === "PAID") {
      throw new PaidOrderModificationError(
        "Paid orders cannot be cancelled without refund handling."
      );
    }

    const check = canRolePerformTransition(
      input.actorRole,
      currentStatus,
      input.toStatus
    );
    if (!check.ok) {
      if (check.reason === "invalid_transition") {
        throw new InvalidTransitionError(currentStatus, input.toStatus);
      }
      throw new ForbiddenRoleError(
        input.actorRole,
        currentStatus,
        input.toStatus
      );
    }

    const ts = nowIso();
    const hist: OrderStatusHistoryRecord = {
      id: local.nextHistoryId++,
      orderId: current.id,
      fromStatus: currentStatus,
      toStatus: input.toStatus,
      changedByName: input.actorName,
      changedByRole: input.actorRole,
      note: input.note ?? null,
      createdAt: ts,
    };

    const updated: TableOrderRecord = {
      ...current,
      status: input.toStatus,
      version: current.version + 1,
      acceptedAt: input.toStatus === "ACCEPTED" ? ts : current.acceptedAt,
      preparingAt: input.toStatus === "PREPARING" ? ts : current.preparingAt,
      readyAt: input.toStatus === "READY" ? ts : current.readyAt,
      servedAt: input.toStatus === "SERVED" ? ts : current.servedAt,
      cancelledAt: input.toStatus === "CANCELLED" ? ts : current.cancelledAt,
      servedBy:
        input.toStatus === "SERVED" ? input.actorName : current.servedBy,
      servedByRole:
        input.toStatus === "SERVED" ? input.actorRole : current.servedByRole,
      servedByWaiterId:
        input.toStatus === "SERVED"
          ? input.actorWaiterId ?? null
          : current.servedByWaiterId,
      history: [...current.history, hist],
      updatedAt: ts,
    };

    local.tableOrders[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });

  return record;
}

export async function deleteTableOrder(id: number): Promise<boolean> {
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: tableOrders.id,
          status: tableOrders.status,
          paymentStatus: tableOrders.paymentStatus,
        })
        .from(tableOrders)
        .where(eq(tableOrders.id, id))
        .for("update");

      if (!existing) return false;
      if (normalizeOrderStatus(existing.status) === "SERVED") {
        throw new CompletedOrderDeleteError();
      }
      if (existing.paymentStatus === "PAID") {
        throw new PaidOrderModificationError(
          "Paid orders cannot be deleted."
        );
      }

      const deleted = await tx
        .delete(tableOrders)
        .where(eq(tableOrders.id, id))
        .returning({ id: tableOrders.id });

      return deleted.length > 0;
    });
  }

  const deletedMeta = await withLocalLock(async () => {
    const local = await readLocalStore();
    const target = local.tableOrders.find((o) => o.id === id);
    if (!target) return null;
    if (normalizeOrderStatus(target.status) === "SERVED") {
      throw new CompletedOrderDeleteError();
    }
    if (target.paymentStatus === "PAID") {
      throw new PaidOrderModificationError("Paid orders cannot be deleted.");
    }
    local.tableOrders = local.tableOrders.filter((o) => o.id !== id);
    await writeLocalStore(local);
    return target;
  });

  return deletedMeta !== null;
}

function sanitizeEtagPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._:-]/g, "_");
}

export async function getOrdersVersionTag(): Promise<string> {
  const db = getDb();
  if (db) {
    const result = await db.execute(sql`
      SELECT
        COUNT(*)::text AS cnt,
        COALESCE(MAX(updated_at), to_timestamp(0))::text AS max_upd,
        COALESCE(SUM(version), 0)::text AS sum_ver
      FROM table_orders
    `);
    const row = (result.rows?.[0] ?? null) as
      | { cnt?: string; max_upd?: string; sum_ver?: string }
      | null;
    const cnt = sanitizeEtagPart(String(row?.cnt ?? "0"));
    const maxUpd = sanitizeEtagPart(String(row?.max_upd ?? "0"));
    const sumVer = sanitizeEtagPart(String(row?.sum_ver ?? "0"));
    return `W/"orders-${cnt}-${maxUpd}-${sumVer}"`;
  }

  const local = await readLocalStore();
  let maxUpd = "";
  let sumVer = 0;
  for (const o of local.tableOrders) {
    if (o.updatedAt > maxUpd) maxUpd = o.updatedAt;
    sumVer += o.version;
  }
  return `W/"orders-${local.tableOrders.length}-${sanitizeEtagPart(maxUpd || "0")}-${sumVer}"`;
}

export async function getServiceRequestsVersionTag(): Promise<string> {
  const db = getDb();
  if (db) {
    const result = await db.execute(sql`
      SELECT
        COUNT(*)::text AS cnt,
        COALESCE(MAX(created_at), to_timestamp(0))::text AS max_crt,
        COALESCE(MAX(accepted_at), to_timestamp(0))::text AS max_acc,
        COALESCE(MAX(resolved_at), to_timestamp(0))::text AS max_res
      FROM service_requests
    `);
    const row = (result.rows?.[0] ?? null) as
      | { cnt?: string; max_crt?: string; max_acc?: string; max_res?: string }
      | null;
    const cnt = sanitizeEtagPart(String(row?.cnt ?? "0"));
    const maxCrt = sanitizeEtagPart(String(row?.max_crt ?? "0"));
    const maxAcc = sanitizeEtagPart(String(row?.max_acc ?? "0"));
    const maxRes = sanitizeEtagPart(String(row?.max_res ?? "0"));
    return `W/"calls-${cnt}-${maxCrt}-${maxAcc}-${maxRes}"`;
  }

  const local = await readLocalStore();
  let maxCrt = "";
  let maxAcc = "";
  let maxRes = "";
  for (const r of local.serviceRequests) {
    if (r.createdAt > maxCrt) maxCrt = r.createdAt;
    if (r.acceptedAt && r.acceptedAt > maxAcc) maxAcc = r.acceptedAt;
    if (r.resolvedAt && r.resolvedAt > maxRes) maxRes = r.resolvedAt;
  }
  return `W/"calls-${local.serviceRequests.length}-${sanitizeEtagPart(maxCrt || "0")}-${sanitizeEtagPart(maxAcc || "0")}-${sanitizeEtagPart(maxRes || "0")}"`;
}

export async function getWaiterBoardVersionTag(waiterId: number): Promise<string> {
  const db = getDb();
  if (db) {
    const result = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::text || ':' || COALESCE(MAX(updated_at), to_timestamp(0))::text || ':' || COALESCE(SUM(version), 0)::text FROM table_orders) AS ord_sig,
        (SELECT COUNT(*)::text || ':' || COALESCE(MAX(created_at), to_timestamp(0))::text || ':' || COALESCE(MAX(accepted_at), to_timestamp(0))::text || ':' || COALESCE(MAX(resolved_at), to_timestamp(0))::text FROM service_requests) AS req_sig,
        (SELECT COUNT(*)::text || ':' || COALESCE(MAX(updated_at), to_timestamp(0))::text FROM reservations) AS res_sig,
        (SELECT COUNT(*)::text || ':' || COALESCE(MAX(updated_at), to_timestamp(0))::text FROM restaurant_tables) AS tbl_sig,
        (SELECT COUNT(*)::text || ':' || COALESCE(MAX(created_at), to_timestamp(0))::text FROM waiter_activity WHERE waiter_id = ${waiterId}) AS act_sig
    `);
    const row = (result.rows?.[0] ?? null) as Record<string, string | undefined> | null;
    const raw = [
      row?.ord_sig ?? "0",
      row?.req_sig ?? "0",
      row?.res_sig ?? "0",
      row?.tbl_sig ?? "0",
      row?.act_sig ?? "0",
    ].join("|");
    return `W/"waiter-${waiterId}-${sanitizeEtagPart(raw)}"`;
  }

  const local = await readLocalStore();
  let maxOrdUpd = "";
  let sumOrdVer = 0;
  for (const o of local.tableOrders) {
    if (o.updatedAt > maxOrdUpd) maxOrdUpd = o.updatedAt;
    sumOrdVer += o.version;
  }
  let maxReqCrt = "";
  let maxReqAcc = "";
  let maxReqRes = "";
  for (const r of local.serviceRequests) {
    if (r.createdAt > maxReqCrt) maxReqCrt = r.createdAt;
    if (r.acceptedAt && r.acceptedAt > maxReqAcc) maxReqAcc = r.acceptedAt;
    if (r.resolvedAt && r.resolvedAt > maxReqRes) maxReqRes = r.resolvedAt;
  }
  let maxResUpd = "";
  for (const r of local.reservations) {
    if (r.updatedAt > maxResUpd) maxResUpd = r.updatedAt;
  }
  let maxTblUpd = "";
  for (const t of local.tables) {
    if (t.updatedAt > maxTblUpd) maxTblUpd = t.updatedAt;
  }
  let actCount = 0;
  let maxActCrt = "";
  for (const a of local.waiterActivity) {
    if (a.waiterId === waiterId) {
      actCount++;
      if (a.createdAt > maxActCrt) maxActCrt = a.createdAt;
    }
  }
  const raw = [
    `${local.tableOrders.length}:${maxOrdUpd}:${sumOrdVer}`,
    `${local.serviceRequests.length}:${maxReqCrt}:${maxReqAcc}:${maxReqRes}`,
    `${local.reservations.length}:${maxResUpd}`,
    `${local.tables.length}:${maxTblUpd}`,
    `${actCount}:${maxActCrt}`,
  ].join("|");
  return `W/"waiter-${waiterId}-${sanitizeEtagPart(raw)}"`;
}

export async function getTableTabVersionTag(tableId: number): Promise<string> {
  const db = getDb();
  if (db) {
    const result = await db.execute(sql`
      SELECT
        COUNT(*)::text AS cnt,
        COALESCE(MAX(updated_at), to_timestamp(0))::text AS max_upd,
        COALESCE(SUM(version), 0)::text AS sum_ver
      FROM table_orders
      WHERE table_id = ${tableId}
        AND order_type = 'DINE_IN'
        AND payment_status = 'UNPAID'
        AND status <> 'CANCELLED'
    `);
    const row = (result.rows?.[0] ?? null) as
      | { cnt?: string; max_upd?: string; sum_ver?: string }
      | null;
    const cnt = sanitizeEtagPart(String(row?.cnt ?? "0"));
    const maxUpd = sanitizeEtagPart(String(row?.max_upd ?? "0"));
    const sumVer = sanitizeEtagPart(String(row?.sum_ver ?? "0"));
    return `W/"tab-${tableId}-${cnt}-${maxUpd}-${sumVer}"`;
  }

  const local = await readLocalStore();
  let cnt = 0;
  let maxUpd = "";
  let sumVer = 0;
  for (const o of local.tableOrders) {
    if (
      o.tableId === tableId &&
      o.orderType === "DINE_IN" &&
      o.paymentStatus === "UNPAID" &&
      o.status !== "CANCELLED"
    ) {
      cnt++;
      if (o.updatedAt > maxUpd) maxUpd = o.updatedAt;
      sumVer += o.version;
    }
  }
  return `W/"tab-${tableId}-${cnt}-${sanitizeEtagPart(maxUpd || "0")}-${sumVer}"`;
}

/* -------------------------------------------------------------------------- */
/*                              Service Requests                              */
/* -------------------------------------------------------------------------- */

export async function listServiceRequests(): Promise<ServiceRequestRecord[]> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(serviceRequests)
      .orderBy(desc(serviceRequests.createdAt), desc(serviceRequests.id))
      .limit(100);
    return rows.map(serializeServiceRequest);
  }
  const local = await readLocalStore();
  return [...local.serviceRequests]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
}

export async function createServiceRequest(input: {
  tableId: number | null;
  tableCode: string;
  tableName: string;
  type: ServiceRequestType;
  note?: string | null;
}): Promise<ServiceRequestRecord> {
  const db = getDb();
  if (db) {
    const [created] = await db
      .insert(serviceRequests)
      .values({
        tableId: input.tableId,
        tableCode: input.tableCode,
        tableName: input.tableName,
        type: input.type,
        note: input.note ?? null,
        status: "OPEN",
      })
      .returning();
    return serializeServiceRequest(created);
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const created: ServiceRequestRecord = {
      id: local.nextServiceRequestId++,
      tableId: input.tableId,
      tableCode: input.tableCode,
      tableName: input.tableName,
      type: input.type,
      note: input.note ?? null,
      status: "OPEN",
      assignedWaiterId: null,
      assignedWaiterName: null,
      acceptedAt: null,
      resolvedByWaiterId: null,
      resolvedByName: null,
      createdAt: nowIso(),
      resolvedAt: null,
    };
    local.serviceRequests.unshift(created);
    await writeLocalStore(local);
    return created;
  });
}

export async function resolveServiceRequest(
  id: number,
  resolvedByName?: string | null
): Promise<ServiceRequestRecord | null> {
  const cleanName =
    typeof resolvedByName === "string" && resolvedByName.trim().length > 0
      ? resolvedByName.trim().slice(0, 80)
      : null;
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, id))
        .for("update");
      if (!current) return null;
      if (current.status === "RESOLVED") {
        return serializeServiceRequest(current);
      }
      const [updated] = await tx
        .update(serviceRequests)
        .set({
          status: "RESOLVED",
          resolvedAt: new Date(),
          resolvedByWaiterId: null,
          ...(cleanName ? { resolvedByName: cleanName } : {}),
        })
        .where(eq(serviceRequests.id, id))
        .returning();
      return updated ? serializeServiceRequest(updated) : null;
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.serviceRequests.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const current = local.serviceRequests[idx];
    if (current.status === "RESOLVED") {
      return current;
    }
    const updated: ServiceRequestRecord = {
      ...current,
      status: "RESOLVED",
      resolvedAt: nowIso(),
      resolvedByWaiterId: null,
      ...(cleanName ? { resolvedByName: cleanName } : {}),
    };
    local.serviceRequests[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function acceptServiceRequest(
  id: number,
  waiterId: number,
  waiterName: string
): Promise<ServiceRequestRecord | null> {
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, id))
        .for("update");
      if (!current) return null;
      if (current.status === "RESOLVED") {
        throw new ServiceRequestConflictError("Request is already resolved.");
      }
      if (current.status === "ACCEPTED") {
        throw new ServiceRequestConflictError(
          `Already accepted by ${current.assignedWaiterName ?? "another waiter"}.`
        );
      }
      const [updated] = await tx
        .update(serviceRequests)
        .set({
          status: "ACCEPTED",
          assignedWaiterId: waiterId,
          assignedWaiterName: waiterName,
          acceptedAt: new Date(),
        })
        .where(eq(serviceRequests.id, id))
        .returning();
      return serializeServiceRequest(updated);
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.serviceRequests.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const current = local.serviceRequests[idx];
    if (current.status === "RESOLVED") {
      throw new ServiceRequestConflictError("Request is already resolved.");
    }
    if (current.status === "ACCEPTED") {
      throw new ServiceRequestConflictError(
        `Already accepted by ${current.assignedWaiterName ?? "another waiter"}.`
      );
    }
    const updated: ServiceRequestRecord = {
      ...current,
      status: "ACCEPTED",
      assignedWaiterId: waiterId,
      assignedWaiterName: waiterName,
      acceptedAt: nowIso(),
    };
    local.serviceRequests[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function resolveServiceRequestByWaiter(
  id: number,
  waiterId: number,
  waiterName: string,
  options?: {
    expectedTableId?: number;
    expectedTableCode?: string;
    expectedType?: ServiceRequestType;
  }
): Promise<ServiceRequestRecord | null> {
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, id))
        .for("update");
      if (!current) return null;
      if (current.status === "RESOLVED") {
        throw new ServiceRequestConflictError("Request is already resolved.");
      }
      if (
        current.status === "ACCEPTED" &&
        current.assignedWaiterId &&
        current.assignedWaiterId !== waiterId
      ) {
        throw new ServiceRequestConflictError(
          `Assigned to ${current.assignedWaiterName ?? "another waiter"}.`
        );
      }
      if (options?.expectedType && current.type !== options.expectedType) {
        throw new ServiceRequestConflictError(
          "Service request type does not match."
        );
      }
      if (options?.expectedTableId !== undefined) {
        const matchesTable =
          current.tableId === options.expectedTableId ||
          (current.tableId === null &&
            Boolean(options.expectedTableCode) &&
            current.tableCode.toUpperCase() ===
              options.expectedTableCode!.toUpperCase());
        if (!matchesTable) {
          throw new ServiceRequestConflictError(
            "Service request belongs to a different table."
          );
        }
      }
      const ts = new Date();
      const [updated] = await tx
        .update(serviceRequests)
        .set({
          status: "RESOLVED",
          assignedWaiterId: current.assignedWaiterId ?? waiterId,
          assignedWaiterName: current.assignedWaiterName ?? waiterName,
          acceptedAt: current.acceptedAt ?? ts,
          resolvedByWaiterId: waiterId,
          resolvedByName: waiterName,
          resolvedAt: ts,
        })
        .where(eq(serviceRequests.id, id))
        .returning();
      return serializeServiceRequest(updated);
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.serviceRequests.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const current = local.serviceRequests[idx];
    if (current.status === "RESOLVED") {
      throw new ServiceRequestConflictError("Request is already resolved.");
    }
    if (
      current.status === "ACCEPTED" &&
      current.assignedWaiterId &&
      current.assignedWaiterId !== waiterId
    ) {
      throw new ServiceRequestConflictError(
        `Assigned to ${current.assignedWaiterName ?? "another waiter"}.`
      );
    }
    if (options?.expectedType && current.type !== options.expectedType) {
      throw new ServiceRequestConflictError(
        "Service request type does not match."
      );
    }
    if (options?.expectedTableId !== undefined) {
      const matchesTable =
        current.tableId === options.expectedTableId ||
        (current.tableId === null &&
          Boolean(options.expectedTableCode) &&
          current.tableCode.toUpperCase() ===
            options.expectedTableCode!.toUpperCase());
      if (!matchesTable) {
        throw new ServiceRequestConflictError(
          "Service request belongs to a different table."
        );
      }
    }
    const ts = nowIso();
    const updated: ServiceRequestRecord = {
      ...current,
      status: "RESOLVED",
      assignedWaiterId: current.assignedWaiterId ?? waiterId,
      assignedWaiterName: current.assignedWaiterName ?? waiterName,
      acceptedAt: current.acceptedAt ?? ts,
      resolvedByWaiterId: waiterId,
      resolvedByName: waiterName,
      resolvedAt: ts,
    };
    local.serviceRequests[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function markOrderPaidAtomic(
  id: number,
  paymentMethod: PaymentMethod,
  actor: { waiterId?: number | null; actorName: string; actorRole: StaffRole }
): Promise<TableOrderRecord | null> {
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(tableOrders)
        .where(eq(tableOrders.id, id))
        .for("update");
      if (!current) return null;
      if (normalizeOrderStatus(current.status) === "CANCELLED") {
        throw new CancelledOrderPaymentError("Cancelled orders cannot be paid.");
      }
      if (current.paymentStatus === "PAID") {
        throw new AlreadyPaidError("This order has already been marked as PAID.");
      }
      const ts = new Date();
      const [updated] = await tx
        .update(tableOrders)
        .set({
          paymentStatus: "PAID",
          paymentMethod,
          paidAt: ts,
          paidByWaiterId: actor.waiterId ?? null,
          paidByName: actor.actorName,
          version: current.version + 1,
          updatedAt: ts,
        })
        .where(eq(tableOrders.id, id))
        .returning();

      await tx.insert(tableOrderStatusHistory).values({
        orderId: id,
        fromStatus: normalizeOrderStatus(current.status),
        toStatus: normalizeOrderStatus(current.status),
        changedByName: actor.actorName,
        changedByRole: actor.actorRole,
        note: `Physical payment recorded (${paymentMethod.toUpperCase()}) · ${current.totalGel} ₾`,
      });

      const [itemRows, historyRows] = await Promise.all([
        tx
          .select()
          .from(tableOrderItems)
          .where(eq(tableOrderItems.orderId, id))
          .orderBy(asc(tableOrderItems.id)),
        tx
          .select()
          .from(tableOrderStatusHistory)
          .where(eq(tableOrderStatusHistory.orderId, id))
          .orderBy(asc(tableOrderStatusHistory.id)),
      ]);
      return serializeTableOrder(
        updated,
        itemRows.map(serializeTableOrderItem),
        historyRows.map(serializeHistory)
      );
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tableOrders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    const current = local.tableOrders[idx];
    if (normalizeOrderStatus(current.status) === "CANCELLED") {
      throw new CancelledOrderPaymentError("Cancelled orders cannot be paid.");
    }
    if (current.paymentStatus === "PAID") {
      throw new AlreadyPaidError("This order has already been marked as PAID.");
    }
    const ts = nowIso();
    const hist: OrderStatusHistoryRecord = {
      id: local.nextHistoryId++,
      orderId: id,
      fromStatus: current.status,
      toStatus: current.status,
      changedByName: actor.actorName,
      changedByRole: actor.actorRole,
      note: `Physical payment recorded (${paymentMethod.toUpperCase()}) · ${current.totalGel} ₾`,
      createdAt: ts,
    };
    const updated: TableOrderRecord = {
      ...current,
      paymentStatus: "PAID",
      paymentMethod,
      paidAt: ts,
      paidByWaiterId: actor.waiterId ?? null,
      paidByName: actor.actorName,
      version: current.version + 1,
      history: [...current.history, hist],
      updatedAt: ts,
    };
    local.tableOrders[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function closeTableTabAtomic(
  tableId: number,
  paymentMethod: PaymentMethod,
  actor: { waiterId?: number | null; actorName: string; actorRole: StaffRole }
): Promise<{ count: number; totalGel: string; tableCode: string | null }> {
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [tableRow] = await tx
        .select({ id: restaurantTables.id, code: restaurantTables.code })
        .from(restaurantTables)
        .where(eq(restaurantTables.id, tableId))
        .limit(1);
      const tableCodeUpper = tableRow?.code.toUpperCase() ?? null;

      const matchOrder = tableCodeUpper
        ? or(
            eq(tableOrders.tableId, tableId),
            and(
              sql`${tableOrders.tableId} IS NULL`,
              sql`UPPER(${tableOrders.tableCode}) = ${tableCodeUpper}`
            )
          )
        : eq(tableOrders.tableId, tableId);

      const unpaid = await tx
        .select()
        .from(tableOrders)
        .where(
          and(
            matchOrder,
            eq(tableOrders.orderType, "DINE_IN"),
            eq(tableOrders.paymentStatus, "UNPAID"),
            ne(tableOrders.status, "CANCELLED")
          )
        )
        .for("update");

      if (unpaid.length === 0) {
        throw new NoUnpaidOrdersError();
      }

      const ts = new Date();
      const total = unpaid.reduce((acc, o) => acc + Number(o.totalGel), 0);
      const ids = unpaid.map((o) => o.id);

      await tx
        .update(tableOrders)
        .set({
          paymentStatus: "PAID",
          paymentMethod,
          paidAt: ts,
          paidByWaiterId: actor.waiterId ?? null,
          paidByName: actor.actorName,
          version: sql`${tableOrders.version} + 1`,
          updatedAt: ts,
        })
        .where(inArray(tableOrders.id, ids));

      await tx.insert(tableOrderStatusHistory).values(
        unpaid.map((o) => ({
          orderId: o.id,
          fromStatus: normalizeOrderStatus(o.status),
          toStatus: normalizeOrderStatus(o.status),
          changedByName: actor.actorName,
          changedByRole: actor.actorRole,
          note: `Table tab closed (${paymentMethod.toUpperCase()}) · ${o.totalGel} ₾`,
        }))
      );

      // Automatically resolve open bill requests for this table
      const matchReq = tableCodeUpper
        ? or(
            eq(serviceRequests.tableId, tableId),
            and(
              sql`${serviceRequests.tableId} IS NULL`,
              sql`UPPER(${serviceRequests.tableCode}) = ${tableCodeUpper}`
            )
          )
        : eq(serviceRequests.tableId, tableId);

      await tx
        .update(serviceRequests)
        .set({
          status: "RESOLVED",
          resolvedByWaiterId: actor.waiterId ?? null,
          resolvedByName: actor.actorName,
          resolvedAt: ts,
        })
        .where(
          and(
            matchReq,
            inArray(serviceRequests.type, [
              "REQUEST_BILL_CASH",
              "REQUEST_BILL_CARD",
            ]),
            ne(serviceRequests.status, "RESOLVED")
          )
        );

      return {
        count: unpaid.length,
        totalGel: total.toFixed(2),
        tableCode: unpaid[0]?.tableCode ?? null,
      };
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const tableRow = local.tables.find((t) => t.id === tableId) ?? null;
    const tableCodeUpper = tableRow?.code.toUpperCase() ?? null;
    const matchesOrder = (o: TableOrderRecord) =>
      (o.tableId === tableId ||
        (o.tableId === null &&
          tableCodeUpper !== null &&
          o.tableCode.toUpperCase() === tableCodeUpper)) &&
      o.orderType === "DINE_IN" &&
      o.paymentStatus === "UNPAID" &&
      o.status !== "CANCELLED";

    const unpaid = local.tableOrders.filter(matchesOrder);
    if (unpaid.length === 0) throw new NoUnpaidOrdersError();
    const ts = nowIso();
    const total = unpaid.reduce((acc, o) => acc + Number(o.totalGel), 0);
    local.tableOrders = local.tableOrders.map((o) => {
      if (matchesOrder(o)) {
        const hist: OrderStatusHistoryRecord = {
          id: local.nextHistoryId++,
          orderId: o.id,
          fromStatus: o.status,
          toStatus: o.status,
          changedByName: actor.actorName,
          changedByRole: actor.actorRole,
          note: `Table tab closed (${paymentMethod.toUpperCase()}) · ${o.totalGel} ₾`,
          createdAt: ts,
        };
        return {
          ...o,
          paymentStatus: "PAID",
          paymentMethod,
          paidAt: ts,
          paidByWaiterId: actor.waiterId ?? null,
          paidByName: actor.actorName,
          version: o.version + 1,
          history: [...o.history, hist],
          updatedAt: ts,
        };
      }
      return o;
    });
    local.serviceRequests = local.serviceRequests.map((r) => {
      const matchesReq =
        r.tableId === tableId ||
        (r.tableId === null &&
          tableCodeUpper !== null &&
          r.tableCode.toUpperCase() === tableCodeUpper);
      if (
        matchesReq &&
        (r.type === "REQUEST_BILL_CASH" || r.type === "REQUEST_BILL_CARD") &&
        r.status !== "RESOLVED"
      ) {
        return {
          ...r,
          status: "RESOLVED",
          resolvedByWaiterId: actor.waiterId ?? null,
          resolvedByName: actor.actorName,
          resolvedAt: ts,
        };
      }
      return r;
    });
    await writeLocalStore(local);
    return {
      count: unpaid.length,
      totalGel: total.toFixed(2),
      tableCode: unpaid[0]?.tableCode ?? null,
    };
  });
}

export async function updateTableInternalNote(
  tableId: number,
  internalNote: string | null
): Promise<TableRecord | null> {
  const db = getDb();
  if (db) {
    const [updated] = await db
      .update(restaurantTables)
      .set({ internalNote, updatedAt: new Date() })
      .where(eq(restaurantTables.id, tableId))
      .returning();
    return updated ? serializeTable(updated) : null;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tables.findIndex((t) => t.id === tableId);
    if (idx === -1) return null;
    const updated: TableRecord = {
      ...local.tables[idx],
      internalNote,
      updatedAt: nowIso(),
    };
    local.tables[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function updateReservationStatusByWaiter(
  id: number,
  toStatus: "seated" | "completed"
): Promise<ReservationRecord | null> {
  const txDb = getTxDb();
  if (txDb) {
    return txDb.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.id, id))
        .for("update");
      if (!current) return null;
      const from = current.status;
      const allowed =
        (toStatus === "seated" && (from === "pending" || from === "confirmed")) ||
        (toStatus === "completed" && (from === "confirmed" || from === "seated"));
      if (!allowed) {
        throw new InvalidReservationTransitionError(
          `Cannot change reservation from ${from} to ${toStatus}.`
        );
      }
      const [updated] = await tx
        .update(reservations)
        .set({ status: toStatus, updatedAt: new Date() })
        .where(eq(reservations.id, id))
        .returning();
      const itemRows = await tx
        .select()
        .from(reservationItems)
        .where(eq(reservationItems.reservationId, id))
        .orderBy(asc(reservationItems.id));
      return serializeReservation(updated, itemRows.map(serializeReservationItem));
    });
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.reservations.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const from = local.reservations[idx].status;
    const allowed =
      (toStatus === "seated" && (from === "pending" || from === "confirmed")) ||
      (toStatus === "completed" && (from === "confirmed" || from === "seated"));
    if (!allowed) {
      throw new InvalidReservationTransitionError(
        `Cannot change reservation from ${from} to ${toStatus}.`
      );
    }
    const updated: ReservationRecord = {
      ...local.reservations[idx],
      status: toStatus,
      updatedAt: nowIso(),
    };
    local.reservations[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

/* -------------------------------------------------------------------------- */
/*                       Waiter Accounts & Activity Log                       */
/* -------------------------------------------------------------------------- */

export async function listWaiterAccounts(): Promise<WaiterAccountRecord[]> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(waiterAccounts)
      .orderBy(asc(waiterAccounts.username));
    return rows.map(serializeWaiterAccount);
  }
  const local = await readLocalStore();
  return [...local.waiterAccounts]
    .sort((a, b) => a.username.localeCompare(b.username))
    .map(({ passwordHash: _ignored, ...rest }) => {
      void _ignored;
      return rest;
    });
}

export async function getWaiterAccountByUsername(
  username: string
): Promise<WaiterAccountWithHash | null> {
  const clean = username.trim().toLowerCase();
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(waiterAccounts)
      .where(eq(waiterAccounts.username, clean))
      .limit(1);
    if (!rows[0]) return null;
    return {
      ...serializeWaiterAccount(rows[0]),
      passwordHash: rows[0].passwordHash,
    };
  }
  const local = await readLocalStore();
  return local.waiterAccounts.find((w) => w.username === clean) ?? null;
}

export async function isWaiterAccountActive(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select({ isActive: waiterAccounts.isActive })
      .from(waiterAccounts)
      .where(eq(waiterAccounts.id, id))
      .limit(1);
    return Boolean(rows[0]?.isActive);
  }
  const local = await readLocalStore();
  const found = local.waiterAccounts.find((w) => w.id === id);
  return Boolean(found?.isActive);
}

export async function createWaiterAccount(input: {
  username: string;
  fullName: string;
  passwordHash: string;
  isActive?: boolean;
}): Promise<WaiterAccountRecord> {
  const username = input.username.trim().toLowerCase();
  const fullName = input.fullName.trim().slice(0, 80);
  const isActive = input.isActive ?? true;

  const db = getDb();
  if (db) {
    try {
      const [created] = await db
        .insert(waiterAccounts)
        .values({ username, fullName, passwordHash: input.passwordHash, isActive })
        .returning();
      return serializeWaiterAccount(created);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateWaiterUsernameError(username);
      }
      throw error;
    }
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    if (local.waiterAccounts.some((w) => w.username === username)) {
      throw new DuplicateWaiterUsernameError(username);
    }
    const ts = nowIso();
    const record: WaiterAccountWithHash = {
      id: local.nextWaiterId++,
      username,
      fullName,
      passwordHash: input.passwordHash,
      isActive,
      createdAt: ts,
      updatedAt: ts,
    };
    local.waiterAccounts.push(record);
    await writeLocalStore(local);
    const { passwordHash: _ignored, ...pub } = record;
    void _ignored;
    return pub;
  });
}

export async function updateWaiterAccount(
  id: number,
  input: { fullName?: string; passwordHash?: string; isActive?: boolean }
): Promise<WaiterAccountRecord | null> {
  const db = getDb();
  if (db) {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (input.fullName !== undefined) patch.fullName = input.fullName.trim().slice(0, 80);
    if (input.passwordHash !== undefined) patch.passwordHash = input.passwordHash;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    const [updated] = await db
      .update(waiterAccounts)
      .set(patch)
      .where(eq(waiterAccounts.id, id))
      .returning();
    if (!updated) return null;
    if (input.isActive === false || input.passwordHash !== undefined) {
      await deleteSessionsByWaiterId(id);
    } else if (input.fullName !== undefined) {
      await db
        .update(adminSessions)
        .set({ staffName: input.fullName.trim().slice(0, 80) })
        .where(eq(adminSessions.waiterId, id));
    }
    return serializeWaiterAccount(updated);
  }

  const updated = await withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.waiterAccounts.findIndex((w) => w.id === id);
    if (idx === -1) return null;
    const cleanName =
      input.fullName !== undefined ? input.fullName.trim().slice(0, 80) : undefined;
    const next: WaiterAccountWithHash = {
      ...local.waiterAccounts[idx],
      ...(cleanName !== undefined ? { fullName: cleanName } : {}),
      ...(input.passwordHash !== undefined ? { passwordHash: input.passwordHash } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedAt: nowIso(),
    };
    local.waiterAccounts[idx] = next;
    if (cleanName !== undefined && input.isActive !== false && input.passwordHash === undefined) {
      local.adminSessions = local.adminSessions.map((s) =>
        s.waiterId === id ? { ...s, staffName: cleanName } : s
      );
    }
    await writeLocalStore(local);
    const { passwordHash: _ignored, ...pub } = next;
    void _ignored;
    return pub;
  });
  if (updated && (input.isActive === false || input.passwordHash !== undefined)) {
    await deleteSessionsByWaiterId(id);
  }
  return updated;
}

export async function deleteWaiterAccount(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(waiterAccounts)
      .where(eq(waiterAccounts.id, id))
      .returning({ id: waiterAccounts.id });
    return deleted.length > 0;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const prev = local.waiterAccounts.length;
    local.waiterAccounts = local.waiterAccounts.filter((w) => w.id !== id);
    local.adminSessions = local.adminSessions.filter((s) => s.waiterId !== id);
    if (local.waiterAccounts.length === prev) return false;
    await writeLocalStore(local);
    return true;
  });
}

export async function deleteSessionsByWaiterId(waiterId: number): Promise<void> {
  const db = getDb();
  if (db) {
    await db.delete(adminSessions).where(eq(adminSessions.waiterId, waiterId));
    return;
  }

  await withLocalLock(async () => {
    const local = await readLocalStore();
    local.adminSessions = local.adminSessions.filter((s) => s.waiterId !== waiterId);
    await writeLocalStore(local);
  });
}

export async function logWaiterActivity(input: {
  waiterId: number | null;
  waiterName: string;
  actionType: WaiterActionType;
  tableCode?: string | null;
  reference?: string | null;
  details?: string | null;
}): Promise<WaiterActivityRecord> {
  const db = getDb();
  if (db) {
    const [created] = await db
      .insert(waiterActivity)
      .values({
        waiterId: input.waiterId,
        waiterName: input.waiterName.slice(0, 80),
        actionType: input.actionType,
        tableCode: input.tableCode?.slice(0, 30) ?? null,
        reference: input.reference?.slice(0, 64) ?? null,
        details: input.details?.slice(0, 500) ?? null,
      })
      .returning();
    return serializeWaiterActivity(created);
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const created: WaiterActivityRecord = {
      id: local.nextWaiterActivityId++,
      waiterId: input.waiterId,
      waiterName: input.waiterName.slice(0, 80),
      actionType: input.actionType,
      tableCode: input.tableCode?.slice(0, 30) ?? null,
      reference: input.reference?.slice(0, 64) ?? null,
      details: input.details?.slice(0, 500) ?? null,
      createdAt: nowIso(),
    };
    local.waiterActivity.unshift(created);
    if (local.waiterActivity.length > 500) {
      local.waiterActivity = local.waiterActivity.slice(0, 500);
    }
    await writeLocalStore(local);
    return created;
  });
}

export async function listWaiterActivity(
  waiterId: number | null,
  limit = 100
): Promise<WaiterActivityRecord[]> {
  const safeLimit = Math.max(1, Math.min(200, limit));
  const db = getDb();
  if (db) {
    const base = db
      .select()
      .from(waiterActivity)
      .orderBy(desc(waiterActivity.createdAt), desc(waiterActivity.id));
    const rows =
      waiterId !== null
        ? await base.where(eq(waiterActivity.waiterId, waiterId)).limit(safeLimit)
        : await base.limit(safeLimit);
    return rows.map(serializeWaiterActivity);
  }

  const local = await readLocalStore();
  return [...local.waiterActivity]
    .filter((a) => (waiterId !== null ? a.waiterId === waiterId : true))
    .slice(0, safeLimit);
}

/* -------------------------------------------------------------------------- */
/*                               Guest Reviews                                */
/* -------------------------------------------------------------------------- */

export async function listGuestReviews(
  onlyPublished = false
): Promise<GuestReviewRecord[]> {
  const db = getDb();
  if (db) {
    const base = db
      .select()
      .from(guestReviews)
      .orderBy(desc(guestReviews.createdAt), desc(guestReviews.id));
    const rows = onlyPublished
      ? await base.where(eq(guestReviews.isPublished, true)).limit(12)
      : await base.limit(200);
    return rows.map(serializeGuestReview);
  }
  const local = await readLocalStore();
  return [...local.guestReviews]
    .filter((r) => (!onlyPublished ? true : r.isPublished))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, onlyPublished ? 12 : 200);
}

export async function createGuestReview(input: {
  orderId: number | null;
  tableCode: string;
  guestName: string | null;
  rating: number;
  comment: string | null;
}): Promise<GuestReviewRecord> {
  const db = getDb();
  if (db) {
    const [created] = await db
      .insert(guestReviews)
      .values({
        orderId: input.orderId,
        tableCode: input.tableCode,
        guestName: input.guestName,
        rating: input.rating,
        comment: input.comment,
        isPublished: false,
      })
      .returning();
    return serializeGuestReview(created);
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const created: GuestReviewRecord = {
      id: local.nextReviewId++,
      orderId: input.orderId,
      tableCode: input.tableCode,
      guestName: input.guestName,
      rating: input.rating,
      comment: input.comment,
      isPublished: false,
      createdAt: nowIso(),
    };
    local.guestReviews.unshift(created);
    await writeLocalStore(local);
    return created;
  });
}

export async function updateGuestReview(
  id: number,
  patch: { isPublished?: boolean }
): Promise<GuestReviewRecord | null> {
  const db = getDb();
  if (db) {
    const [updated] = await db
      .update(guestReviews)
      .set(patch)
      .where(eq(guestReviews.id, id))
      .returning();
    return updated ? serializeGuestReview(updated) : null;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.guestReviews.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const updated: GuestReviewRecord = {
      ...local.guestReviews[idx],
      ...patch,
    };
    local.guestReviews[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function deleteGuestReview(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(guestReviews)
      .where(eq(guestReviews.id, id))
      .returning({ id: guestReviews.id });
    return deleted.length > 0;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const prev = local.guestReviews.length;
    local.guestReviews = local.guestReviews.filter((r) => r.id !== id);
    if (local.guestReviews.length === prev) return false;
    await writeLocalStore(local);
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/*                            Restaurant Settings                             */
/* -------------------------------------------------------------------------- */

export async function getRawSettings(): Promise<RawSettingsRecord> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.id, 1))
      .limit(1);
    if (rows[0]) return serializeRawSettings(rows[0]);

    const [created] = await db
      .insert(restaurantSettings)
      .values({ id: 1 })
      .onConflictDoNothing({ target: restaurantSettings.id })
      .returning();
    if (created) return serializeRawSettings(created);

    const retry = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.id, 1))
      .limit(1);
    return retry[0] ? serializeRawSettings(retry[0]) : getDefaultRawSettings();
  }

  const local = await readLocalStore();
  return local.settings;
}

export async function getSettings(): Promise<AdminSettingsRecord> {
  return toAdminSettings(await getRawSettings());
}

export async function getPublicSettingsDirect(): Promise<PublicSettingsRecord> {
  return toPublicSettings(await getRawSettings());
}

export async function updateSettings(
  input: Partial<
    Omit<
      RawSettingsRecord,
      "id" | "updatedAt" | "adminPasswordHash" | "kitchenPasswordHash"
    >
  >
): Promise<AdminSettingsRecord> {
  const db = getDb();
  if (db) {
    await getRawSettings();
    const [updated] = await db
      .update(restaurantSettings)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(restaurantSettings.id, 1))
      .returning();
    return toAdminSettings(serializeRawSettings(updated));
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    local.settings = {
      ...local.settings,
      ...input,
      id: 1,
      updatedAt: nowIso(),
    };
    await writeLocalStore(local);
    return toAdminSettings(local.settings);
  });
}

export async function updateStaffPasswordHash(
  role: "admin" | "kitchen",
  hash: string | null
): Promise<void> {
  const patch =
    role === "admin"
      ? { adminPasswordHash: hash, updatedAt: new Date() }
      : { kitchenPasswordHash: hash, updatedAt: new Date() };
  const db = getDb();
  if (db) {
    await getRawSettings();
    await db
      .update(restaurantSettings)
      .set(patch)
      .where(eq(restaurantSettings.id, 1));
    return;
  }

  await withLocalLock(async () => {
    const local = await readLocalStore();
    if (role === "admin") local.settings.adminPasswordHash = hash;
    else local.settings.kitchenPasswordHash = hash;
    local.settings.updatedAt = nowIso();
    await writeLocalStore(local);
  });
}

/* -------------------------------------------------------------------------- */
/*                          Staff & Admin Sessions                            */
/* -------------------------------------------------------------------------- */

export async function createAdminSession(
  tokenHash: string,
  expiresAt: Date,
  role: StaffRole = "admin",
  staffName = "Administrator",
  waiterId: number | null = null
): Promise<void> {
  const db = getDb();
  if (db) {
    await db
      .delete(adminSessions)
      .where(lt(adminSessions.expiresAt, sql`now()`));
    await db.insert(adminSessions).values({
      tokenHash,
      role,
      staffName,
      waiterId,
      expiresAt,
    });
    return;
  }

  await withLocalLock(async () => {
    const local = await readLocalStore();
    const nowMs = Date.now();
    local.adminSessions = local.adminSessions.filter(
      (s) => new Date(s.expiresAt).getTime() > nowMs
    );
    local.adminSessions.push({
      tokenHash,
      role,
      staffName,
      waiterId,
      createdAt: nowIso(),
      expiresAt: expiresAt.toISOString(),
    });
    await writeLocalStore(local);
  });
}

export async function getValidAdminSession(
  tokenHash: string
): Promise<StaffSession | null> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select({
        role: adminSessions.role,
        staffName: adminSessions.staffName,
        waiterId: adminSessions.waiterId,
      })
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.tokenHash, tokenHash),
          gt(adminSessions.expiresAt, sql`now()`)
        )
      )
      .limit(1);

    if (!rows[0]) return null;
    const rawRole = rows[0].role;
    if (
      rawRole !== "admin" &&
      rawRole !== "kitchen" &&
      rawRole !== "waiter" &&
      rawRole !== "server"
    ) {
      return null;
    }
    const role: StaffRole = rawRole;
    return {
      role,
      staffName: rows[0].staffName || role.toUpperCase(),
      waiterId: rows[0].waiterId ?? null,
    };
  }

  const local = await readLocalStore();
  const nowMs = Date.now();
  const match = local.adminSessions.find(
    (s) =>
      s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
  );
  if (!match) return null;
  if (
    match.role !== "admin" &&
    match.role !== "kitchen" &&
    match.role !== "waiter" &&
    match.role !== "server"
  ) {
    return null;
  }
  return {
    role: match.role,
    staffName: match.staffName ?? match.role.toUpperCase(),
    waiterId: match.waiterId ?? null,
  };
}

export async function deleteSessionsByRole(role: StaffRole): Promise<void> {
  const db = getDb();
  if (db) {
    await db.delete(adminSessions).where(eq(adminSessions.role, role));
    return;
  }

  await withLocalLock(async () => {
    const local = await readLocalStore();
    local.adminSessions = local.adminSessions.filter((s) => s.role !== role);
    await writeLocalStore(local);
  });
}

/* -------------------------------------------------------------------------- */
/*                                Media Assets                                */
/* -------------------------------------------------------------------------- */

const LOCAL_MEDIA_DIR = path.join(process.cwd(), ".data", "media");

export async function saveMediaAsset(input: {
  id: string;
  mimeType: string;
  dataBase64: string;
}): Promise<void> {
  const db = getDb();
  if (db) {
    await db.insert(mediaAssets).values({
      id: input.id,
      mimeType: input.mimeType,
      dataBase64: input.dataBase64,
    });
    return;
  }

  await mkdir(LOCAL_MEDIA_DIR, { recursive: true });
  await writeFile(
    path.join(LOCAL_MEDIA_DIR, `${input.id}.json`),
    JSON.stringify(input),
    "utf8"
  );
}

export async function getMediaAsset(
  id: string
): Promise<{ mimeType: string; dataBase64: string } | null> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select({
        mimeType: mediaAssets.mimeType,
        dataBase64: mediaAssets.dataBase64,
      })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  try {
    const raw = await readFile(
      path.join(LOCAL_MEDIA_DIR, `${id}.json`),
      "utf8"
    );
    const parsed = JSON.parse(raw) as { mimeType?: string; dataBase64?: string };
    if (parsed.mimeType && parsed.dataBase64) {
      return { mimeType: parsed.mimeType, dataBase64: parsed.dataBase64 };
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteMediaAssetIfUnused(
  imageUrl: string | null | undefined
): Promise<void> {
  if (!imageUrl) return;

  const utMatch = /^https:\/\/(?:utfs\.io|[a-z0-9-]+\.ufs\.sh)\/f\/([a-zA-Z0-9._-]+)$/i.exec(
    imageUrl
  );
  if (utMatch) {
    if (!process.env.UPLOADTHING_TOKEN?.trim()) return;
    const db = getDb();
    if (db) {
      const refs = await db
        .select({ id: menuItems.id })
        .from(menuItems)
        .where(eq(menuItems.imageUrl, imageUrl))
        .limit(1);
      if (refs.length > 0) return;
    } else {
      const local = await readLocalStore();
      if (local.menuItems.some((item) => item.imageUrl === imageUrl)) return;
    }
    const { UTApi } = await import("uploadthing/server");
    await new UTApi().deleteFiles(utMatch[1]).catch(() => {});
    return;
  }

  const match = /^\/api\/media\/([a-zA-Z0-9-]+)$/.exec(imageUrl);
  if (!match) return;
  const id = match[1];

  const db = getDb();
  if (db) {
    const refs = await db
      .select({ id: menuItems.id })
      .from(menuItems)
      .where(eq(menuItems.imageUrl, imageUrl))
      .limit(1);
    if (refs.length > 0) return;
    await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
    return;
  }

  const local = await readLocalStore();
  if (local.menuItems.some((item) => item.imageUrl === imageUrl)) return;
  await unlink(path.join(LOCAL_MEDIA_DIR, `${id}.json`)).catch(() => {});
}

/* -------------------------------------------------------------------------- */
/*                          Distributed Rate Limiting                         */
/* -------------------------------------------------------------------------- */

export async function consumeRateLimitDb(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number } | null> {
  const db = getDb();
  if (!db) return null;

  const safeKey = key.slice(0, 160);
  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const result = await db.execute(sql`
    INSERT INTO rate_limit_buckets ("key", "count", "reset_at")
    VALUES (${safeKey}, 1, now() + (${windowSec} * interval '1 second'))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN rate_limit_buckets.reset_at <= now() THEN 1
        ELSE rate_limit_buckets.count + 1
      END,
      "reset_at" = CASE
        WHEN rate_limit_buckets.reset_at <= now() THEN now() + (${windowSec} * interval '1 second')
        ELSE rate_limit_buckets.reset_at
      END
    RETURNING "count", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("reset_at" - now()))))::int AS retry_after_seconds
  `);

  const row = (result.rows?.[0] ?? null) as
    | { count?: number | string; retry_after_seconds?: number | string }
    | null;
  if (!row) return null;

  const count = Number(row.count ?? 1);
  const retryAfterSeconds = Math.max(1, Number(row.retry_after_seconds ?? 1));
  const allowed = count <= limit;

  if (Math.random() < 0.02) {
    await db
      .execute(
        sql`DELETE FROM rate_limit_buckets WHERE reset_at < now() - interval '1 hour'`
      )
      .catch(() => {});
  }

  return {
    allowed,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: allowed ? 0 : retryAfterSeconds,
  };
}

export async function isRateLimitBlockedDb(
  key: string,
  limit: number
): Promise<boolean | null> {
  const db = getDb();
  if (!db) return null;

  const safeKey = key.slice(0, 160);
  const result = await db.execute(sql`
    SELECT "count", ("reset_at" > now()) AS is_active
    FROM rate_limit_buckets
    WHERE "key" = ${safeKey}
    LIMIT 1
  `);
  const row = (result.rows?.[0] ?? null) as
    | { count?: number | string; is_active?: boolean | string }
    | null;
  if (!row) return false;
  const isActive = row.is_active === true || row.is_active === "t";
  return isActive && Number(row.count ?? 0) >= limit;
}

export async function hasValidAdminSession(
  tokenHash: string
): Promise<boolean> {
  return (await getValidAdminSession(tokenHash)) !== null;
}

export async function deleteAdminSession(tokenHash: string): Promise<void> {
  const db = getDb();
  if (db) {
    await db
      .delete(adminSessions)
      .where(eq(adminSessions.tokenHash, tokenHash));
    return;
  }

  await withLocalLock(async () => {
    const local = await readLocalStore();
    local.adminSessions = local.adminSessions.filter(
      (s) => s.tokenHash !== tokenHash
    );
    await writeLocalStore(local);
  });
}
