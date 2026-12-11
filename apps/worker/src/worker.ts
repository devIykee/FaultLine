/** Builds the worker: context, stream, engines and jobs. Used by index.ts and smoke.ts. */
import { randomUUID } from 'node:crypto';
import { CoinGecko, G4Stream, liveTransport, type Transport } from '@faultline/coingecko';
import { ThemeIndex } from '@faultline/core';
import { connectPglite, connectPostgres, type Db, readSettings, t } from '@faultline/db';
import { Jupiter } from '@faultline/solana';
import pino from 'pino';
import { checkKey, loadMeter, saveMeter } from './credits.js';
import type { Ctx } from './ctx.js';
import { backfill, enrichNames, handleG4, restoreThemes } from './ingest.js';
import { ReceiptQueue } from './receipts.js';
import { Scheduler } from './scheduler.js';
import { Seismograph } from './seismo.js';
import {
  checkCoinGeckoTrending,
  checkGeckoTerminalTrending,
  checkNews,
  checkOutcomes,
  refreshBurstMarkets,
} from './signals.js';
import { StreetRate } from './streetrate.js';

export interface WorkerConfig {
  coingeckoKey: string;
  jupiterKey?: string;
  databaseUrl?: string;
  receiptsCluster: 'devnet' | 'mainnet-beta';
  mainnetRpc?: string;
  devnetRpc: string;
  attestorSecret?: string;
  dailyCreditCap: number;
  transport?: Transport;
  disableStream?: boolean;
}

export function configFromEnv(): WorkerConfig {
  const e = process.env;
  const cluster = e.RECEIPTS_CLUSTER === 'mainnet-beta' ? 'mainnet-beta' : 'devnet';
  if (!e.COINGECKO_API_KEY) throw new Error('COINGECKO_API_KEY is not set');
  return {
    coingeckoKey: e.COINGECKO_API_KEY,
    jupiterKey: e.JUPITER_API_KEY || undefined,
    databaseUrl: e.DATABASE_URL || undefined,
    receiptsCluster: cluster,
    mainnetRpc: e.SOLANA_RPC_URL || undefined,
    devnetRpc: e.DEVNET_RPC_URL || 'https://api.devnet.solana.com',
    attestorSecret: e.ATTESTOR_SECRET_KEY || undefined,
    dailyCreditCap: Number(e.CG_DAILY_CREDIT_CAP || 22000),
  };
}

