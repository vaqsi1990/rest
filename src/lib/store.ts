import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, lt, sql } from "drizzle-orm";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getDb, getTxDb, isDatabaseConfigured } from "@/db";
import { sampleMenuItems } from "@/db/sample-data";
import {
  adminSessions,
  menuItems,
  reservationItems,
  reservations,
  restaurantSettings,
  restaurantTables,
  tableOrderItems,
  tableOrders,
  tableOrderStatusHistory,
  type MenuCategory,
  type MenuItem,
  type Reservation,
  type ReservationItem,
  type ReservationStatus,
  type RestaurantSettings,
  type RestaurantTable,
  type TableOrder,
  type TableOrderItem,
  type TableOrderStatusHistory,
} from "@/db/schema";
import {
  normalizePricingUnit,
  sanitizeStoredQuickCounts,
  sanitizeStoredVariants,
  type MenuItemVariant,
  type PricingUnit,
} from "./menu-helpers";
import { emitOrderEvent } from "./order-events";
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
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TableInput = {
  code: string;
  name: string;
  seats: number;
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

export type TableOrderRecord = {
  id: number;
  orderNumber: string;
  tableId: number | null;
  tableCode: string;
  tableName: string;
  guestName: string | null;
  notes: string | null;
  locale: string;
  status: OrderStatus;
  version: number;
  totalGel: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
  cancelledAt: string | null;
  servedBy: string | null;
  servedByRole: string | null;
  items: TableOrderItemRecord[];
  history: OrderStatusHistoryRecord[];
  createdAt: string;
  updatedAt: string;
};

export type TableOrderInput = {
  tableId: number | null;
  tableCode: string;
  tableName: string;
  guestName: string | null;
  notes: string | null;
  locale: string;
  items: TableOrderItemInput[];
};

export type RestaurantSettingsRecord = {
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
  updatedAt: string;
};

export type MenuItemInput = {
  slug: string;
  category: MenuCategory;
  priceGel: string;
  pricingUnit: PricingUnit;
  minQuantity: number;
  maxQuantity: number;
  quickCounts: number[];
  variants: MenuItemVariant[];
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

type LocalSessionEntry = {
  tokenHash: string;
  role: StaffRole;
  staffName: string;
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
  menuItems: MenuItemRecord[];
  reservations: ReservationRecord[];
  tables: TableRecord[];
  tableOrders: TableOrderRecord[];
  settings: RestaurantSettingsRecord;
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
  const num = (randomBytes(2).readUInt16BE(0) % 9000) + 1000;
  const suffix = randomBytes(1).toString("hex").toUpperCase();
  return `ORD-${num}${suffix}`;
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

export function getDefaultSettings(): RestaurantSettingsRecord {
  return {
    id: 1,
    restaurantName: "NextRestaurant",
    phone: "+995 32 240 00 24",
    email: "concierge@nextrestaurant.ge",
    addressEn: "24 Rustaveli Ave, 0108 Tbilisi",
    addressKa: "რუსთაველის გამზ. 24, 0108 თბილისი",
    addressRu: "пр. Руставели 24, 0108 Тбилиси",
    hoursEn: "Mon–Sun: 11:00 – 23:30",
    hoursKa: "ორშ–კვი: 11:00 – 23:30",
    hoursRu: "Пн–Вс: 11:00 – 23:30",
    maxPartySize: 20,
    reservationsOpen: true,
    updatedAt: nowIso(),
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
    { id: 1, code: "T-1", name: "Window Table 1", seats: 2 },
    { id: 2, code: "T-2", name: "Hearth Table 2", seats: 4 },
    { id: 3, code: "T-3", name: "Cellar Table 3", seats: 4 },
    { id: 4, code: "VIP-1", name: "Private Alcove", seats: 8 },
  ].map((t) => ({
    ...t,
    qrToken: generateQrToken(),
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
    menuItems: items,
    reservations: [],
    tables: defaultTables,
    tableOrders: [],
    settings: getDefaultSettings(),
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
                }))
              : [];
            return { ...r, items, totalGel: computeItemsTotal(items) };
          })
        : [],
      tables: Array.isArray(parsed.tables) ? parsed.tables : initial.tables,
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
                }))
              : [];
            const history = Array.isArray(o.history) ? o.history : [];
            return {
              ...o,
              status: normalizeOrderStatus(o.status),
              version: typeof o.version === "number" ? o.version : 1,
              acceptedAt: o.acceptedAt ?? null,
              preparingAt: o.preparingAt ?? null,
              readyAt: o.readyAt ?? null,
              servedAt: o.servedAt ?? null,
              cancelledAt: o.cancelledAt ?? null,
              servedBy: o.servedBy ?? null,
              servedByRole: o.servedByRole ?? null,
              items,
              history,
              totalGel: computeItemsTotal(items),
            };
          })
        : [],
      settings: parsed.settings
        ? { ...getDefaultSettings(), ...parsed.settings }
        : getDefaultSettings(),
      adminSessions: Array.isArray(parsed.adminSessions)
        ? parsed.adminSessions.map((s) => ({
            ...s,
            role: s.role ?? "admin",
            staffName: s.staffName ?? "Administrator",
          }))
        : [],
    };
  } catch {
    const initial = createInitialLocalStore();
    await writeLocalStore(initial);
    return initial;
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  await mkdir(LOCAL_DATA_DIR, { recursive: true });
  await writeFile(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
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
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    tableId: row.tableId ?? null,
    tableCode: row.tableCode,
    tableName: row.tableName,
    guestName: row.guestName ?? null,
    notes: row.notes ?? null,
    locale: row.locale,
    status: normalizeOrderStatus(row.status),
    version: row.version,
    totalGel: String(row.totalGel),
    acceptedAt: toIsoOrNull(row.acceptedAt),
    preparingAt: toIsoOrNull(row.preparingAt),
    readyAt: toIsoOrNull(row.readyAt),
    servedAt: toIsoOrNull(row.servedAt),
    cancelledAt: toIsoOrNull(row.cancelledAt),
    servedBy: row.servedBy ?? null,
    servedByRole: row.servedByRole ?? null,
    items,
    history,
    createdAt: toIsoOrNull(row.createdAt) ?? nowIso(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? nowIso(),
  };
}

function serializeSettings(row: RestaurantSettings): RestaurantSettingsRecord {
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
    try {
      const [updated] = await db
        .update(menuItems)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(menuItems.id, id))
        .returning();
      return updated ? serializeMenuItem(updated) : null;
    } catch (error) {
      if (isPgUniqueViolation(error))
        throw new DuplicateSlugError(input.slug ?? "");
      throw error;
    }
  }

  return withLocalLock(async () => {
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
    const updated: MenuItemRecord = {
      ...local.menuItems[idx],
      ...input,
      updatedAt: nowIso(),
    };
    local.menuItems[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function deleteMenuItem(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const deleted = await db
      .delete(menuItems)
      .where(eq(menuItems.id, id))
      .returning({ id: menuItems.id });
    return deleted.length > 0;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const prevLen = local.menuItems.length;
    local.menuItems = local.menuItems.filter((item) => item.id !== id);
    if (local.menuItems.length === prevLen) return false;
    await writeLocalStore(local);
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/*                                Reservations                                */
/* -------------------------------------------------------------------------- */

export async function listReservations(): Promise<ReservationRecord[]> {
  const db = getDb();
  if (db) {
    const [resRows, itemRows] = await Promise.all([
      db
        .select()
        .from(reservations)
        .orderBy(desc(reservations.createdAt), desc(reservations.id)),
      db.select().from(reservationItems).orderBy(asc(reservationItems.id)),
    ]);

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
  return [...local.reservations].sort((a, b) =>
    a.createdAt !== b.createdAt
      ? b.createdAt.localeCompare(a.createdAt)
      : b.id - a.id
  );
}

export async function createReservation(
  input: ReservationInput
): Promise<ReservationRecord> {
  const db = getDb();
  const status = input.status ?? "pending";
  const tableNumber = input.tableNumber ?? null;
  const internalNotes = input.internalNotes ?? null;
  const itemInputs = input.items ?? [];

  if (db) {
    const [created] = await db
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
      const insertedItems = await db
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
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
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
  const db = getDb();
  if (db) {
    try {
      const [created] = await db
        .insert(restaurantTables)
        .values({ ...input, qrToken, updatedAt: new Date() })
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
      ...input,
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
    await writeLocalStore(local);
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/*                                Table Orders                                */
/* -------------------------------------------------------------------------- */

export async function listTableOrders(): Promise<TableOrderRecord[]> {
  const db = getDb();
  if (db) {
    const [orderRows, itemRows, historyRows] = await Promise.all([
      db
        .select()
        .from(tableOrders)
        .orderBy(desc(tableOrders.createdAt), desc(tableOrders.id)),
      db.select().from(tableOrderItems).orderBy(asc(tableOrderItems.id)),
      db
        .select()
        .from(tableOrderStatusHistory)
        .orderBy(asc(tableOrderStatusHistory.createdAt), asc(tableOrderStatusHistory.id)),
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
  return [...local.tableOrders].sort((a, b) =>
    a.createdAt !== b.createdAt
      ? b.createdAt.localeCompare(a.createdAt)
      : b.id - a.id
  );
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
  const totalGel = computeItemsTotal(input.items);
  const txDb = getTxDb();

  if (txDb) {
    const orderNumber = generateOrderNumber();
    const record = await txDb.transaction(async (tx) => {
      const [created] = await tx
        .insert(tableOrders)
        .values({
          orderNumber,
          tableId: input.tableId,
          tableCode: input.tableCode,
          tableName: input.tableName,
          guestName: input.guestName,
          notes: input.notes,
          locale: input.locale,
          status: "NEW",
          version: 1,
          totalGel,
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
          changedByName: input.guestName || `Table ${input.tableCode}`,
          changedByRole: "customer",
          note: "Order placed via table QR code",
        })
        .returning();

      return serializeTableOrder(
        created,
        insertedItems.map(serializeTableOrderItem),
        [serializeHistory(hist)]
      );
    });

    emitOrderEvent({
      type: "created",
      orderId: record.id,
      orderNumber: record.orderNumber,
      status: record.status,
      tableCode: record.tableCode,
    });

    return record;
  }

  const record = await withLocalLock(async () => {
    const local = await readLocalStore();
    const ts = nowIso();
    const orderId = local.nextOrderId++;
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
      changedByName: input.guestName || `Table ${input.tableCode}`,
      changedByRole: "customer",
      note: "Order placed via table QR code",
      createdAt: ts,
    };
    const created: TableOrderRecord = {
      id: orderId,
      orderNumber: generateOrderNumber(),
      tableId: input.tableId,
      tableCode: input.tableCode,
      tableName: input.tableName,
      guestName: input.guestName,
      notes: input.notes,
      locale: input.locale,
      status: "NEW",
      version: 1,
      totalGel,
      acceptedAt: null,
      preparingAt: null,
      readyAt: null,
      servedAt: null,
      cancelledAt: null,
      servedBy: null,
      servedByRole: null,
      items: savedItems,
      history: [hist],
      createdAt: ts,
      updatedAt: ts,
    };
    local.tableOrders.unshift(created);
    await writeLocalStore(local);
    return created;
  });

  emitOrderEvent({
    type: "created",
    orderId: record.id,
    orderNumber: record.orderNumber,
    status: record.status,
    tableCode: record.tableCode,
  });

  return record;
}

export type TransitionOrderInput = {
  id: number;
  toStatus: OrderStatus;
  actorRole: StaffRole;
  actorName: string;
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
      const timestampPatch: Record<string, Date | string> = {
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

    if (record) {
      emitOrderEvent({
        type: "updated",
        orderId: record.id,
        orderNumber: record.orderNumber,
        status: record.status,
        tableCode: record.tableCode,
      });
    }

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
      acceptedAt:
        input.toStatus === "ACCEPTED" ? ts : current.acceptedAt,
      preparingAt:
        input.toStatus === "PREPARING" ? ts : current.preparingAt,
      readyAt: input.toStatus === "READY" ? ts : current.readyAt,
      servedAt: input.toStatus === "SERVED" ? ts : current.servedAt,
      cancelledAt:
        input.toStatus === "CANCELLED" ? ts : current.cancelledAt,
      servedBy:
        input.toStatus === "SERVED" ? input.actorName : current.servedBy,
      servedByRole:
        input.toStatus === "SERVED" ? input.actorRole : current.servedByRole,
      history: [...current.history, hist],
      updatedAt: ts,
    };

    local.tableOrders[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });

  if (record) {
    emitOrderEvent({
      type: "updated",
      orderId: record.id,
      orderNumber: record.orderNumber,
      status: record.status,
      tableCode: record.tableCode,
    });
  }

  return record;
}

export async function deleteTableOrder(id: number): Promise<boolean> {
  const db = getDb();
  if (db) {
    const existing = await db
      .select({
        id: tableOrders.id,
        status: tableOrders.status,
        orderNumber: tableOrders.orderNumber,
        tableCode: tableOrders.tableCode,
      })
      .from(tableOrders)
      .where(eq(tableOrders.id, id))
      .limit(1);

    if (!existing[0]) return false;
    if (normalizeOrderStatus(existing[0].status) === "SERVED") {
      throw new CompletedOrderDeleteError();
    }

    const deleted = await db
      .delete(tableOrders)
      .where(eq(tableOrders.id, id))
      .returning({ id: tableOrders.id });

    if (deleted.length > 0) {
      emitOrderEvent({
        type: "deleted",
        orderId: existing[0].id,
        orderNumber: existing[0].orderNumber,
        status: "DELETED",
        tableCode: existing[0].tableCode,
      });
      return true;
    }
    return false;
  }

  const deletedMeta = await withLocalLock(async () => {
    const local = await readLocalStore();
    const target = local.tableOrders.find((o) => o.id === id);
    if (!target) return null;
    if (normalizeOrderStatus(target.status) === "SERVED") {
      throw new CompletedOrderDeleteError();
    }
    local.tableOrders = local.tableOrders.filter((o) => o.id !== id);
    await writeLocalStore(local);
    return target;
  });

  if (!deletedMeta) return false;
  emitOrderEvent({
    type: "deleted",
    orderId: deletedMeta.id,
    orderNumber: deletedMeta.orderNumber,
    status: "DELETED",
    tableCode: deletedMeta.tableCode,
  });
  return true;
}

/* -------------------------------------------------------------------------- */
/*                            Restaurant Settings                             */
/* -------------------------------------------------------------------------- */

export async function getSettings(): Promise<RestaurantSettingsRecord> {
  const db = getDb();
  if (db) {
    const rows = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.id, 1))
      .limit(1);
    if (rows[0]) return serializeSettings(rows[0]);

    const [created] = await db
      .insert(restaurantSettings)
      .values({ id: 1 })
      .onConflictDoNothing({ target: restaurantSettings.id })
      .returning();
    if (created) return serializeSettings(created);

    const retry = await db
      .select()
      .from(restaurantSettings)
      .where(eq(restaurantSettings.id, 1))
      .limit(1);
    return retry[0] ? serializeSettings(retry[0]) : getDefaultSettings();
  }

  const local = await readLocalStore();
  return local.settings;
}

export async function updateSettings(
  input: Partial<Omit<RestaurantSettingsRecord, "id" | "updatedAt">>
): Promise<RestaurantSettingsRecord> {
  const db = getDb();
  if (db) {
    await getSettings();
    const [updated] = await db
      .update(restaurantSettings)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(restaurantSettings.id, 1))
      .returning();
    return serializeSettings(updated);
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
    return local.settings;
  });
}

/* -------------------------------------------------------------------------- */
/*                          Staff & Admin Sessions                            */
/* -------------------------------------------------------------------------- */

export async function createAdminSession(
  tokenHash: string,
  expiresAt: Date,
  role: StaffRole = "admin",
  staffName = "Administrator"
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
    await db
      .delete(adminSessions)
      .where(lt(adminSessions.expiresAt, sql`now()`));
    const rows = await db
      .select({
        role: adminSessions.role,
        staffName: adminSessions.staffName,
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
    const role: StaffRole =
      rawRole === "kitchen" || rawRole === "server" ? rawRole : "admin";
    return { role, staffName: rows[0].staffName || role.toUpperCase() };
  }

  const local = await readLocalStore();
  const nowMs = Date.now();
  const match = local.adminSessions.find(
    (s) =>
      s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
  );
  if (!match) return null;
  return {
    role: match.role ?? "admin",
    staffName: match.staffName ?? "Administrator",
  };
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
