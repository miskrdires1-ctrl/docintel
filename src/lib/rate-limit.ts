// Best-effort in-memory sliding-window limiter. On serverless platforms each instance
// keeps its own counters, which still blunts bursts against a single warm instance.
const bucketStore = ((globalThis as { __docintelRateBuckets?: Map<string, number[]> })
  .__docintelRateBuckets ??= new Map<string, number[]>());

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const hits = (bucketStore.get(key) ?? []).filter((time) => time > cutoff);
  if (hits.length >= limit) {
    bucketStore.set(key, hits);
    const retryAfterSec = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
    return { ok: false, retryAfterSec };
  }
  hits.push(now);
  bucketStore.set(key, hits);
  if (bucketStore.size > 5000) {
    for (const [bucketKey, bucket] of bucketStore) {
      if (!bucket.some((time) => time > cutoff)) bucketStore.delete(bucketKey);
    }
  }
  return { ok: true, retryAfterSec: 0 };
}
