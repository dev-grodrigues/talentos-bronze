import "server-only";
import { headers } from "next/headers";

interface Bucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __tbRateLimitStore?: Map<string, Bucket>;
};

const store =
  globalForRateLimit.__tbRateLimitStore ??
  (globalForRateLimit.__tbRateLimitStore = new Map<string, Bucket>());

const MAX_STORE_KEYS = 10_000;

export async function getRequestIp(): Promise<string> {
  try {
    const h = await headers();
    const xff = h.get("x-forwarded-for");
    if (xff) return xff.split(",")[0]?.trim() || "unknown";
    return h.get("x-real-ip") || "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Rate limiter em janela deslizante.
 * Retorna `allowed: false` e o tempo restante em segundos quando exceder o limite.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (store.size > MAX_STORE_KEYS) {
    for (const [k, b] of store.entries()) {
      if (b.timestamps.every((t) => t <= cutoff)) store.delete(k);
    }
  }

  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, bucket);
    return { allowed: false, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);
  return { allowed: true };
}
