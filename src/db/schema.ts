import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import {
  PRICING_UNITS,
  type MenuItemVariant,
  type PricingUnit,
} from "@/lib/menu-helpers";

export { PRICING_UNITS, type MenuItemVariant, type PricingUnit };

export const MENU_CATEGORIES = [
  "starters",
  "mains",
  "desserts",
  "drinks",
] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export const RESERVATION_STATUSES = [
  "pending",
  "confirmed",
  "seated",
  "completed",
  "cancelled",
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const ORDER_STATUSES = [
  "NEW",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "SERVED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STAFF_ROLES = ["admin", "kitchen", "server"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const menuItems = pgTable("menu_items", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  category: varchar("category", { length: 50 }).notNull(),
  priceGel: numeric("price_gel", { precision: 10, scale: 2 }).notNull(),
  pricingUnit: varchar("pricing_unit", { length: 16 })
    .default("portion")
    .notNull(),
  minQuantity: integer("min_quantity").default(1).notNull(),
  maxQuantity: integer("max_quantity").default(50).notNull(),
  quickCounts: jsonb("quick_counts").$type<number[]>().default([]).notNull(),
  variants: jsonb("variants")
    .$type<MenuItemVariant[]>()
    .default([])
    .notNull(),
  isFeatured: boolean("is_featured").default(false).notNull(),
  isAvailable: boolean("is_available").default(true).notNull(),
  allowPreorder: boolean("allow_preorder").default(true).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  nameKa: text("name_ka").notNull(),
  nameRu: text("name_ru").notNull(),
  nameEn: text("name_en").notNull(),
  descriptionKa: text("description_ka").notNull(),
  descriptionRu: text("description_ru").notNull(),
  descriptionEn: text("description_en").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const reservations = pgTable("reservations", {
  id: serial("id").primaryKey(),
  guestName: varchar("guest_name", { length: 120 }).notNull(),
  email: varchar("email", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull(),
  guests: integer("guests").notNull(),
  reservationDate: varchar("reservation_date", { length: 30 }).notNull(),
  notes: text("notes"),
  locale: varchar("locale", { length: 5 }).default("ka").notNull(),
  status: varchar("status", { length: 24 }).default("pending").notNull(),
  tableNumber: varchar("table_number", { length: 30 }),
  internalNotes: text("internal_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const reservationItems = pgTable("reservation_items", {
  id: serial("id").primaryKey(),
  reservationId: integer("reservation_id")
    .notNull()
    .references(() => reservations.id, { onDelete: "cascade" }),
  menuItemId: integer("menu_item_id").references(() => menuItems.id, {
    onDelete: "set null",
  }),
  slug: varchar("slug", { length: 120 }).notNull(),
  itemNameEn: text("item_name_en").notNull(),
  itemNameKa: text("item_name_ka").notNull(),
  itemNameRu: text("item_name_ru").notNull(),
  variantKey: varchar("variant_key", { length: 64 }),
  variantLabelEn: varchar("variant_label_en", { length: 80 }),
  variantLabelKa: varchar("variant_label_ka", { length: 80 }),
  variantLabelRu: varchar("variant_label_ru", { length: 80 }),
  pricingUnit: varchar("pricing_unit", { length: 16 })
    .default("portion")
    .notNull(),
  unitPriceGel: numeric("unit_price_gel", { precision: 10, scale: 2 }).notNull(),
  quantity: integer("quantity").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const restaurantTables = pgTable("restaurant_tables", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  seats: integer("seats").default(4).notNull(),
  qrToken: varchar("qr_token", { length: 64 }).notNull().unique(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const tableOrders = pgTable("table_orders", {
  id: serial("id").primaryKey(),
  orderNumber: varchar("order_number", { length: 24 }).notNull().unique(),
  tableId: integer("table_id").references(() => restaurantTables.id, {
    onDelete: "set null",
  }),
  tableCode: varchar("table_code", { length: 30 }).notNull(),
  tableName: varchar("table_name", { length: 80 }).notNull(),
  guestName: varchar("guest_name", { length: 120 }),
  notes: text("notes"),
  locale: varchar("locale", { length: 5 }).default("ka").notNull(),
  status: varchar("status", { length: 24 }).default("NEW").notNull(),
  version: integer("version").default(1).notNull(),
  totalGel: numeric("total_gel", { precision: 10, scale: 2 }).notNull(),
  acceptedAt: timestamp("accepted_at"),
  preparingAt: timestamp("preparing_at"),
  readyAt: timestamp("ready_at"),
  servedAt: timestamp("served_at"),
  cancelledAt: timestamp("cancelled_at"),
  servedBy: varchar("served_by", { length: 80 }),
  servedByRole: varchar("served_by_role", { length: 24 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const tableOrderItems = pgTable("table_order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => tableOrders.id, { onDelete: "cascade" }),
  menuItemId: integer("menu_item_id").references(() => menuItems.id, {
    onDelete: "set null",
  }),
  slug: varchar("slug", { length: 120 }).notNull(),
  itemNameEn: text("item_name_en").notNull(),
  itemNameKa: text("item_name_ka").notNull(),
  itemNameRu: text("item_name_ru").notNull(),
  variantKey: varchar("variant_key", { length: 64 }),
  variantLabelEn: varchar("variant_label_en", { length: 80 }),
  variantLabelKa: varchar("variant_label_ka", { length: 80 }),
  variantLabelRu: varchar("variant_label_ru", { length: 80 }),
  pricingUnit: varchar("pricing_unit", { length: 16 })
    .default("portion")
    .notNull(),
  unitPriceGel: numeric("unit_price_gel", { precision: 10, scale: 2 }).notNull(),
  quantity: integer("quantity").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const tableOrderStatusHistory = pgTable("table_order_status_history", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => tableOrders.id, { onDelete: "cascade" }),
  fromStatus: varchar("from_status", { length: 24 }),
  toStatus: varchar("to_status", { length: 24 }).notNull(),
  changedByName: varchar("changed_by_name", { length: 80 }).notNull(),
  changedByRole: varchar("changed_by_role", { length: 24 }).notNull(),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const restaurantSettings = pgTable("restaurant_settings", {
  id: integer("id").primaryKey().default(1),
  restaurantName: varchar("restaurant_name", { length: 120 })
    .default("NextRestaurant")
    .notNull(),
  phone: varchar("phone", { length: 60 }).default("+995 32 240 00 24").notNull(),
  email: varchar("email", { length: 160 })
    .default("concierge@nextrestaurant.ge")
    .notNull(),
  addressEn: text("address_en")
    .default("24 Rustaveli Ave, 0108 Tbilisi")
    .notNull(),
  addressKa: text("address_ka")
    .default("რუსთაველის გამზ. 24, 0108 თბილისი")
    .notNull(),
  addressRu: text("address_ru")
    .default("пр. Руставели 24, 0108 Тбилиси")
    .notNull(),
  hoursEn: varchar("hours_en", { length: 120 })
    .default("Mon–Sun: 11:00 – 23:30")
    .notNull(),
  hoursKa: varchar("hours_ka", { length: 120 })
    .default("ორშ–კვი: 11:00 – 23:30")
    .notNull(),
  hoursRu: varchar("hours_ru", { length: 120 })
    .default("Пн–Вс: 11:00 – 23:30")
    .notNull(),
  maxPartySize: integer("max_party_size").default(20).notNull(),
  reservationsOpen: boolean("reservations_open").default(true).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const adminSessions = pgTable("admin_sessions", {
  id: serial("id").primaryKey(),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  role: varchar("role", { length: 24 }).default("admin").notNull(),
  staffName: varchar("staff_name", { length: 80 })
    .default("Administrator")
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export type MenuItem = typeof menuItems.$inferSelect;
export type NewMenuItem = typeof menuItems.$inferInsert;
export type Reservation = typeof reservations.$inferSelect;
export type NewReservation = typeof reservations.$inferInsert;
export type ReservationItem = typeof reservationItems.$inferSelect;
export type NewReservationItem = typeof reservationItems.$inferInsert;
export type RestaurantTable = typeof restaurantTables.$inferSelect;
export type NewRestaurantTable = typeof restaurantTables.$inferInsert;
export type TableOrder = typeof tableOrders.$inferSelect;
export type NewTableOrder = typeof tableOrders.$inferInsert;
export type TableOrderItem = typeof tableOrderItems.$inferSelect;
export type NewTableOrderItem = typeof tableOrderItems.$inferInsert;
export type TableOrderStatusHistory =
  typeof tableOrderStatusHistory.$inferSelect;
export type NewTableOrderStatusHistory =
  typeof tableOrderStatusHistory.$inferInsert;
export type RestaurantSettings = typeof restaurantSettings.$inferSelect;
export type NewRestaurantSettings = typeof restaurantSettings.$inferInsert;
export type AdminSession = typeof adminSessions.$inferSelect;
export type NewAdminSession = typeof adminSessions.$inferInsert;
