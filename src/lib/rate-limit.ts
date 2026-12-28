import { consumeRateLimitDb } from "./store";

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

export function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    const first = vercelIp.split(",")[0]?.trim();
    if (first) return first;
  }
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return "local";
}
