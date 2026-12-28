import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const MENU_CATEGORIES = ["starters", "mains", "desserts", "drinks"] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export const RESERVATION_STATUSES = [
  "pending",
  "confirmed",
  "seated",
  "completed",
  "cancelled",
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const menuItems = pgTable("menu_items", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  category: varchar("category", { length: 50 }).notNull(),
  priceGel: numeric("price_gel", { precision: 10, scale: 2 }).notNull(),
  isFeatured: boolean("is_featured").default(false).notNull(),
  isAvailable: boolean("is_available").default(true).notNull(),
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
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export type MenuItem = typeof menuItems.$inferSelect;
export type NewMenuItem = typeof menuItems.$inferInsert;
export type Reservation = typeof reservations.$inferSelect;
export type NewReservation = typeof reservations.$inferInsert;
export type RestaurantSettings = typeof restaurantSettings.$inferSelect;
export type NewRestaurantSettings = typeof restaurantSettings.$inferInsert;
export type AdminSession = typeof adminSessions.$inferSelect;
export type NewAdminSession = typeof adminSessions.$inferInsert;
