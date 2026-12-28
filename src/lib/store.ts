import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, lt, sql } from "drizzle-orm";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getDb, isDatabaseConfigured } from "@/db";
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
  type MenuCategory,
  type MenuItem,
  type OrderStatus,
  type Reservation,
  type ReservationItem,
  type ReservationStatus,
  type RestaurantSettings,
  type RestaurantTable,
  type TableOrder,
  type TableOrderItem,
} from "@/db/schema";

export type StorageMode = "neon" | "local";

export type MenuItemRecord = {
  id: number;
  slug: string;
  category: MenuCategory | string;
  priceGel: string;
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
  unitPriceGel: string;
  quantity: number;
};

export type ReservationItemInput = {
  menuItemId: number | null;
  slug: string;
  itemNameEn: string;
  itemNameKa: string;
  itemNameRu: string;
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
  unitPriceGel: string;
  quantity: number;
};

export type TableOrderItemInput = {
  menuItemId: number | null;
  slug: string;
  itemNameEn: string;
  itemNameKa: string;
  itemNameRu: string;
  unitPriceGel: string;
  quantity: number;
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
  status: OrderStatus | string;
  totalGel: string;
  items: TableOrderItemRecord[];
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
  status?: OrderStatus;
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

type LocalSessionEntry = {
  tokenHash: string;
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

export function generateQrToken(): string {
  return randomBytes(12).toString("hex");
}

export function generateOrderNumber(): string {
  const num = randomBytes(2).readUInt16BE(0) % 9000 + 1000;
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
      menuItems: Array.isArray(parsed.menuItems)
        ? parsed.menuItems.map((item) => ({
            ...item,
            allowPreorder: item.allowPreorder ?? true,
          }))
        : initial.menuItems,
      reservations: Array.isArray(parsed.reservations)
        ? parsed.reservations.map((r) => {
            const items = Array.isArray(r.items) ? r.items : [];
            return {
              ...r,
              items,
              totalGel: computeItemsTotal(items),
            };
          })
        : [],
      tables: Array.isArray(parsed.tables) ? parsed.tables : initial.tables,
      tableOrders: Array.isArray(parsed.tableOrders)
        ? parsed.tableOrders.map((o) => {
            const items = Array.isArray(o.items) ? o.items : [];
            return {
              ...o,
              items,
              totalGel: computeItemsTotal(items),
            };
          })
        : [],
      settings: parsed.settings
        ? { ...getDefaultSettings(), ...parsed.settings }
        : getDefaultSettings(),
      adminSessions: Array.isArray(parsed.adminSessions)
        ? parsed.adminSessions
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
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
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
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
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
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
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
    unitPriceGel: String(row.unitPriceGel),
    quantity: row.quantity,
  };
}

function serializeTableOrder(
  row: TableOrder,
  items: TableOrderItemRecord[]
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
    status: row.status,
    totalGel: String(row.totalGel),
    items,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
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
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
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
        .values({
          ...input,
          updatedAt: new Date(),
        })
        .returning();
      return serializeMenuItem(created);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateSlugError(input.slug);
      }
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
      id: local.nextMenuId,
      ...input,
      createdAt: ts,
      updatedAt: ts,
    };
    local.nextMenuId += 1;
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
        .set({
          ...input,
          updatedAt: new Date(),
        })
        .where(eq(menuItems.id, id))
        .returning();
      return updated ? serializeMenuItem(updated) : null;
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateSlugError(input.slug ?? "");
      }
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
  return [...local.reservations].sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return b.id - a.id;
  });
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
            menuItemId: item.menuItemId,
            slug: item.slug,
            itemNameEn: item.itemNameEn,
            itemNameKa: item.itemNameKa,
            itemNameRu: item.itemNameRu,
            unitPriceGel: item.unitPriceGel,
            quantity: item.quantity,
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
    const reservationId = local.nextReservationId;
    local.nextReservationId += 1;

    const savedItems: ReservationItemRecord[] = itemInputs.map((item) => {
      const id = local.nextReservationItemId;
      local.nextReservationItemId += 1;
      return {
        id,
        reservationId,
        ...item,
      };
    });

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
      .set({
        ...input,
        updatedAt: new Date(),
      })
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
        .values({
          code: input.code,
          name: input.name,
          seats: input.seats,
          isActive: input.isActive,
          qrToken,
          updatedAt: new Date(),
        })
        .returning();
      return serializeTable(created);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateTableCodeError(input.code);
      }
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
      id: local.nextTableId,
      code: input.code,
      name: input.name,
      seats: input.seats,
      isActive: input.isActive,
      qrToken,
      createdAt: ts,
      updatedAt: ts,
    };
    local.nextTableId += 1;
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
        .set({
          ...input,
          updatedAt: new Date(),
        })
        .where(eq(restaurantTables.id, id))
        .returning();
      return updated ? serializeTable(updated) : null;
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new DuplicateTableCodeError(input.code ?? "");
      }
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
      .set({
        qrToken: newToken,
        updatedAt: new Date(),
      })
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
    const [orderRows, itemRows] = await Promise.all([
      db
        .select()
        .from(tableOrders)
        .orderBy(desc(tableOrders.createdAt), desc(tableOrders.id)),
      db.select().from(tableOrderItems).orderBy(asc(tableOrderItems.id)),
    ]);

    const itemsByOrderId = new Map<number, TableOrderItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsByOrderId.get(row.orderId) ?? [];
      list.push(serializeTableOrderItem(row));
      itemsByOrderId.set(row.orderId, list);
    }

    return orderRows.map((row) =>
      serializeTableOrder(row, itemsByOrderId.get(row.id) ?? [])
    );
  }

  const local = await readLocalStore();
  return [...local.tableOrders].sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return b.id - a.id;
  });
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
    const itemRows = await db
      .select()
      .from(tableOrderItems)
      .where(eq(tableOrderItems.orderId, rows[0].id))
      .orderBy(asc(tableOrderItems.id));

    return serializeTableOrder(rows[0], itemRows.map(serializeTableOrderItem));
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
  const status = input.status ?? "new";
  const db = getDb();

  if (db) {
    const orderNumber = generateOrderNumber();
    const [created] = await db
      .insert(tableOrders)
      .values({
        orderNumber,
        tableId: input.tableId,
        tableCode: input.tableCode,
        tableName: input.tableName,
        guestName: input.guestName,
        notes: input.notes,
        locale: input.locale,
        status,
        totalGel,
        updatedAt: new Date(),
      })
      .returning();

    const insertedItems = await db
      .insert(tableOrderItems)
      .values(
        input.items.map((item) => ({
          orderId: created.id,
          menuItemId: item.menuItemId,
          slug: item.slug,
          itemNameEn: item.itemNameEn,
          itemNameKa: item.itemNameKa,
          itemNameRu: item.itemNameRu,
          unitPriceGel: item.unitPriceGel,
          quantity: item.quantity,
        }))
      )
      .returning();

    return serializeTableOrder(
      created,
      insertedItems.map(serializeTableOrderItem)
    );
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const ts = nowIso();
    const orderId = local.nextOrderId;
    local.nextOrderId += 1;

    const savedItems: TableOrderItemRecord[] = input.items.map((item) => {
      const id = local.nextOrderItemId;
      local.nextOrderItemId += 1;
      return { id, orderId, ...item };
    });

    const record: TableOrderRecord = {
      id: orderId,
      orderNumber: generateOrderNumber(),
      tableId: input.tableId,
      tableCode: input.tableCode,
      tableName: input.tableName,
      guestName: input.guestName,
      notes: input.notes,
      locale: input.locale,
      status,
      totalGel,
      items: savedItems,
      createdAt: ts,
      updatedAt: ts,
    };
    local.tableOrders.unshift(record);
    await writeLocalStore(local);
    return record;
  });
}

