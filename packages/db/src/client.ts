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
function migrationsDir(): string {
  const candidates = [
    process.env.MIGRATIONS_DIR,
    fileURLToPath(new URL('../drizzle', import.meta.url)),
    fileURLToPath(new URL('./drizzle', import.meta.url)),
    join(process.cwd(), 'packages/db/drizzle'),
    join(process.cwd(), '../../packages/db/drizzle'),
  ];
  for (const c of candidates) if (c && existsSync(join(c, 'meta', '_journal.json'))) return c;
  throw new Error('Database migrations not found. Set MIGRATIONS_DIR to the packages/db/drizzle folder.');
}
export const MIGRATIONS_DIR = migrationsDir();

/** Postgres for the app (DATABASE_URL). */
export async function connectPostgres(
  url: string,
  migrationsDir = MIGRATIONS_DIR,
): Promise<{ db: Db; close: () => Promise<void> }> {
  const { default: postgres } = await import('postgres');
  const { drizzle } = await import('drizzle-orm/postgres-js');
  const sql = postgres(url, { max: 5, prepare: false, onnotice: () => {} });
  const db = drizzle(sql, { schema }) as unknown as Db;
  if (migrationsDir) {
    const { migrate } = await import('drizzle-orm/postgres-js/migrator');
    await migrate(drizzle(sql), { migrationsFolder: migrationsDir });
  }
  return { db, close: () => sql.end({ timeout: 5 }) };
}

/** In-memory PGlite for tests and fixture mode. */
export async function connectPglite(
  migrationsDir = MIGRATIONS_DIR,
): Promise<{ db: Db; close: () => Promise<void> }> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const client = new PGlite();
  const raw = drizzle(client, { schema });
  await migrate(raw, { migrationsFolder: migrationsDir });
  return { db: raw as unknown as Db, close: () => client.close() };
}
