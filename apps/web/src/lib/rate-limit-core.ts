import { createHmac } from "node:crypto";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  backend: "upstash" | "local_fallback" | "unavailable";
}

const MAX_LOCAL_BUCKETS = 2000;
const localBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Extracts client IP preferring edge-verified headers over spoofable
 * client-supplied X-Forwarded-For prefixes (AUTH-02).
 */
export function extractClientIp(hdrs: Headers): string {
  const cfIp = hdrs.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = hdrs.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  // Fallback to rightmost non-empty proxy hop rather than attacker-controlled leftmost
  const xff = hdrs.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    const hop = parts[parts.length - 1];
    if (hop) return hop.slice(0, 64);
  }

  return "unknown";
}

/**
 * Salted HMAC-SHA256 hash for IP / identifier rate-limit keys so raw client
 * IPs and emails are never stored in Redis (AUTH-02).
 */
export function hashRateLimitKey(raw: string): string {
  const salt =
    process.env.RATE_LIMIT_SALT?.trim() ||
    process.env.INTERNAL_S2S_SIGNING_KEY?.trim() ||
    "dev-only-rate-limit-salt";
  return createHmac("sha256", salt).update(raw, "utf8").digest("hex").slice(0, 32);
}

function pruneLocalBuckets(now: number): void {
  for (const [k, v] of localBuckets.entries()) {
    if (v.resetAt <= now) {
      localBuckets.delete(k);
    }
  }
  while (localBuckets.size >= MAX_LOCAL_BUCKETS) {
    const oldestKey = localBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    localBuckets.delete(oldestKey);
  }
}

export function getLocalBucketCount(): number {
  return localBuckets.size;
}

export function resetLocalBucketsForTest(): void {
  localBuckets.clear();
}

export async function checkRateLimitCore(options: {
  key: string;
  limit: number;
  windowSeconds: number;
  failClosed?: boolean;
}): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = options;
  const failClosed = options.failClosed ?? process.env.NODE_ENV === "production";
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    try {
      const response = await fetch(`${upstashUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, windowSeconds, "NX"],
        ]),
        cache: "no-store",
      });

      if (response.ok) {
        const payload = (await response.json()) as Array<{ result?: number }>;
        const currentCount = Number(payload[0]?.result ?? 1);
        return {
          allowed: currentCount <= limit,
          remaining: Math.max(0, limit - currentCount),
          resetAt: Date.now() + windowSeconds * 1000,
          backend: "upstash",
        };
      }
    } catch {
      // Handled below based on failClosed policy
    }

    if (failClosed) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: Date.now() + windowSeconds * 1000,
        backend: "unavailable",
      };
    }
  } else if (failClosed) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: Date.now() + windowSeconds * 1000,
      backend: "unavailable",
    };
  }

  const now = Date.now();
  const existing = localBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    pruneLocalBuckets(now);
    const resetAt = now + windowSeconds * 1000;
    localBuckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAt,
      backend: "local_fallback",
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
    backend: "local_fallback",
  };
}
