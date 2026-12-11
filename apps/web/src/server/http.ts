import 'server-only';
import { NextResponse } from 'next/server';
import { ConfigError } from './db';

export function jsonError(e: unknown, status = 500) {
  const msg =
    e instanceof ConfigError
      ? e.message
      : status === 500
        ? 'Something went wrong on the server. Try again in a minute.'
        : (e as Error).message;
  if (status === 500 && !(e instanceof ConfigError)) console.error('api error', (e as Error)?.message);
  return NextResponse.json({ error: msg }, { status: e instanceof ConfigError ? 503 : status });
}

const buckets = new Map<string, { n: number; reset: number }>();
const MAX_KEYS = 10_000;

/**
 * The client's address as the hosting proxy saw it. Railway appends the real address to X-Forwarded-For,
 * so the last entry is trusted; earlier entries come from the client and can be anything.
 */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  const last = xff?.split(',').at(-1)?.trim();
  return last || req.headers.get('x-real-ip') || 'local';
}

/** Fixed-window rate limit per IP (B11: swap routes 10 a minute, Action POST 20 a minute). */
export function rateLimited(req: Request, scope: string, perMinute: number): boolean {
  const key = `${scope}:${clientIp(req)}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.delete(key);
    buckets.set(key, { n: 1, reset: now + 60_000 });
    if (buckets.size > MAX_KEYS) {
      for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
      // Still full: drop the oldest windows (Map keeps insertion order).
      for (const k of buckets.keys()) {
        if (buckets.size <= MAX_KEYS) break;
        buckets.delete(k);
      }
    }
    return false;
  }
  b.n++;
  return b.n > perMinute;
}
