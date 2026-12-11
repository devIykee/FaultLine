import 'server-only';
import type { Db } from '@faultline/db';
import type { SQL } from 'drizzle-orm';

/** Runs raw SQL and returns rows on both postgres-js (array) and PGlite ({ rows }). */
export async function rows<T = Record<string, unknown>>(db: Db, q: SQL): Promise<T[]> {
  const r = (await db.execute(q)) as unknown;
  if (Array.isArray(r)) return r as T[];
  return ((r as { rows?: T[] }).rows ?? []) as T[];
}

export const num = (v: unknown): number => (v == null ? 0 : Number(v));
/** Timestamps come back as Date (postgres-js) or as text like "2026-12-10 12:03:00+00" (PGlite raw SQL). */
export const ms = (v: unknown): number => {
  if (v instanceof Date) return v.getTime();
  if (typeof v !== 'string') return Number(v);
  let s = v.trim().replace(' ', 'T');
  if (/[+-]\d\d$/.test(s)) s += ':00';
  else if (!/(Z|[+-]\d\d:\d\d)$/.test(s)) s += 'Z';
  return Date.parse(s);
};
