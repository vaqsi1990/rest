import { connection, NextResponse } from "next/server";
import { loadOrderMenuItems, loadPreorderMenuItems } from "@/lib/menu";
import { getStorageMode } from "@/lib/store";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const onlyPreorder = searchParams.get("preorder") === "1";
    const items = onlyPreorder
      ? await loadPreorderMenuItems()
      : await loadOrderMenuItems();
    const storage = getStorageMode();
    return NextResponse.json(
      {
        source: storage === "neon" ? "neon" : "local",
        items,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        },
      }
    );
  } catch (error) {
    console.error("Failed to fetch menu items:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
