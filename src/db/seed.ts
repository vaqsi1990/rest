import { config } from "dotenv";
import { getDb, isDatabaseConfigured } from "./index";
import { sampleMenuItems } from "./sample-data";
import { menuItems, restaurantSettings } from "./schema";

config({ path: ".env.local" });
config();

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

  const insertedMenu = await db
    .insert(menuItems)
    .values(
      sampleMenuItems.map((item, index) => ({
        ...item,
        sortOrder: index,
      }))
    )
    .onConflictDoNothing({ target: menuItems.slug })
    .returning({ slug: menuItems.slug });

  console.log(`Inserted ${insertedMenu.length} new menu item(s).`);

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
  console.log("Seed complete.");
}

seed()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exit(1);
  });
