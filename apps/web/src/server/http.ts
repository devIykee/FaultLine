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

/** Fixed-window rate limit per IP (B11: swap routes 10 a minute, Action POST 20 a minute). */
export function rateLimited(req: Request, scope: string, perMinute: number): boolean {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + 60_000 });
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return false;
  }
  b.n++;
  return b.n > perMinute;
}