export async function updateTableOrderStatus(
  id: number,
  status: OrderStatus
): Promise<TableOrderRecord | null> {
  const db = getDb();

  if (db) {
    const [updated] = await db
      .update(tableOrders)
      .set({
        status,
        updatedAt: new Date(),
      })
      .where(eq(tableOrders.id, id))
      .returning();

    if (!updated) return null;

    const itemRows = await db
      .select()
      .from(tableOrderItems)
      .where(eq(tableOrderItems.orderId, id))
      .orderBy(asc(tableOrderItems.id));

    return serializeTableOrder(updated, itemRows.map(serializeTableOrderItem));
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.tableOrders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    const updated: TableOrderRecord = {
      ...local.tableOrders[idx],
      status,
      updatedAt: nowIso(),
    };
    local.tableOrders[idx] = updated;
    await writeLocalStore(local);
    return updated;
  });
}

export async function deleteTableOrder(id: number): Promise<boolean> {
  const db = getDb();

  if (db) {
    const deleted = await db
      .delete(tableOrders)
      .where(eq(tableOrders.id, id))
      .returning({ id: tableOrders.id });
    return deleted.length > 0;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const prevLen = local.tableOrders.length;
    local.tableOrders = local.tableOrders.filter((o) => o.id !== id);
    if (local.tableOrders.length === prevLen) return false;
    await writeLocalStore(local);
    return true;
  });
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

    if (rows[0]) {
      return serializeSettings(rows[0]);
    }

    const [created] = await db
      .insert(restaurantSettings)
      .values({ id: 1 })
      .onConflictDoNothing({ target: restaurantSettings.id })
      .returning();

    if (created) {
      return serializeSettings(created);
    }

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
      .set({
        ...input,
        updatedAt: new Date(),
      })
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
/*                               Admin Sessions                               */
/* -------------------------------------------------------------------------- */

export async function createAdminSession(
  tokenHash: string,
  expiresAt: Date
): Promise<void> {
  const db = getDb();

  if (db) {
    await db
      .delete(adminSessions)
      .where(lt(adminSessions.expiresAt, sql`now()`));
    await db.insert(adminSessions).values({
      tokenHash,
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
      createdAt: nowIso(),
      expiresAt: expiresAt.toISOString(),
    });
    await writeLocalStore(local);
  });
}

export async function hasValidAdminSession(
  tokenHash: string
): Promise<boolean> {
  const db = getDb();

  if (db) {
    await db
      .delete(adminSessions)
      .where(lt(adminSessions.expiresAt, sql`now()`));
    const rows = await db
      .select({ id: adminSessions.id })
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.tokenHash, tokenHash),
          gt(adminSessions.expiresAt, sql`now()`)
        )
      )
      .limit(1);

    return rows.length > 0;
  }

  const local = await readLocalStore();
  const nowMs = Date.now();
  const valid = local.adminSessions.some(
    (s) =>
      s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
  );

  if (
    local.adminSessions.some((s) => new Date(s.expiresAt).getTime() <= nowMs)
  ) {
    await withLocalLock(async () => {
      const fresh = await readLocalStore();
      fresh.adminSessions = fresh.adminSessions.filter(
        (s) => new Date(s.expiresAt).getTime() > Date.now()
      );
      await writeLocalStore(fresh);
    });
  }

  return valid;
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
