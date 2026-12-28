import { asc, desc, eq, lt } from "drizzle-orm";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getDb, isDatabaseConfigured } from "@/db";
import { sampleMenuItems } from "@/db/sample-data";
import {
  adminSessions,
  menuItems,
  reservations,
  restaurantSettings,
  type MenuCategory,
  type MenuItem,
  type Reservation,
  type ReservationStatus,
  type RestaurantSettings,
} from "@/db/schema";

export type StorageMode = "neon" | "local";

export type MenuItemRecord = {
  id: number;
  slug: string;
  category: MenuCategory | string;
  priceGel: string;
  isFeatured: boolean;
  isAvailable: boolean;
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
  createdAt: string;
  updatedAt: string;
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
};

export class DuplicateSlugError extends Error {
  constructor(slug: string) {
    super(`A menu item with slug "${slug}" already exists.`);
    this.name = "DuplicateSlugError";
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
  menuItems: MenuItemRecord[];
  reservations: ReservationRecord[];
  settings: RestaurantSettingsRecord;
  adminSessions: LocalSessionEntry[];
};

const LOCAL_DATA_DIR = path.join(process.cwd(), ".data");
const LOCAL_STORE_PATH = path.join(LOCAL_DATA_DIR, "local-store.json");

function nowIso(): string {
  return new Date().toISOString();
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

  return {
    nextMenuId: items.length + 1,
    nextReservationId: 1,
    menuItems: items,
    reservations: [],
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
      menuItems: Array.isArray(parsed.menuItems)
        ? parsed.menuItems
        : initial.menuItems,
      reservations: Array.isArray(parsed.reservations)
        ? parsed.reservations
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

function serializeReservation(row: Reservation): ReservationRecord {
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
}): Promise<{ items: MenuItemRecord[]; storage: StorageMode }> {
  const onlyAvailable = options?.onlyAvailable ?? false;
  const db = getDb();

  if (db) {
    const query = db
      .select()
      .from(menuItems)
      .orderBy(asc(menuItems.sortOrder), asc(menuItems.id));

    const rows = onlyAvailable
      ? await query.where(eq(menuItems.isAvailable, true))
      : await query;

    return { items: rows.map(serializeMenuItem), storage: "neon" };
  }

  const local = await readLocalStore();
  const sorted = [...local.menuItems].sort((a, b) =>
    a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.id - b.id
  );
  const filtered = onlyAvailable
    ? sorted.filter((item) => item.isAvailable)
    : sorted;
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
    const rows = await db
      .select()
      .from(reservations)
      .orderBy(desc(reservations.createdAt), desc(reservations.id));
    return rows.map(serializeReservation);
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
    return serializeReservation(created);
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const ts = nowIso();
    const record: ReservationRecord = {
      id: local.nextReservationId,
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
      createdAt: ts,
      updatedAt: ts,
    };
    local.nextReservationId += 1;
    local.reservations.unshift(record);
    await writeLocalStore(local);
    return record;
  });
}

export async function updateReservation(
  id: number,
  input: Partial<ReservationInput>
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
    return updated ? serializeReservation(updated) : null;
  }

  return withLocalLock(async () => {
    const local = await readLocalStore();
    const idx = local.reservations.findIndex((r) => r.id === id);
    if (idx === -1) return null;

    const updated: ReservationRecord = {
      ...local.reservations[idx],
      ...input,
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
      .where(lt(adminSessions.expiresAt, new Date()));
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
      .where(lt(adminSessions.expiresAt, new Date()));
    const rows = await db
      .select({ expiresAt: adminSessions.expiresAt })
      .from(adminSessions)
      .where(eq(adminSessions.tokenHash, tokenHash))
      .limit(1);

    if (!rows[0]) return false;
    return rows[0].expiresAt.getTime() > Date.now();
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
