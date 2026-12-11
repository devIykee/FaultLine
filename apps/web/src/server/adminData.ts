import 'server-only';
import { type Db, readSettings, readSettingsLog } from '@faultline/db';
import { sql } from 'drizzle-orm';
import { env } from './env';
import { ms, num, rows } from './sql';

type Row = Record<string, unknown>;

export interface WorkerStatus {
  socket?: string;
  lastDataAt?: number | null;
  g4Messages?: number;
  counters?: { launches: number; graduations: number; dups: number; backfilled: number };
  credits?: { estimated?: number };
  slowdown?: { factor: number; reasons: string[] };
  streetRateCollect?: boolean;
  restQueue?: number;
  infoQueue?: number;
  receipts?: {
    enabled: boolean;
    address: string | null;
    cluster: string;
    pending: number;
    lastError: string | null;
  };
  jobs?: { name: string; lastOkAt: number | null; lastError: string | null }[];
}

/** Everything the admin page shows, in one round of queries. Reads only; no secrets. */
export async function adminOverview(db: Db, now = Date.now()) {
  const [settings, log, beats, counts, credit, recentReceipts, recentBursts] = await Promise.all([
    readSettings(db),
    readSettingsLog(db),
    rows<Row>(db, sql`select worker, beat_at, status from heartbeats order by worker`),
    rows<Row>(
      db,
      sql`select
        (select count(*) from launches where created_at > now() - interval '1 hour') as launches_1h,
        (select count(*) from launches where created_at > now() - interval '24 hours') as launches_24h,
        (select max(bin_start) from launch_bins where total > 0) as last_bin,
        (select count(*) from bursts where detected_at > now() - interval '24 hours') as bursts_24h,
        (select count(*) from bursts where detected_at > now() - interval '7 days') as bursts_7d,
        (select count(*) from bursts where status = 'active') as bursts_active,
        (select max(detected_at) from bursts) as last_burst,
        (select count(*) from rifts where closed_at is null) as rifts_open,
        (select max(taken_at) from premium_snapshots) as last_snapshot,
        (select count(*) from receipts) as receipts_total,
        (select count(*) from receipts where status in ('queued', 'sent')) as receipts_pending,
        (select count(*) from receipts where status = 'failed') as receipts_failed`,
    ),
    rows<Row>(
      db,
      sql`select day, rest_calls, ws_messages, estimated_credits, key_snapshot from credit_usage order by day desc limit 14`,
    ),
    rows<Row>(
      db,
      sql`select id, kind, ref_id, cluster, status, error, attempts, created_at from receipts order by created_at desc limit 10`,
    ),
    rows<Row>(
      db,
      sql`select id, label, magnitude, token_count, distinct_creators, status, detected_at from bursts order by detected_at desc limit 10`,
    ),
  ]);
  const c = counts[0] ?? {};
  const at = (v: unknown) => (v ? ms(v) : null);
  // The key snapshot holds plan and quota figures from CoinGecko's /key, never the key itself.
  const snap = (credit[0]?.key_snapshot ?? null) as Record<string, unknown> | null;
  return {
    now,
    settings,
    log,
    env: {
      fixture: env.fixture,
      receiptsCluster: env.receiptsCluster,
      attestorSet: Boolean(env.attestorAddress),
      jupiterKeySet: Boolean(env.jupiterKey),
      coingeckoKeySet: Boolean(env.coingeckoKey),
      publicUrl: env.publicUrl,
    },
    workers: beats.map((b) => ({
      name: String(b.worker),
      beatAt: ms(b.beat_at),
      status: (b.status ?? {}) as WorkerStatus,
    })),
    seismo: {
      launches1h: num(c.launches_1h),
      launches24h: num(c.launches_24h),
      lastBin: at(c.last_bin),
      bursts24h: num(c.bursts_24h),
      bursts7d: num(c.bursts_7d),
      burstsActive: num(c.bursts_active),
      lastBurst: at(c.last_burst),
    },
    street: { riftsOpen: num(c.rifts_open), lastSnapshot: at(c.last_snapshot) },
    receipts: {
      total: num(c.receipts_total),
      pending: num(c.receipts_pending),
      failed: num(c.receipts_failed),
      recent: recentReceipts.map((r) => ({
        id: String(r.id),
        kind: String(r.kind),
        refId: String(r.ref_id),
        cluster: String(r.cluster),
        status: String(r.status),
        error: r.error ? String(r.error) : null,
        attempts: num(r.attempts),
        at: ms(r.created_at),
      })),
    },
    bursts: recentBursts.map((b) => ({
      id: String(b.id),
      label: String(b.label),
      magnitude: num(b.magnitude),
      tokens: num(b.token_count),
      creators: num(b.distinct_creators),
      status: String(b.status),
      at: ms(b.detected_at),
    })),
    credits: {
      days: credit.map((d) => ({
        day: String(d.day),
        rest: num(d.rest_calls),
        ws: num(d.ws_messages),
        credits: num(d.estimated_credits),
      })),
      plan: typeof snap?.plan === 'string' ? snap.plan : null,
      monthlyRemaining:
        typeof snap?.current_remaining_monthly_calls === 'number'
          ? snap.current_remaining_monthly_calls
          : null,
      monthlyLimit: typeof snap?.monthly_call_credit === 'number' ? snap.monthly_call_credit : null,
    },
  };
}

export type AdminOverview = Awaited<ReturnType<typeof adminOverview>>;
