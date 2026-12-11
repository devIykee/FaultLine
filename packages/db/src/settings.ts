/**
 * Site settings an admin can change at /admin, stored in the kv table (no migration needed).
 * The web app reads them on every request; the worker reads them before each Street Rate job.
 */
import { eq } from 'drizzle-orm';
import type { Db } from './client.js';
import { kv } from './schema.js';

export interface Settings {
  /** Street Rate pages, links, API routes and the Today cards. Off hides all of it from visitors. */
  streetRateVisible: boolean;
  /** The worker's Street Rate jobs (prices, FX, snapshots, rifts). Off saves CoinGecko credits. */
  streetRateCollect: boolean;
}

export const DEFAULT_SETTINGS: Settings = { streetRateVisible: true, streetRateCollect: true };

export interface SettingsChange {
  at: number;
  key: keyof Settings;
  value: boolean;
}

const KEY = 'settings';
const LOG_KEY = 'settings_log';

export function parseSettings(raw: unknown): Settings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[])
    if (typeof v[k] === 'boolean') out[k] = v[k] as boolean;
  return out;
}

export async function readSettings(db: Db): Promise<Settings> {
  const [row] = await db.select({ value: kv.value }).from(kv).where(eq(kv.key, KEY)).limit(1);
  return parseSettings(row?.value);
}

export async function readSettingsLog(db: Db): Promise<SettingsChange[]> {
  const [row] = await db.select({ value: kv.value }).from(kv).where(eq(kv.key, LOG_KEY)).limit(1);
  return Array.isArray(row?.value) ? (row.value as SettingsChange[]) : [];
}

/** Changes one setting and keeps the last 50 changes for the admin page. */
export async function writeSetting(
  db: Db,
  key: keyof Settings,
  value: boolean,
  now = Date.now(),
): Promise<Settings> {
  const next = { ...(await readSettings(db)), [key]: value };
  const at = new Date(now);
  await db
    .insert(kv)
    .values({ key: KEY, value: next, updatedAt: at })
    .onConflictDoUpdate({ target: kv.key, set: { value: next, updatedAt: at } });
  const log = [{ at: now, key, value }, ...(await readSettingsLog(db))].slice(0, 50);
  await db
    .insert(kv)
    .values({ key: LOG_KEY, value: log, updatedAt: at })
    .onConflictDoUpdate({ target: kv.key, set: { value: log, updatedAt: at } });
  return next;
}
