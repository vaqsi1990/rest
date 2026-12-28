import {
  boolean,
  index,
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
  DIETARY_TAGS,
  MENU_STATIONS,
  PRICING_UNITS,
  SERVICE_REQUEST_TYPES,
  type DietaryTag,
  type MenuItemModifier,
  type MenuItemVariant,
  type MenuStation,
  type PricingUnit,
  type SelectedOrderModifier,
  type ServiceRequestType,
} from "@/lib/menu-helpers";

export {
  DIETARY_TAGS,
  MENU_STATIONS,
  PRICING_UNITS,
  SERVICE_REQUEST_TYPES,
  type DietaryTag,
  type MenuItemModifier,
  type MenuItemVariant,
  type MenuStation,
  type PricingUnit,
  type SelectedOrderModifier,
  type ServiceRequestType,
};

export const MENU_CATEGORIES = [
  "starters",
  "mains",
  "desserts",
  "non_alcohol_drinks",
  "alcohol_drinks",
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

export const STAFF_ROLES = ["admin", "kitchen", "waiter", "server"] as const;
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
  imageUrl: text("image_url"),
  station: varchar("station", { length: 16 }).default("kitchen").notNull(),
  dietaryTags: jsonb("dietary_tags").$type<DietaryTag[]>().default([]).notNull(),
  modifiers: jsonb("modifiers")
    .$type<MenuItemModifier[]>()
    .default([])
    .notNull(),
  availableFrom: varchar("available_from", { length: 5 }),
  availableUntil: varchar("available_until", { length: 5 }),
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

export const reservations = pgTable(
  "reservations",
  {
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
  },
  (t) => [
    index("idx_reservations_status_date").on(t.status, t.reservationDate),
    index("idx_reservations_date_status").on(t.reservationDate, t.status),
    index("idx_reservations_created_at").on(t.createdAt),
  ]
);

export const reservationItems = pgTable(
  "reservation_items",
  {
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
    selectedModifiers: jsonb("selected_modifiers")
      .$type<SelectedOrderModifier[]>()
      .default([])
      .notNull(),
    unitPriceGel: numeric("unit_price_gel", { precision: 10, scale: 2 }).notNull(),
    quantity: integer("quantity").default(1).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("idx_reservation_items_res_id").on(t.reservationId)]
);

export const waiterAccounts = pgTable("waiter_accounts", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 60 }).notNull().unique(),
  fullName: varchar("full_name", { length: 80 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const waiterActivity = pgTable(
  "waiter_activity",
  {
    id: serial("id").primaryKey(),
    waiterId: integer("waiter_id").references(() => waiterAccounts.id, {
      onDelete: "set null",
    }),
    waiterName: varchar("waiter_name", { length: 80 }).notNull(),
    actionType: varchar("action_type", { length: 40 }).notNull(),
    tableCode: varchar("table_code", { length: 30 }),
    reference: varchar("reference", { length: 64 }),
    details: text("details"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("idx_waiter_activity_waiter_created").on(t.waiterId, t.createdAt)]
);

export const restaurantTables = pgTable("restaurant_tables", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  seats: integer("seats").default(4).notNull(),
  qrToken: varchar("qr_token", { length: 64 }).notNull().unique(),
  tablePin: varchar("table_pin", { length: 12 }),
  internalNote: text("internal_note"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const tableOrders = pgTable(
  "table_orders",
  {
    id: serial("id").primaryKey(),
    orderNumber: varchar("order_number", { length: 24 }).notNull().unique(),
    orderType: varchar("order_type", { length: 16 }).default("DINE_IN").notNull(),
    tableId: integer("table_id").references(() => restaurantTables.id, {
      onDelete: "set null",
    }),
    tableCode: varchar("table_code", { length: 30 }).notNull(),
    tableName: varchar("table_name", { length: 80 }).notNull(),
    guestName: varchar("guest_name", { length: 120 }),
    guestPhone: varchar("guest_phone", { length: 40 }),
    notes: text("notes"),
    locale: varchar("locale", { length: 5 }).default("ka").notNull(),
    status: varchar("status", { length: 24 }).default("NEW").notNull(),
    version: integer("version").default(1).notNull(),
    subtotalGel: numeric("subtotal_gel", { precision: 10, scale: 2 })
      .default("0.00")
      .notNull(),
    serviceChargePercent: integer("service_charge_percent").default(0).notNull(),
    serviceChargeGel: numeric("service_charge_gel", { precision: 10, scale: 2 })
      .default("0.00")
      .notNull(),
    totalGel: numeric("total_gel", { precision: 10, scale: 2 }).notNull(),
    paymentStatus: varchar("payment_status", { length: 16 })
      .default("UNPAID")
      .notNull(),
    paymentMethod: varchar("payment_method", { length: 16 }),
    paidAt: timestamp("paid_at"),
    paidByWaiterId: integer("paid_by_waiter_id").references(
      () => waiterAccounts.id,
      { onDelete: "set null" }
    ),
    paidByName: varchar("paid_by_name", { length: 80 }),
    acceptedAt: timestamp("accepted_at"),
    preparingAt: timestamp("preparing_at"),
    readyAt: timestamp("ready_at"),
    servedAt: timestamp("served_at"),
    cancelledAt: timestamp("cancelled_at"),
    servedBy: varchar("served_by", { length: 80 }),
    servedByRole: varchar("served_by_role", { length: 24 }),
    servedByWaiterId: integer("served_by_waiter_id").references(
      () => waiterAccounts.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_table_orders_table_unpaid").on(
      t.tableId,
      t.paymentStatus,
      t.status,
      t.createdAt
    ),
    index("idx_table_orders_created_at").on(t.createdAt),
    index("idx_table_orders_updated_at").on(t.updatedAt),
    index("idx_table_orders_status").on(t.status),
  ]
);

export const tableOrderItems = pgTable(
  "table_order_items",
  {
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
    selectedModifiers: jsonb("selected_modifiers")
      .$type<SelectedOrderModifier[]>()
      .default([])
      .notNull(),
    station: varchar("station", { length: 16 }).default("kitchen").notNull(),
    unitPriceGel: numeric("unit_price_gel", { precision: 10, scale: 2 }).notNull(),
    quantity: integer("quantity").default(1).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("idx_table_order_items_order_id").on(t.orderId)]
);

export const tableOrderStatusHistory = pgTable(
  "table_order_status_history",
  {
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
  },
  (t) => [index("idx_table_order_history_order_id").on(t.orderId)]
);

export const serviceRequests = pgTable(
  "service_requests",
  {
    id: serial("id").primaryKey(),
    tableId: integer("table_id").references(() => restaurantTables.id, {
      onDelete: "set null",
    }),
    tableCode: varchar("table_code", { length: 30 }).notNull(),
    tableName: varchar("table_name", { length: 80 }).notNull(),
    type: varchar("type", { length: 32 }).notNull(),
    note: text("note"),
    status: varchar("status", { length: 16 }).default("OPEN").notNull(),
    assignedWaiterId: integer("assigned_waiter_id").references(
      () => waiterAccounts.id,
      { onDelete: "set null" }
    ),
    assignedWaiterName: varchar("assigned_waiter_name", { length: 80 }),
    acceptedAt: timestamp("accepted_at"),
    resolvedByWaiterId: integer("resolved_by_waiter_id").references(
      () => waiterAccounts.id,
      { onDelete: "set null" }
    ),
    resolvedByName: varchar("resolved_by_name", { length: 80 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [index("idx_service_requests_status_created").on(t.status, t.createdAt)]
);

export const guestReviews = pgTable(
  "guest_reviews",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id").references(() => tableOrders.id, {
      onDelete: "set null",
    }),
    tableCode: varchar("table_code", { length: 30 }).notNull(),
    guestName: varchar("guest_name", { length: 80 }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    isPublished: boolean("is_published").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("idx_guest_reviews_published_created").on(t.isPublished, t.createdAt),
  ]
);

export const mediaAssets = pgTable("media_assets", {
  id: varchar("id", { length: 64 }).primaryKey(),
  mimeType: varchar("mime_type", { length: 32 }).notNull(),
  dataBase64: text("data_base64").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    key: varchar("key", { length: 160 }).primaryKey(),
    count: integer("count").notNull(),
    resetAt: timestamp("reset_at").notNull(),
  },
  (t) => [index("idx_rate_limit_buckets_reset_at").on(t.resetAt)]
);

export const restaurantSettings = pgTable("restaurant_settings", {
  id: integer("id").primaryKey().default(1),
  restaurantName: varchar("restaurant_name", { length: 120 })
    .default("NextRestaurant")
    .notNull(),
  phone: varchar("phone", { length: 60 }).default("").notNull(),
  email: varchar("email", { length: 160 }).default("").notNull(),
  addressEn: text("address_en").default("").notNull(),
  addressKa: text("address_ka").default("").notNull(),
  addressRu: text("address_ru").default("").notNull(),
  hoursEn: varchar("hours_en", { length: 120 }).default("Mon–Sun: 11:00 – 23:00").notNull(),
  hoursKa: varchar("hours_ka", { length: 120 }).default("ორშ–კვი: 11:00 – 23:00").notNull(),
  hoursRu: varchar("hours_ru", { length: 120 }).default("Пн–Вс: 11:00 – 23:00").notNull(),
  maxPartySize: integer("max_party_size").default(20).notNull(),
  reservationsOpen: boolean("reservations_open").default(true).notNull(),
  publicBaseUrl: text("public_base_url").default("").notNull(),
  serviceChargePercent: integer("service_charge_percent").default(10).notNull(),
  openingHour: integer("opening_hour").default(11).notNull(),
  closingHour: integer("closing_hour").default(23).notNull(),
  totalSeats: integer("total_seats").default(40).notNull(),
  takeawayEnabled: boolean("takeaway_enabled").default(true).notNull(),
  wifiName: varchar("wifi_name", { length: 80 }).default("").notNull(),
  wifiPassword: varchar("wifi_password", { length: 80 }).default("").notNull(),
  instagramUrl: text("instagram_url").default("").notNull(),
  googleMapsUrl: text("google_maps_url").default("").notNull(),
  googleReviewUrl: text("google_review_url").default("").notNull(),
  telegramBotToken: text("telegram_bot_token").default("").notNull(),
  telegramChatId: varchar("telegram_chat_id", { length: 80 }).default("").notNull(),
  adminPasswordHash: text("admin_password_hash"),
  kitchenPasswordHash: text("kitchen_password_hash"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    role: varchar("role", { length: 24 }).default("admin").notNull(),
    staffName: varchar("staff_name", { length: 80 })
      .default("Administrator")
      .notNull(),
    waiterId: integer("waiter_id").references(() => waiterAccounts.id, {
      onDelete: "cascade",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (t) => [
    index("idx_admin_sessions_expires_at").on(t.expiresAt),
    index("idx_admin_sessions_role").on(t.role),
  ]
);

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
export type ServiceRequest = typeof serviceRequests.$inferSelect;
export type NewServiceRequest = typeof serviceRequests.$inferInsert;
export type GuestReview = typeof guestReviews.$inferSelect;
export type NewGuestReview = typeof guestReviews.$inferInsert;
export type RestaurantSettings = typeof restaurantSettings.$inferSelect;
export type NewRestaurantSettings = typeof restaurantSettings.$inferInsert;
export type AdminSession = typeof adminSessions.$inferSelect;
export type NewAdminSession = typeof adminSessions.$inferInsert;
export type WaiterAccount = typeof waiterAccounts.$inferSelect;
export type NewWaiterAccount = typeof waiterAccounts.$inferInsert;
export type WaiterActivity = typeof waiterActivity.$inferSelect;
export type NewWaiterActivity = typeof waiterActivity.$inferInsert;
