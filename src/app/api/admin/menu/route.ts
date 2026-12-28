import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { MENU_CATEGORIES, type MenuCategory } from "@/db/schema";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  getMinVariantPrice,
  MENU_STATIONS,
  normalizeModifiersInput,
  normalizeQuickCountsInput,
  normalizeTimeHHMM,
  normalizeVariantsInput,
  PRICING_UNITS,
  sanitizeDietaryTags,
  type MenuStation,
  type PricingUnit,
} from "@/lib/menu-helpers";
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

function asPricingUnit(val: unknown): PricingUnit | null {
  if (val === undefined || val === null || val === "") return "portion";
  if (
    typeof val === "string" &&
    (PRICING_UNITS as readonly string[]).includes(val)
  ) {
    return val as PricingUnit;
  }
  return null;
}

function asStation(val: unknown): MenuStation {
  if (
    typeof val === "string" &&
    (MENU_STATIONS as readonly string[]).includes(val)
  ) {
    return val as MenuStation;
  }
  return "kitchen";
}

function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  if (
    (v.startsWith("/") && !v.startsWith("//")) ||
    v.startsWith("https://") ||
    v.startsWith("http://")
  ) {
    return v.slice(0, 500);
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
  const pricingUnit = asPricingUnit(body.pricingUnit);
  const variants = normalizeVariantsInput(body.variants);
  const modifiers = normalizeModifiersInput(body.modifiers);

  if (pricingUnit === null || variants === null || modifiers === null) {
    return NextResponse.json({ error: "validation_error" }, { status: 400 });
  }

  const minQuantity =
    body.minQuantity === undefined || body.minQuantity === ""
      ? 1
      : Number(body.minQuantity);
  const maxQuantity =
    body.maxQuantity === undefined || body.maxQuantity === ""
      ? pricingUnit === "piece"
        ? 100
        : 50
      : Number(body.maxQuantity);

  if (
    !Number.isInteger(minQuantity) ||
    minQuantity < 1 ||
    minQuantity > 100 ||
    !Number.isInteger(maxQuantity) ||
    maxQuantity < minQuantity ||
    maxQuantity > 500
  ) {
    return NextResponse.json(
      { error: "invalid_quantity_bounds" },
      { status: 400 }
    );
  }

  const quickCounts = normalizeQuickCountsInput(
    body.quickCounts,
    minQuantity,
    maxQuantity
  );

  const rawPrice =
    body.priceGel === undefined || body.priceGel === null || body.priceGel === ""
      ? ""
      : String(body.priceGel);
  const resolvedPriceGel =
    variants.length > 0
      ? getMinVariantPrice(variants, rawPrice)
      : Number(rawPrice).toFixed(2);
  const priceNum = Number(resolvedPriceGel);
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
      priceGel: resolvedPriceGel,
      pricingUnit,
      minQuantity,
      maxQuantity,
      quickCounts,
      variants,
      imageUrl: sanitizeImageUrl(body.imageUrl),
      station: asStation(body.station),
      dietaryTags: sanitizeDietaryTags(body.dietaryTags),
      modifiers,
      availableFrom: normalizeTimeHHMM(body.availableFrom),
      availableUntil: normalizeTimeHHMM(body.availableUntil),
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
