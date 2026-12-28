import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { StaffRole } from "./order-workflow";
import {
  createAdminSession,
  deleteAdminSession,
  getValidAdminSession,
  type StaffSession,
} from "./store";

export type { StaffSession };

export const ADMIN_COOKIE_NAME = "nr_admin_session";
export const KITCHEN_COOKIE_NAME = "nr_kitchen_session";
export const SERVING_COOKIE_NAME = "nr_serving_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() || "12345678";
}

export function getKitchenPassword(): string {
  return process.env.KITCHEN_PASSWORD?.trim() || "1234";
}

export function getServingPassword(): string {
  return process.env.SERVING_PASSWORD?.trim() || getAdminPassword();
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqualPassword(input: string, expectedPassword: string): boolean {
  const expected = createHash("sha256").update(expectedPassword).digest();
  const actual = createHash("sha256").update(input).digest();
  return timingSafeEqual(expected, actual);
}

export function verifyAdminPassword(input: string): boolean {
  return safeEqualPassword(input, getAdminPassword());
}

export function verifyKitchenPassword(input: string): boolean {
  return safeEqualPassword(input, getKitchenPassword());
}

export function verifyServingPassword(input: string): boolean {
  return (
    safeEqualPassword(input, getServingPassword()) ||
    safeEqualPassword(input, getAdminPassword())
  );
}

async function createSessionCookie(
  cookieName: string,
  role: StaffRole,
  staffName: string
): Promise<void> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  const cleanName = staffName.trim().slice(0, 80) || role.toUpperCase();

  await createAdminSession(tokenHash, expiresAt, role, cleanName);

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
  await clearSessionCookie(KITCHEN_COOKIE_NAME);
  return createSessionCookie(ADMIN_COOKIE_NAME, "admin", staffName);
}

export async function clearAdminSessionCookie(): Promise<void> {
  return clearSessionCookie(ADMIN_COOKIE_NAME);
}

export async function createKitchenSessionCookie(
  staffName = "Kitchen Staff"
): Promise<void> {
  await clearSessionCookie(ADMIN_COOKIE_NAME);
  return createSessionCookie(KITCHEN_COOKIE_NAME, "kitchen", staffName);
}

export async function clearKitchenSessionCookie(): Promise<void> {
  return clearSessionCookie(KITCHEN_COOKIE_NAME);
}

export async function createServingSessionCookie(
  staffName = "Serving Staff"
): Promise<void> {
  return createSessionCookie(SERVING_COOKIE_NAME, "server", staffName);
}

export async function clearServingSessionCookie(): Promise<void> {
  return clearSessionCookie(SERVING_COOKIE_NAME);
}

export async function getAdminSession(): Promise<StaffSession | null> {
  const session = await readSessionByCookie(ADMIN_COOKIE_NAME);
  return session?.role === "admin" ? session : null;
}

export async function getKitchenSession(): Promise<StaffSession | null> {
  const kitchen = await readSessionByCookie(KITCHEN_COOKIE_NAME);
  return kitchen?.role === "kitchen" ? kitchen : null;
}

export async function getServingSession(): Promise<StaffSession | null> {
  const serving = await readSessionByCookie(SERVING_COOKIE_NAME);
  if (serving && (serving.role === "server" || serving.role === "admin")) {
    return serving;
  }
  const admin = await readSessionByCookie(ADMIN_COOKIE_NAME);
  if (admin && admin.role === "admin") {
    return admin;
  }
  return null;
}

export async function getAnyStaffSession(): Promise<StaffSession | null> {
  return (
    (await getAdminSession()) ??
    (await getKitchenSession()) ??
    (await getServingSession())
  );
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return (await getAdminSession()) !== null;
}

export async function isKitchenAuthenticated(): Promise<boolean> {
  return (await getKitchenSession()) !== null;
}

export async function isServingAuthenticated(): Promise<boolean> {
  return (await getServingSession()) !== null;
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

export async function requireServingApi(): Promise<NextResponse | null> {
  const ok = await isServingAuthenticated();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
