import { neon, Pool } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import {
  drizzle as drizzleServerless,
  type NeonDatabase,
} from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;
let cachedUrl: string | null = null;

let cachedTxDb: NeonDatabase<typeof schema> | null = null;
let cachedTxUrl: string | null = null;

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return false;
  if (!url.startsWith("postgres://") && !url.startsWith("postgresql://")) {
    return false;
  }
  const upper = url.toUpperCase();
  if (
    upper.includes("USER:PASSWORD") ||
    upper.includes("YOUR_NEON") ||
    url.includes("ep-example-123456")
  ) {
    return false;
  }
  return true;
}

export function getDb(): NeonHttpDatabase<typeof schema> | null {
  if (!isDatabaseConfigured()) {
    return null;
  }
  const url = process.env.DATABASE_URL!.trim();
  if (!cachedDb || cachedUrl !== url) {
    const sql = neon(url);
    cachedDb = drizzle({ client: sql, schema });
    cachedUrl = url;
  }
  return cachedDb;
}

export function getTxDb(): NeonDatabase<typeof schema> | null {
  if (!isDatabaseConfigured()) {
    return null;
  }
  const url = process.env.DATABASE_URL!.trim();
  if (!cachedTxDb || cachedTxUrl !== url) {
    const pool = new Pool({
      connectionString: url,
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
    });
    cachedTxDb = drizzleServerless({ client: pool, schema });
    cachedTxUrl = url;
  }
  return cachedTxDb;
}
