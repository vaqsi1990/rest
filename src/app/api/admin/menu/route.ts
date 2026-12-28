import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { MENU_CATEGORIES, type MenuCategory } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  createMenuItem,
  DuplicateSlugError,
  listMenuItems,
} from "@/lib/store";

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function asCategory(val: unknown): MenuCategory | null {
  if (
    typeof val === "string" &&
    (MENU_CATEGORIES as readonly string[]).includes(val)
  ) {
    return val as MenuCategory;
  }
  return null;
}

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { items, storage } = await listMenuItems();
  return NextResponse.json({ items, storage });
}

export async function POST(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const nameEn = typeof body.nameEn === "string" ? body.nameEn.trim() : "";
  const nameKa = typeof body.nameKa === "string" ? body.nameKa.trim() : "";
  const nameRu = typeof body.nameRu === "string" ? body.nameRu.trim() : "";
  const descriptionEn =
    typeof body.descriptionEn === "string" ? body.descriptionEn.trim() : "";
  const descriptionKa =
    typeof body.descriptionKa === "string" ? body.descriptionKa.trim() : "";
  const descriptionRu =
    typeof body.descriptionRu === "string" ? body.descriptionRu.trim() : "";

  const rawSlug = typeof body.slug === "string" ? body.slug : "";
  const slug = toSlug(rawSlug || nameEn);
  const category = asCategory(body.category);
  const priceNum = Number(body.priceGel);
  const sortOrderNum =
    body.sortOrder === undefined ? 0 : Number(body.sortOrder);

  if (
    !slug ||
    !category ||
    !Number.isFinite(priceNum) ||
    priceNum <= 0 ||
    priceNum > 99999 ||
    !Number.isInteger(sortOrderNum) ||
    nameEn.length < 1 ||
    nameKa.length < 1 ||
    nameRu.length < 1 ||
    descriptionEn.length < 1 ||
    descriptionKa.length < 1 ||
    descriptionRu.length < 1
  ) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  try {
    const item = await createMenuItem({
      slug,
      category,
      priceGel: priceNum.toFixed(2),
      isFeatured: Boolean(body.isFeatured),
      isAvailable: body.isAvailable === undefined ? true : Boolean(body.isAvailable),
      allowPreorder:
        body.allowPreorder === undefined ? true : Boolean(body.allowPreorder),
      sortOrder: sortOrderNum,
      nameEn,
      nameKa,
      nameRu,
      descriptionEn,
      descriptionKa,
      descriptionRu,
    });

    revalidateTag("menu", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateSlugError) {
      return NextResponse.json({ error: "duplicate_slug" }, { status: 409 });
    }
    console.error("Failed to create menu item:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
