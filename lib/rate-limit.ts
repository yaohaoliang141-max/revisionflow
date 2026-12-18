/** 极简的内存限流：单实例部署够用；多实例部署请改用网关或 Redis 限流。 */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { allowed: false, retryAfterSec: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000)
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimit() {
  hits.clear();
}