export async function createWorker(cfg: WorkerConfig, opts: { db?: Db; now?: () => number } = {}) {
  const log = pino({
    level: process.env.LOG_LEVEL ?? 'info',
    redact: ['*.apiKey', '*.secret', '*.coingeckoKey'],
  });
  if (!opts.db && !cfg.databaseUrl && process.env.FIXTURE_MODE !== '1' && !process.env.SMOKE_IN_MEMORY)
    throw new Error(
      'DATABASE_URL is not set. The worker needs Postgres (set FIXTURE_MODE=1 for an in-memory database).',
    );
  const conn = opts.db
    ? { db: opts.db, close: async () => {} }
    : cfg.databaseUrl
      ? await connectPostgres(cfg.databaseUrl)
      : await connectPglite();
  const cg = new CoinGecko({
    transport: cfg.transport ?? liveTransport(cfg.coingeckoKey),
    perMinute: 400,
    log: (m, x) => log.warn(x, m),
  });
  const rpcUrl = cfg.receiptsCluster === 'devnet' ? cfg.devnetRpc : (cfg.mainnetRpc ?? '');
  const ctx: Ctx = {
    db: conn.db,
    cg,
    jup: new Jupiter({ apiKey: cfg.jupiterKey }),
    log,
    now: opts.now ?? Date.now,
    slowdown: { factor: 1, reasons: [] },
    receipts: { cluster: cfg.receiptsCluster, rpcUrl, secret: cfg.attestorSecret ?? null },
  };
  const themes = new ThemeIndex(() => randomUUID());
  const seismo = new Seismograph(ctx, themes);
  const street = new StreetRate(ctx);
  const receipts = new ReceiptQueue(ctx);
  const sched = new Scheduler(ctx);
  const stream = new G4Stream({
    apiKey: cfg.coingeckoKey,
    log: (m, x) => log.info(x, m),
    onMessageCounted: () => cg.meter.ws(),
  });
  const counters = { launches: 0, graduations: 0, dups: 0, backfilled: 0 };
  let minute = 0;

  stream.on('token', (m) => {
    handleG4(ctx, themes, m, 'ws')
      .then((r) => {
        if (r === 'new') counters.launches++;
        else if (r === 'graduated') counters.graduations++;
        else if (r === 'dup') counters.dups++;
      })
      .catch((e: Error) => log.warn({ err: e.message }, 'ingest failed'));
  });
  // Remember when data last arrived before a drop, so the backfill pages back to exactly there.
  let lastDataBeforeDrop: number | null = null;
  stream.on('state', (s: string) => {
    if (s !== 'open' && lastDataBeforeDrop == null) lastDataBeforeDrop = stream.lastDataAt ?? null;
  });
  stream.on('reconnected', () => {
    const since = lastDataBeforeDrop;
    lastDataBeforeDrop = null;
    backfill(ctx, themes, 10, since)
      .then((n) => {
        counters.backfilled += n;
        log.info({ added: n }, 'backfill after reconnect');
      })
      .catch((e: Error) => log.warn({ err: e.message }, 'backfill failed'));
  });

  const status = async () => ({
    socket: stream.state,
    lastMessageAt: stream.lastMessageAt,
    lastDataAt: stream.lastDataAt,
    g4Messages: stream.messages,
    counters,
    credits: { today: cg.meter.usage, estimated: cg.meter.credits },
    slowdown: ctx.slowdown,
    streetRateCollect: gate.on,
    restQueue: cg.limiter.pending,
    infoQueue: seismo.infoQueue.length,
    receipts: {
      enabled: receipts.enabled,
      address: receipts.address,
      cluster: cfg.receiptsCluster,
      pending: await receipts.pending(),
      lastError: receipts.lastError,
    },
    jobs: sched.jobs.map((j) => ({ name: j.name, lastOkAt: j.lastOkAt, lastError: j.lastError })),
  });

  // Seismograph
  sched.add('enrich-names', 10_000, () => enrichNames(ctx, themes), { slowable: false });
  sched.add('detect', 30_000, () => seismo.tick(), { slowable: false });
  sched.add('token-info', 5_000, () => seismo.fetchInfo(20), { slowable: false });
  sched.add('burst-markets', 60_000, () => refreshBurstMarkets(ctx, minute++));
  sched.add('gt-trending', 120_000, () => checkGeckoTerminalTrending(ctx));
  sched.add('cg-trending', 300_000, () => checkCoinGeckoTrending(ctx));
  sched.add('news', 600_000, () => checkNews(ctx));
  sched.add('outcomes', 300_000, () => checkOutcomes(ctx));
  sched.add('prune-themes', 3600_000, async () => themes.prune(ctx.now()), { runAtStart: false });
  // Street Rate. An admin can pause these at /admin (settings.streetRateCollect) to save credits;
  // the setting is read at most every 30 s.
  let gate = { at: 0, on: true };
  const streetOn = async () => {
    if (ctx.now() - gate.at > 30_000) {
      const on = await readSettings(ctx.db)
        .then((s) => s.streetRateCollect)
        .catch(() => gate.on);
      if (on !== gate.on) log.info({ on }, 'street rate collection switched');
      gate = { at: ctx.now(), on };
    }
    return gate.on;
  };
  const street$ = (run: () => Promise<unknown>) => async () => ((await streetOn()) ? run() : undefined);
  sched.add(
    'global-prices',
    60_000,
    street$(() => street.refreshGlobal()),
  );
  sched.add(
    'fx',
    300_000,
    street$(() => street.refreshFx()),
  );
  sched.add(
    'jupiter-fee',
    1800_000,
    street$(() => street.refreshJupiterFee()),
  );
  sched.add(
    'discover',
    24 * 3600_000,
    street$(() => street.discover()),
  );
  sched.add(
    'street-snapshot',
    300_000,
    street$(async () => {
      const [any] = await ctx.db.select({ c: t.marketUniverse.coinId }).from(t.marketUniverse).limit(1);
      if (!any) return; // discovery has not finished yet
      return street.snapshot();
    }),
  );
  // Upkeep
  sched.add('receipts', 5_000, () => receipts.step(), { slowable: false });
  sched.add('credits-save', 60_000, () => saveMeter(ctx), { slowable: false, runAtStart: false });
  sched.add('credits-key', 600_000, () => checkKey(ctx, cfg.dailyCreditCap), { slowable: false });
  sched.add(
    'heartbeat',
    15_000,
    async () => {
      const s = await status();
      const row = { worker: 'main', beatAt: new Date(ctx.now()), status: s };
      await ctx.db
        .insert(t.heartbeats)
        .values(row)
        .onConflictDoUpdate({ target: t.heartbeats.worker, set: row });
    },
    { slowable: false },
  );

  return {
    ctx,
    themes,
    seismo,
    street,
    receipts,
    stream,
    sched,
    counters,
    status,
    async start() {
      await loadMeter(ctx);
      const restored = await restoreThemes(ctx, themes);
      await receipts.init();
      log.info(
        {
          restoredThemes: restored,
          receipts: receipts.enabled ? receipts.address : 'disabled',
          cluster: cfg.receiptsCluster,
        },
        'worker starting',
      );
      if (!cfg.disableStream) {
        stream.start();
        // A deploy or restart also leaves a gap: fill it from the REST list.
        backfill(ctx, themes)
          .then((n) => {
            counters.backfilled += n;
            log.info({ added: n }, 'backfill at start');
          })
          .catch((e: Error) => log.warn({ err: e.message }, 'backfill at start failed'));
      }
      sched.start();
    },
    async stop() {
      sched.stop();
      stream.stop();
      await saveMeter(ctx).catch(() => {});
      await conn.close();
    },
  };
}
