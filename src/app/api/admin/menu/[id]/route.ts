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
  deleteMenuItem,
  DuplicateSlugError,
  listMenuItems,
  updateMenuItem,
  type MenuItemInput,
} from "@/lib/store";

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const patch: Partial<MenuItemInput> = {};

  if (body.slug !== undefined) {
    const s = typeof body.slug === "string" ? toSlug(body.slug) : "";
    if (!s) return NextResponse.json({ error: "invalid_slug" }, { status: 400 });
    patch.slug = s;
  }

  if (body.category !== undefined) {
    if (
      typeof body.category !== "string" ||
      !(MENU_CATEGORIES as readonly string[]).includes(body.category)
    ) {
      return NextResponse.json({ error: "invalid_category" }, { status: 400 });
    }
    patch.category = body.category as MenuCategory;
  }

  if (body.pricingUnit !== undefined) {
    if (
      typeof body.pricingUnit !== "string" ||
      !(PRICING_UNITS as readonly string[]).includes(body.pricingUnit)
    ) {
      return NextResponse.json(
        { error: "invalid_pricing_unit" },
        { status: 400 }
      );
    }
    patch.pricingUnit = body.pricingUnit as PricingUnit;
  }

  if (body.station !== undefined) {
    if (
      typeof body.station !== "string" ||
      !(MENU_STATIONS as readonly string[]).includes(body.station)
    ) {
      return NextResponse.json({ error: "invalid_station" }, { status: 400 });
    }
    patch.station = body.station as MenuStation;
  }

  if (body.imageUrl !== undefined) {
    patch.imageUrl = sanitizeImageUrl(body.imageUrl);
  }
  if (body.dietaryTags !== undefined) {
    patch.dietaryTags = sanitizeDietaryTags(body.dietaryTags);
  }
  if (body.availableFrom !== undefined) {
    patch.availableFrom = normalizeTimeHHMM(body.availableFrom);
  }
  if (body.availableUntil !== undefined) {
    patch.availableUntil = normalizeTimeHHMM(body.availableUntil);
  }

  if (body.variants !== undefined) {
    const variants = normalizeVariantsInput(body.variants);
    if (variants === null) {
      return NextResponse.json({ error: "invalid_variants" }, { status: 400 });
    }
    patch.variants = variants;
  }

  if (body.modifiers !== undefined) {
    const modifiers = normalizeModifiersInput(body.modifiers);
    if (modifiers === null) {
      return NextResponse.json({ error: "invalid_modifiers" }, { status: 400 });
    }
    patch.modifiers = modifiers;
  }

  const needsBoundsCheck =
    body.minQuantity !== undefined ||
    body.maxQuantity !== undefined ||
    body.quickCounts !== undefined;

  if (needsBoundsCheck) {
    const { items } = await listMenuItems();
    const existing = items.find((m) => m.id === id);
    if (!existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const nextMin =
      body.minQuantity !== undefined
        ? Number(body.minQuantity)
        : existing.minQuantity;
    const nextMax =
      body.maxQuantity !== undefined
        ? Number(body.maxQuantity)
        : existing.maxQuantity;

    if (
      !Number.isInteger(nextMin) ||
      nextMin < 1 ||
      nextMin > 100 ||
      !Number.isInteger(nextMax) ||
      nextMax < nextMin ||
      nextMax > 500
    ) {
      return NextResponse.json(
        { error: "invalid_quantity_bounds" },
        { status: 400 }
      );
    }

    if (body.minQuantity !== undefined) patch.minQuantity = nextMin;
    if (body.maxQuantity !== undefined) patch.maxQuantity = nextMax;

    if (body.quickCounts !== undefined) {
      patch.quickCounts = normalizeQuickCountsInput(
        body.quickCounts,
        nextMin,
        nextMax
      );
    } else {
      patch.quickCounts = normalizeQuickCountsInput(
        existing.quickCounts,
        nextMin,
        nextMax
      );
    }
  }

  if (patch.variants && patch.variants.length > 0) {
    const fallback =
      body.priceGel !== undefined && body.priceGel !== ""
        ? String(body.priceGel)
        : "0";
    patch.priceGel = getMinVariantPrice(patch.variants, fallback);
  } else if (body.priceGel !== undefined) {
    const priceNum = Number(body.priceGel);
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 99999) {
      return NextResponse.json({ error: "invalid_price" }, { status: 400 });
    }
    patch.priceGel = priceNum.toFixed(2);
  }

  if (body.isFeatured !== undefined) patch.isFeatured = Boolean(body.isFeatured);
  if (body.isAvailable !== undefined)
    patch.isAvailable = Boolean(body.isAvailable);
  if (body.allowPreorder !== undefined)
    patch.allowPreorder = Boolean(body.allowPreorder);

  if (body.sortOrder !== undefined) {
    const n = Number(body.sortOrder);
    if (!Number.isInteger(n)) {
      return NextResponse.json({ error: "invalid_sort_order" }, { status: 400 });
    }
    patch.sortOrder = n;
  }

  for (const field of [
    "nameEn",
    "nameKa",
    "nameRu",
    "descriptionEn",
    "descriptionKa",
    "descriptionRu",
  ] as const) {
    if (body[field] !== undefined) {
      const val = typeof body[field] === "string" ? body[field].trim() : "";
      if (!val) {
        return NextResponse.json(
          { error: `invalid_${field}` },
          { status: 400 }
        );
      }
      patch[field] = val;
    }
  }

  try {
    const item = await updateMenuItem(id, patch);
    if (!item) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateTag("menu", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof DuplicateSlugError) {
      return NextResponse.json({ error: "duplicate_slug" }, { status: 409 });
    }
    console.error("Failed to update menu item:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  try {
    const deleted = await deleteMenuItem(id);
    if (!deleted) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    revalidateTag("menu", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete menu item:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
