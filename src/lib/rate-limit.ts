import { consumeRateLimitDb, isRateLimitBlockedDb } from "./store";

type Bucket = {
  hits: number[];
};

type GlobalWithBuckets = typeof globalThis & {
  __nrRateLimits?: Map<string, Bucket>;
};

function getStore(): Map<string, Bucket> {
  const g = globalThis as GlobalWithBuckets;
  if (!g.__nrRateLimits) {
    g.__nrRateLimits = new Map<string, Bucket>();
  }
  return g.__nrRateLimits;
}

function checkRateLimitMemory(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const store = getStore();
  const now = Date.now();
  const cutoff = now - windowMs;

  let bucket = store.get(key);
  if (!bucket) {
    bucket = { hits: [] };
    store.set(key, bucket);
  }

  bucket.hits = bucket.hits.filter((ts) => ts > cutoff);

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.hits.push(now);

  if (store.size > 5000) {
    for (const [k, b] of store.entries()) {
      if (b.hits.every((ts) => ts <= cutoff)) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.hits.length),
    retryAfterSeconds: 0,
  };
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  try {
    const dbResult = await consumeRateLimitDb(key, limit, windowMs);
    if (dbResult) return dbResult;
  } catch (err) {
    console.warn("DB rate limit fallback to memory:", err);
  }
  return checkRateLimitMemory(key, limit, windowMs);
}

export async function isRateLimitBlocked(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  try {
    const dbResult = await isRateLimitBlockedDb(key, limit);
    if (typeof dbResult === "boolean") return dbResult;
  } catch (err) {
    console.warn("DB rate limit check fallback to memory:", err);
  }
  const bucket = getStore().get(key);
  if (!bucket) return false;
  const cutoff = Date.now() - windowMs;
  const activeHits = bucket.hits.filter((ts) => ts > cutoff);
  bucket.hits = activeHits;
  return activeHits.length >= limit;
}

export function getClientIp(request: Request): string {
  if (process.env.VERCEL === "1") {
    const vercelIp = request.headers.get("x-vercel-forwarded-for");
    if (vercelIp) {
      const first = vercelIp.split(",")[0]?.trim();
      if (first) return first;
    }
  }
  if (process.env.TRUST_CLOUDFLARE_IP === "1") {
    const cfIp = request.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
  }
  return "local";
}
