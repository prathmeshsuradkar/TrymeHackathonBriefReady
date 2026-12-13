import { createAdminSupabaseClient } from "@/lib/supabase/admin";

interface RateBucket {
  count: number;
  resetAt: number;
}

const LOCAL_RATE_BUCKETS = new Map<string, RateBucket>();

/**
 * Atomic in-database fixed-window rate limiter using Postgres RPC `increment_rate_limit`,
 * with bounded in-memory fallback for local dev/test without Supabase.
 * No Redis/Upstash required (free-tier compliant).
 */
export async function checkRateLimit(params: {
  key: string;
  limit: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
  const { key, limit, windowSeconds } = params;
  const now = Date.now();
  const windowMs = windowSeconds * 1000;

  const admin = createAdminSupabaseClient();
  if (admin) {
    try {
      const { data, error } = await admin.rpc("increment_rate_limit", {
        p_bucket_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as {
          allowed: boolean;
          remaining: number;
          reset_at: string;
        };
        return {
          allowed: Boolean(row.allowed),
          remaining: Number(row.remaining ?? 0),
          resetAt: String(row.reset_at),
        };
      }
    } catch {
      // Fallback to in-memory limiter if migration 002 RPC has not been applied yet
    }
  }

  // Prevent unbounded local map growth
  if (LOCAL_RATE_BUCKETS.size > 2000) {
    for (const [k, bucket] of LOCAL_RATE_BUCKETS.entries()) {
      if (bucket.resetAt <= now) LOCAL_RATE_BUCKETS.delete(k);
    }
  }

  const local = LOCAL_RATE_BUCKETS.get(key);
  if (!local || local.resetAt <= now) {
    const resetAt = now + windowMs;
    LOCAL_RATE_BUCKETS.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: limit - 1,
      resetAt: new Date(resetAt).toISOString(),
    };
  }

  if (local.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(local.resetAt).toISOString(),
    };
  }

  local.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - local.count),
    resetAt: new Date(local.resetAt).toISOString(),
  };
}
