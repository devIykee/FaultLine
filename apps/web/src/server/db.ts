import 'server-only';
import { connectPglite, connectPostgres, type Db } from '@faultline/db';
import { env } from './env';

/**
 * One database per server process. With DATABASE_URL: Postgres. With FIXTURE_MODE=1 and no DATABASE_URL:
 * an in-memory PGlite seeded with sample data (B15). Otherwise the pages say how to configure it.
 */
const g = globalThis as unknown as { __faultlineDb?: Promise<Db> };

export class ConfigError extends Error {}

export function getDb(): Promise<Db> {
  if (!g.__faultlineDb) {
    g.__faultlineDb = (async () => {
      if (env.databaseUrl) return (await connectPostgres(env.databaseUrl, null)).db;
      if (env.fixture) {
        const { db } = await connectPglite();
        const { seedFixtures } = await import('./seed');
        await seedFixtures(db);
        startFixtureReplay(db);
        return db;
      }
      throw new ConfigError('DATABASE_URL is not set. Set it, or run with FIXTURE_MODE=1 for sample data.');
    })();
    g.__faultlineDb.catch(() => {
      g.__faultlineDb = undefined;
    });
  }
  return g.__faultlineDb;
}

/** Fixture mode keeps the band moving and replays feed events slowly over SSE (B15). */
function startFixtureReplay(db: Db) {
  let tick = 0;
  const timer = setInterval(async () => {
    try {
      const { sql } = await import('drizzle-orm');
      const bin = new Date(Math.floor(Date.now() / 10_000) * 10_000);
      const n = Math.max(0, Math.round(4.5 + (Math.random() - 0.5) * 5));
      await db.execute(sql`insert into launch_bins (bin_start, total, launchpad_new, dex_new, graduated) values (${bin}, ${n}, ${n}, 0, 0)
        on conflict (bin_start) do update set total = excluded.total`);
      tick++;
      if (tick % 9 === 0) {
        await db.execute(sql`insert into feed_events (kind, ref_id, created_at, payload)
          select 'rift_updated', id, now(), jsonb_build_object('coin', coin_id, 'fiat', fiat, 'sample', true) from rifts where closed_at is null order by random() limit 1`);
      }
    } catch {}
  }, 10_000);
  timer.unref?.();
}
