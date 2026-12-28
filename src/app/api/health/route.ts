import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      ok: true,
      database: "not_configured",
    });
  }

  try {
    const db = getDb();
    if (!db) {
      return NextResponse.json({
        ok: true,
        database: "not_configured",
      });
    }

    await db.execute(sql`select 1`);
    return NextResponse.json({
      ok: true,
      database: "connected",
    });
  } catch (error) {
    console.error("Database health check failed:", error);
    return NextResponse.json(
      {
        ok: false,
        database: "error",
      },
      { status: 503 }
    );
  }
}
