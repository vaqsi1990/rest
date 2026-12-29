import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getSettings, getStorageMode, updateSettings } from "@/lib/store";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeOptionalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return "";
  const v = raw.trim();
  if (!v) return "";
  if (v.startsWith("https://") || v.startsWith("http://")) {
    return v.slice(0, 500);
  }
  return null;
}

export async function GET() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  try {
    const settings = await getSettings();
    return NextResponse.json({ settings, storage: getStorageMode() });
  } catch (error) {
    console.error("Failed to fetch settings:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireAdminApi();
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};

  if (body.restaurantName !== undefined) {
    const val =
      typeof body.restaurantName === "string"
        ? body.restaurantName.trim()
        : "";
    if (!val) {
      return NextResponse.json(
        { error: "invalid_restaurantName" },
        { status: 400 }
      );
    }
    patch.restaurantName = val.slice(0, 120);
  }

  const FIELD_LIMITS: Record<string, number> = {
    phone: 60,
    addressEn: 300,
    addressKa: 300,
    addressRu: 300,
    hoursEn: 120,
    hoursKa: 120,
    hoursRu: 120,
    wifiName: 80,
    wifiPassword: 80,
    telegramBotToken: 300,
    telegramChatId: 80,
  };
  for (const field of Object.keys(FIELD_LIMITS) as (keyof typeof FIELD_LIMITS)[]) {
    if (body[field] !== undefined) {
      const val = typeof body[field] === "string" ? body[field].trim() : "";
      patch[field] = val.slice(0, FIELD_LIMITS[field]);
    }
  }

  if (body.email !== undefined) {
    const val =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (val && (!EMAIL_RE.test(val) || val.length > 160)) {
      return NextResponse.json({ error: "invalid_email" }, { status: 400 });
    }
    patch.email = val;
  }

  for (const urlField of [
    "publicBaseUrl",
    "instagramUrl",
    "googleMapsUrl",
    "googleReviewUrl",
  ] as const) {
    if (body[urlField] !== undefined) {
      const cleaned = sanitizeOptionalUrl(body[urlField]);
      if (cleaned === null) {
        return NextResponse.json(
          { error: `invalid_${urlField}` },
          { status: 400 }
        );
      }
      patch[urlField] =
        urlField === "publicBaseUrl" ? cleaned.replace(/\/+$/, "") : cleaned;
    }
  }

  if (body.maxPartySize !== undefined) {
    const n = Number(body.maxPartySize);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      return NextResponse.json(
        { error: "invalid_max_party_size" },
        { status: 400 }
      );
    }
    patch.maxPartySize = n;
  }

  if (body.serviceChargePercent !== undefined) {
    const n = Number(body.serviceChargePercent);
    if (!Number.isInteger(n) || n < 0 || n > 30) {
      return NextResponse.json(
        { error: "invalid_service_charge" },
        { status: 400 }
      );
    }
    patch.serviceChargePercent = n;
  }

  if (body.openingHour !== undefined) {
    const n = Number(body.openingHour);
    if (!Number.isInteger(n) || n < 0 || n > 23) {
      return NextResponse.json(
        { error: "invalid_opening_hour" },
        { status: 400 }
      );
    }
    patch.openingHour = n;
  }

  if (body.closingHour !== undefined) {
    const n = Number(body.closingHour);
    if (!Number.isInteger(n) || n < 1 || n > 24) {
      return NextResponse.json(
        { error: "invalid_closing_hour" },
        { status: 400 }
      );
    }
    patch.closingHour = n;
  }

  if (body.totalSeats !== undefined) {
    const n = Number(body.totalSeats);
    if (!Number.isInteger(n) || n < 1 || n > 500) {
      return NextResponse.json(
        { error: "invalid_total_seats" },
        { status: 400 }
      );
    }
    patch.totalSeats = n;
  }

  if (body.reservationsOpen !== undefined) {
    patch.reservationsOpen = Boolean(body.reservationsOpen);
  }
  if (body.takeawayEnabled !== undefined) {
    patch.takeawayEnabled = Boolean(body.takeawayEnabled);
  }

  try {
    if (patch.openingHour !== undefined || patch.closingHour !== undefined) {
      let nextOpening = patch.openingHour as number | undefined;
      let nextClosing = patch.closingHour as number | undefined;
      if (nextOpening === undefined || nextClosing === undefined) {
        const current = await getSettings();
        if (nextOpening === undefined) nextOpening = current.openingHour;
        if (nextClosing === undefined) nextClosing = current.closingHour;
      }
      if (nextOpening >= nextClosing) {
        return NextResponse.json(
          { error: "invalid_hours_range" },
          { status: 400 }
        );
      }
    }

    const settings = await updateSettings(patch);
    revalidateTag("settings", { expire: 0 });
    revalidatePath("/[locale]", "layout");
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Failed to update settings:", error);
    return NextResponse.json({ error: "database_error" }, { status: 500 });
  }
}
