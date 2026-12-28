import { NextResponse } from "next/server";
import { listMenuItems } from "@/lib/store";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const onlyPreorder = searchParams.get("preorder") === "1";
    const { items, storage } = await listMenuItems({
      onlyAvailable: true,
      onlyPreorder,
    });
    return NextResponse.json({
      source: storage === "neon" ? "neon" : "local",
      items,
    });
  } catch (error) {
    console.error("Failed to fetch menu items:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
