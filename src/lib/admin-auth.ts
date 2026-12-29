import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { StaffRole } from "./order-workflow";
import {
  checkRateLimit,
  getClientIp,
  isRateLimitBlocked,
} from "./rate-limit";
import {
  createAdminSession,
  deleteAdminSession,
  getRawSettings,
  getValidAdminSession,
  isWaiterAccountActive,
  type StaffSession,
} from "./store";

export type { StaffSession };

export const ADMIN_COOKIE_NAME = "nr_admin_session";
export const KITCHEN_COOKIE_NAME = "nr_kitchen_session";
export const WAITER_COOKIE_NAME = "nr_waiter_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() || "12345678";
}

export function getKitchenPassword(): string {
  return process.env.KITCHEN_PASSWORD?.trim() || "1234";
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

const DUMMY_PASSWORD_HASH = `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;

export function verifyPasswordHash(plain: string, stored: string): boolean {
  if (plain.length > 128) return false;
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = scryptSync(plain, salt, 64);
    const expected = Buffer.from(hexHash, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyDummyPassword(plain: string): void {
  if (plain.length > 128) return;
  verifyPasswordHash(plain, DUMMY_PASSWORD_HASH);
}

export async function verifyTablePin(
  request: Request,
  table: { id: number; tablePin: string | null },
  providedPin: string
): Promise<
  | { ok: true }
  | {
      ok: false;
      status: 403 | 429;
      error: "invalid_pin" | "rate_limited";
      retryAfterSeconds?: number;
    }
> {
  if (!table.tablePin) return { ok: true };
  const pinKey = `table-pin:${getClientIp(request)}:${table.id}`;
  if (await isRateLimitBlocked(pinKey, 10, 15 * 60 * 1000)) {
    return { ok: false, status: 429, error: "rate_limited", retryAfterSeconds: 60 };
  }
  const cleanPin = providedPin.trim();
  if (!cleanPin || !safeEqualPassword(cleanPin, table.tablePin)) {
    const rl = await checkRateLimit(pinKey, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return {
        ok: false,
        status: 429,
        error: "rate_limited",
        retryAfterSeconds: rl.retryAfterSeconds,
      };
    }
    return { ok: false, status: 403, error: "invalid_pin" };
  }
  return { ok: true };
}

function safeEqualPassword(input: string, expectedPassword: string): boolean {
  const expected = createHash("sha256").update(expectedPassword).digest();
  const actual = createHash("sha256").update(input).digest();
  return timingSafeEqual(expected, actual);
}

export async function verifyAdminPassword(input: string): Promise<boolean> {
  const settings = await getRawSettings();
  if (settings.adminPasswordHash) {
    return verifyPasswordHash(input, settings.adminPasswordHash);
  }
  return safeEqualPassword(input, getAdminPassword());
}

export async function verifyKitchenPassword(input: string): Promise<boolean> {
  const settings = await getRawSettings();
  if (settings.kitchenPasswordHash) {
    return verifyPasswordHash(input, settings.kitchenPasswordHash);
  }
  return safeEqualPassword(input, getKitchenPassword());
}

async function createSessionCookie(
  cookieName: string,
  role: StaffRole,
  staffName: string,
  waiterId: number | null = null
): Promise<void> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  const cleanName = staffName.trim().slice(0, 80) || role.toUpperCase();

  await createAdminSession(tokenHash, expiresAt, role, cleanName, waiterId);

  const cookieStore = await cookies();
  cookieStore.set(cookieName, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

async function clearSessionCookie(cookieName: string): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(cookieName)?.value;
  if (rawToken) {
    await deleteAdminSession(hashToken(rawToken));
  }
  cookieStore.delete(cookieName);
}

async function readSessionByCookie(
  cookieName: string
): Promise<StaffSession | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(cookieName)?.value;
  if (!rawToken || rawToken.length < 16) {
    return null;
  }
  return getValidAdminSession(hashToken(rawToken));
}

export async function createAdminSessionCookie(
  staffName = "Administrator"
): Promise<void> {
  await Promise.all([
    clearSessionCookie(ADMIN_COOKIE_NAME),
    clearSessionCookie(KITCHEN_COOKIE_NAME),
    clearSessionCookie(WAITER_COOKIE_NAME),
  ]);
  return createSessionCookie(ADMIN_COOKIE_NAME, "admin", staffName);
}

export async function clearAdminSessionCookie(): Promise<void> {
  return clearSessionCookie(ADMIN_COOKIE_NAME);
}

export async function createKitchenSessionCookie(
  staffName = "Kitchen Staff"
): Promise<void> {
  await Promise.all([
    clearSessionCookie(ADMIN_COOKIE_NAME),
    clearSessionCookie(KITCHEN_COOKIE_NAME),
    clearSessionCookie(WAITER_COOKIE_NAME),
  ]);
  return createSessionCookie(KITCHEN_COOKIE_NAME, "kitchen", staffName);
}

export async function clearKitchenSessionCookie(): Promise<void> {
  return clearSessionCookie(KITCHEN_COOKIE_NAME);
}

export async function createWaiterSessionCookie(
  waiterId: number,
  staffName: string
): Promise<void> {
  await Promise.all([
    clearSessionCookie(ADMIN_COOKIE_NAME),
    clearSessionCookie(KITCHEN_COOKIE_NAME),
    clearSessionCookie(WAITER_COOKIE_NAME),
  ]);
  return createSessionCookie(WAITER_COOKIE_NAME, "waiter", staffName, waiterId);
}

export async function clearWaiterSessionCookie(): Promise<void> {
  return clearSessionCookie(WAITER_COOKIE_NAME);
}

export async function getAdminSession(): Promise<StaffSession | null> {
  const session = await readSessionByCookie(ADMIN_COOKIE_NAME);
  return session?.role === "admin" ? session : null;
}

export async function getKitchenSession(): Promise<StaffSession | null> {
  const kitchen = await readSessionByCookie(KITCHEN_COOKIE_NAME);
  return kitchen?.role === "kitchen" ? kitchen : null;
}

export async function getWaiterSession(): Promise<StaffSession | null> {
  const session = await readSessionByCookie(WAITER_COOKIE_NAME);
  if (!session || session.role !== "waiter" || !session.waiterId) {
    return null;
  }
  const active = await isWaiterAccountActive(session.waiterId);
  if (!active) return null;
  return session;
}

export async function getAnyStaffSession(): Promise<StaffSession | null> {
  return (
    (await getAdminSession()) ??
    (await getKitchenSession()) ??
    (await getWaiterSession())
  );
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return (await getAdminSession()) !== null;
}

export async function isKitchenAuthenticated(): Promise<boolean> {
  return (await getKitchenSession()) !== null;
}

export async function isWaiterAuthenticated(): Promise<boolean> {
  return (await getWaiterSession()) !== null;
}

export async function requireAdminApi(): Promise<NextResponse | null> {
  const ok = await isAdminAuthenticated();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export async function requireKitchenApi(): Promise<NextResponse | null> {
  const ok = await isKitchenAuthenticated();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export async function requireWaiterApi(): Promise<NextResponse | null> {
  const ok = await isWaiterAuthenticated();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
