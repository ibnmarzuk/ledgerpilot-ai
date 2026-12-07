/**
 * Small in-memory sliding-window limiter for the AI endpoints.
 *
 * Honest limits: state lives in one server instance, so on serverless hosting the effective
 * ceiling is "per warm instance". It still stops a signed-in user (or a script) hammering
 * the paid Gemini endpoints from a single connection; for a hard global cap use a shared
 * store (e.g. Redis) behind the same function signature.
 */
type Hit = number[];
const buckets = new Map<string, Hit>();
const MAX_KEYS = 5000;

export interface LimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()): LimitResult {
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((hits[0]! + windowMs - now) / 1000)) };
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > MAX_KEYS) {
    for (const [k, v] of buckets) {
      if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
      if (buckets.size <= MAX_KEYS * 0.8) break;
    }
  }
  return { ok: true, retryAfterSeconds: 0 };
}

export function resetRateLimits() {
  buckets.clear();
}
