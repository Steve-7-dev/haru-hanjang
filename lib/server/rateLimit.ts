import { sql } from '@/lib/server/db';

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSec: number };

/**
 * Sliding fixed-window counter stored in Postgres/PGlite.
 * bucketKey examples: "auth:ip:1.2.3.4", "caption:user:u_xxx:day:2026-12-05"
 */
export async function hitRateLimit(opts: {
  bucketKey: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStartIso = new Date(now - (now % opts.windowMs)).toISOString();
  const rows = await sql<{ window_start: string; hit_count: number }>(
    `SELECT window_start::text AS window_start, hit_count FROM rate_limits WHERE bucket_key = $1 LIMIT 1`,
    [opts.bucketKey],
  );
  const row = rows[0];
  if (!row || new Date(row.window_start).getTime() < now - opts.windowMs) {
    await sql(
      `INSERT INTO rate_limits (bucket_key, window_start, hit_count)
       VALUES ($1, $2, 1)
       ON CONFLICT (bucket_key) DO UPDATE
       SET window_start = EXCLUDED.window_start, hit_count = 1`,
      [opts.bucketKey, windowStartIso],
    );
    return { ok: true, remaining: Math.max(0, opts.limit - 1) };
  }
  if (row.hit_count >= opts.limit) {
    const elapsed = now - new Date(row.window_start).getTime();
    const retryAfterSec = Math.max(1, Math.ceil((opts.windowMs - elapsed) / 1000));
    return { ok: false, retryAfterSec };
  }
  await sql(
    `UPDATE rate_limits SET hit_count = hit_count + 1 WHERE bucket_key = $1`,
    [opts.bucketKey],
  );
  return { ok: true, remaining: Math.max(0, opts.limit - (row.hit_count + 1)) };
}

export function clientIp(request: Request): string {
  const xf = request.headers.get('x-forwarded-for');
  if (xf) {
    const first = xf.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  return 'unknown';
}
