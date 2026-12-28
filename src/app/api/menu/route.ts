import { NextResponse } from "next/server";
import { listMenuItems } from "@/lib/store";

export async function GET() {
  try {
    const { items, storage } = await listMenuItems({ onlyAvailable: true });
    return NextResponse.json({
      source: storage === "neon" ? "neon" : "local",
      items,
    });
  } catch (error) {
    console.error("Failed to fetch menu items:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
