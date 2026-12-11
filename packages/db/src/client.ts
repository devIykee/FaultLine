import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.js';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export { schema };

/**
 * Where the SQL migrations live. Source runs resolve next to this file; the bundled worker
 * (dist/index.js) carries a copy in dist/drizzle; Next.js server bundles fall back to the repo path.
 */
// A function argument (not a literal) keeps bundlers from treating the folder as an asset to bundle.
const here = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

export function findMigrations(): string {
  const candidates = [
    process.env.MIGRATIONS_DIR,
    here('../drizzle'),
    here('./drizzle'),
    join(process.cwd(), 'packages/db/drizzle'),
    join(process.cwd(), '../../packages/db/drizzle'),
  ];
  for (const c of candidates) if (c && existsSync(join(c, 'meta', '_journal.json'))) return c;
  throw new Error('Database migrations not found. Set MIGRATIONS_DIR to the packages/db/drizzle folder.');
}

/**
 * drizzle-orm's postgres-js driver makes the date serializers pass values through untouched, which is
 * fine for typed queries (drizzle turns Dates into strings first) but breaks raw sql`` templates with
 * a Date parameter: postgres-js picks the timestamptz type for it and then fails to write the Date.
 * PGlite accepts Dates, so only a real Postgres shows this. Call after every drizzle() on the client.
 */
export function serializeDates(serializers: Record<string, (x: unknown) => unknown>): void {
  for (const oid of ['1082', '1114', '1184']) {
    const inner = serializers[oid] ?? ((x: unknown) => x);
    serializers[oid] = (x: unknown) => (x instanceof Date ? x.toISOString() : inner(x));
  }
}

/** Postgres for the app (DATABASE_URL). */
export async function connectPostgres(
  url: string,
  migrationsDir: string | null = findMigrations(),
): Promise<{ db: Db; close: () => Promise<void> }> {
  const { default: postgres } = await import('postgres');
  const { drizzle } = await import('drizzle-orm/postgres-js');
  const sql = postgres(url, { max: 5, prepare: false, onnotice: () => {} });
  const db = drizzle(sql, { schema }) as unknown as Db;
  if (migrationsDir) {
    const { migrate } = await import('drizzle-orm/postgres-js/migrator');
    await migrate(drizzle(sql), { migrationsFolder: migrationsDir });
  }
  serializeDates(sql.options.serializers);
  return { db, close: () => sql.end({ timeout: 5 }) };
}

/** In-memory PGlite for tests and fixture mode. */
export async function connectPglite(
  migrationsDir = findMigrations(),
): Promise<{ db: Db; close: () => Promise<void> }> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const client = new PGlite();
  const raw = drizzle(client, { schema });
  await migrate(raw, { migrationsFolder: migrationsDir });
  return { db: raw as unknown as Db, close: () => client.close() };
}
