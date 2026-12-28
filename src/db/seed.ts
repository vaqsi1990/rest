import { randomBytes, scryptSync } from "node:crypto";
import { config } from "dotenv";
import { getDb, isDatabaseConfigured } from "./index";
import { sampleMenuItems } from "./sample-data";
import {
  menuItems,
  restaurantSettings,
  restaurantTables,
  waiterAccounts,
} from "./schema";

config({ path: ".env.local" });
config();

const DEFAULT_TABLES = [
  { code: "T-1", name: "Window Table 1", seats: 2 },
  { code: "T-2", name: "Hearth Table 2", seats: 4 },
  { code: "T-3", name: "Cellar Table 3", seats: 4 },
  { code: "VIP-1", name: "Private Alcove", seats: 8 },
];

async function seed() {
  if (!isDatabaseConfigured()) {
    throw new Error(
      "DATABASE_URL is not configured. Copy your Neon PostgreSQL connection string into .env.local first."
    );
  }

  const db = getDb();
  if (!db) {
    throw new Error("Failed to initialize Neon database client.");
  }

  console.log(
    `Seeding ${sampleMenuItems.length} menu items into Neon PostgreSQL...`
  );

  let upsertedCount = 0;
  for (let index = 0; index < sampleMenuItems.length; index++) {
    const item = sampleMenuItems[index];
    await db
      .insert(menuItems)
      .values({
        ...item,
        sortOrder: index,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: menuItems.slug,
        set: {
          category: item.category,
          nameKa: item.nameKa,
          nameRu: item.nameRu,
          nameEn: item.nameEn,
          descriptionKa: item.descriptionKa,
          descriptionRu: item.descriptionRu,
          descriptionEn: item.descriptionEn,
          priceGel: item.priceGel,
          pricingUnit: item.pricingUnit,
          minQuantity: item.minQuantity,
          maxQuantity: item.maxQuantity,
          quickCounts: item.quickCounts,
          variants: item.variants,
          imageUrl: item.imageUrl,
          station: item.station,
          dietaryTags: item.dietaryTags,
          modifiers: item.modifiers,
          availableFrom: item.availableFrom,
          availableUntil: item.availableUntil,
          updatedAt: new Date(),
        },
      });
    upsertedCount++;
  }

  console.log(`Upserted ${upsertedCount} menu item(s).`);

  const insertedTables = await db
    .insert(restaurantTables)
    .values(
      DEFAULT_TABLES.map((t) => ({
        ...t,
        qrToken: randomBytes(12).toString("hex"),
        isActive: true,
      }))
    )
    .onConflictDoNothing({ target: restaurantTables.code })
    .returning({ code: restaurantTables.code });

  console.log(`Inserted ${insertedTables.length} new table(s).`);

  const insertedSettings = await db
    .insert(restaurantSettings)
    .values({ id: 1 })
    .onConflictDoNothing({ target: restaurantSettings.id })
    .returning({ id: restaurantSettings.id });

  console.log(
    `Restaurant settings: ${
      insertedSettings.length > 0 ? "created default row" : "already exists"
    }.`
  );

  const defaultWaiterPw = process.env.WAITER_PASSWORD?.trim() || "1234";
  const waiterSalt = randomBytes(16).toString("hex");
  const waiterHash = `scrypt:${waiterSalt}:${scryptSync(defaultWaiterPw, waiterSalt, 64).toString("hex")}`;
  const insertedWaiter = await db
    .insert(waiterAccounts)
    .values({
      username: "waiter",
      fullName: "Default Waiter",
      passwordHash: waiterHash,
      isActive: true,
    })
    .onConflictDoNothing({ target: waiterAccounts.username })
    .returning({ username: waiterAccounts.username });

  console.log(
    `Default waiter account: ${
      insertedWaiter.length > 0 ? "created (username: waiter)" : "already exists"
    }.`
  );
  console.log("Seed complete.");
}

seed()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exit(1);
  });
