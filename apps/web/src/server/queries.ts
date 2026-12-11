import 'server-only';
import {
  burstChecks,
  type Confidence,
  type CostBreakdown,
  changeSince,
  computePremium,
  costsOn,
  exchangeFees,
  feesEstimated,
  formatDuration,
  formatInt,
  formatPct,
  formatUsd,
  mapState,
  medianIqr,
  proportionInterval,
  reactionSummary,
  riftCheck,
  riftConfidence,
  safetyChecks,
  type Ticker,
} from '@faultline/core';
import type { Db } from '@faultline/db';
import { sql } from 'drizzle-orm';
import { coinSymbol, currency } from '@/lib/currencies';
import { coingecko } from './clients';
import { env } from './env';
import { ms, num, rows } from './sql';

const MIN = 60_000;
const HOUR = 60 * MIN;
const BIN = 10_000;

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? null : String(v));
const fnum = (v: unknown) => (v == null ? null : Number(v));
const json = <T>(v: unknown): T | null =>
  v == null ? null : typeof v === 'string' ? (JSON.parse(v) as T) : (v as T);

export interface ReceiptInfo {
  id: string;
  status: string;
  cluster: string;
  signature: string | null;
  confirmedAt: number | null;
}

async function receiptsFor(db: Db, ids: string[]): Promise<Map<string, ReceiptInfo>> {
  if (!ids.length) return new Map();
  const r = await rows<Row>(
    db,
    sql`select id, status, cluster, signature, confirmed_at from receipts where id in ${sql.raw(`(${ids.map((i) => `'${i.replace(/[^0-9a-f-]/gi, '')}'`).join(',')})`)}`,
  );
  return new Map(
    r.map((x) => [
      String(x.id),
      {
        id: String(x.id),
        status: String(x.status),
        cluster: String(x.cluster),
        signature: str(x.signature),
        confirmedAt: x.confirmed_at ? ms(x.confirmed_at) : null,
      },
    ]),
  );
}

// ---------------------------------------------------------------- vitals and band

export interface Vitals {
  launchesToday: number;
  perMinute: number;
  burstsHour: number;
  riftsOpen: number;
  largestHour: number | null;
  updatedAt: number;
}

export async function vitals(db: Db, now = Date.now()): Promise<Vitals> {
  const day = new Date(now);
  day.setUTCHours(0, 0, 0, 0);
  const [a] = await rows<Row>(
    db,
    sql`select
      (select coalesce(sum(total),0) from launch_bins where bin_start >= ${day}) as today,
      (select coalesce(sum(total),0) from launch_bins where bin_start >= ${new Date(now - 10 * MIN)}) as last10,
      (select count(*) from bursts where detected_at >= ${new Date(now - HOUR)}) as bursts,
      (select max(magnitude) from bursts where detected_at >= ${new Date(now - HOUR)}) as largest,
      (select count(*) from rifts where closed_at is null and coin_id = 'tether') as rifts`,
  );
  return {
    launchesToday: num(a?.today),
    perMinute: Math.round(num(a?.last10) / 10),
    burstsHour: num(a?.bursts),
    riftsOpen: num(a?.rifts),
    largestHour: fnum(a?.largest),
    updatedAt: now,
  };
}

export interface BandBurst {
  id: string;
  label: string;
  magnitude: number;
  detectedAt: number;
  startedAt: number;
  endedAt: number | null;
}
export interface Band {
  start: number;
  end: number;
  counts: number[];
  bursts: BandBurst[];
}

/** 10-second launch counts plus the bursts to flag (B12 "The seismograph trace"). */
export async function band(
  db: Db,
  now = Date.now(),
  minutes = 60,
  themeId?: string,
  from?: number,
): Promise<Band> {
  const end = Math.floor(now / BIN) * BIN;
  const start = from != null ? Math.floor(from / BIN) * BIN : end - minutes * MIN;
  const n = Math.max(1, Math.round((end - start) / BIN) + 1);
  const counts = new Array<number>(n).fill(0);
  if (themeId) {
    const r = await rows<Row>(
      db,
      sql`select floor(extract(epoch from created_at) / 10) * 10 as b, count(*) as c from launches
          where theme_id = ${themeId} and created_at >= ${new Date(start)} group by 1`,
    );
    for (const x of r) {
      const i = Math.round((num(x.b) * 1000 - start) / BIN);
      if (i >= 0 && i < n) counts[i]! += num(x.c);
    }
  } else {
    const r = await rows<Row>(
      db,
      sql`select bin_start, total from launch_bins where bin_start >= ${new Date(start)} and bin_start <= ${new Date(end)}`,
    );
    for (const x of r) {
      const i = Math.round((ms(x.bin_start) - start) / BIN);
      if (i >= 0 && i < n) counts[i] = num(x.total);
    }
  }
  const b = await rows<Row>(
    db,
    themeId
      ? sql`select id, label, magnitude, detected_at, started_at, ended_at from bursts where theme_id = ${themeId} order by detected_at`
      : sql`select id, label, magnitude, detected_at, started_at, ended_at from bursts where detected_at >= ${new Date(start)} or ended_at is null or ended_at >= ${new Date(start)} order by detected_at`,
  );
  return {
    start,
    end,
    counts,
    bursts: b.map((x) => ({
      id: String(x.id),
      label: String(x.label),
      magnitude: num(x.magnitude),
      detectedAt: ms(x.detected_at),
      startedAt: ms(x.started_at),
      endedAt: x.ended_at ? ms(x.ended_at) : null,
    })),
  };
}

// ---------------------------------------------------------------- bursts

export interface BurstSummary {
  id: string;
  label: string;
  themeId: string;
  magnitude: number;
  tokenCount: number;
  distinctCreators: number;
  creatorsKnown: number;
  detectedAt: number;
  startedAt: number;
  endedAt: number | null;
  status: string;
  originalAddress: string;
  originalSymbol: string | null;
  originalPool: string | null;
  gtTrendingAt: number | null;
  cgTrendingAt: number | null;
  windowMs: number;
  receipt: ReceiptInfo | null;
}

function toBurst(x: Row, receipt: ReceiptInfo | null): BurstSummary {
  return {
    id: String(x.id),
    label: String(x.label),
    themeId: String(x.theme_id),
    magnitude: num(x.magnitude),
    tokenCount: num(x.token_count),
    distinctCreators: num(x.distinct_creators),
    creatorsKnown: num(x.creators_known),
    detectedAt: ms(x.detected_at),
    startedAt: ms(x.started_at),
    endedAt: x.ended_at ? ms(x.ended_at) : null,
    status: String(x.status),
    originalAddress: String(x.original_address),
    originalSymbol: str(x.orig_symbol),
    originalPool: str(x.orig_pool),
    gtTrendingAt: x.gt_trending_at ? ms(x.gt_trending_at) : null,
    cgTrendingAt: x.cg_trending_at ? ms(x.cg_trending_at) : null,
    windowMs: x.last_launch ? ms(x.last_launch) - ms(x.started_at) : 0,
    receipt,
  };
}

const burstSelect = sql`select b.*,
  (select symbol from launches l where l.token_address = b.original_address) as orig_symbol,
  (select pool_address from burst_markets m where m.burst_id = b.id and m.role = 'original' order by m.is_bonding_curve asc, m.added_at desc limit 1) as orig_pool,
  (select max(created_at) from launches l where l.theme_id = b.theme_id and l.created_at >= b.started_at and l.created_at <= b.detected_at + interval '30 minutes') as last_launch
  from bursts b`;

export async function recentBursts(
  db: Db,
  opts: { sinceMs?: number; minMagnitude?: number; limit?: number } = {},
): Promise<BurstSummary[]> {
  const r = await rows<Row>(
    db,
    sql`${burstSelect} where b.detected_at >= ${new Date(opts.sinceMs ?? 0)} and b.magnitude >= ${opts.minMagnitude ?? 0}
        order by b.detected_at desc limit ${opts.limit ?? 50}`,
  );
  const rc = await receiptsFor(
    db,
    r.map((x) => String(x.id)),
  );
  return r.map((x) => toBurst(x, rc.get(String(x.id)) ?? null));
}

export async function burstById(db: Db, id: string): Promise<BurstSummary | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const [x] = await rows<Row>(db, sql`${burstSelect} where b.id = ${id}`);
  if (!x) return null;
  const rc = await receiptsFor(db, [id]);
  return toBurst(x, rc.get(id) ?? null);
}

export interface LaunchInfo {
  tokenAddress: string;
  symbol: string | null;
  name: string | null;
  createdAt: number;
  developer: string | null;
  dex: string | null;
  devHoldingPct: number | null;
  isHoneypot: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  gtScore: number | null;
  holders: number | null;
  top10Pct: number | null;
  infoFetchedAt: number | null;
  graduatedAt: number | null;
}

export async function launch(db: Db, address: string): Promise<LaunchInfo | null> {
  const [x] = await rows<Row>(db, sql`select * from launches where token_address = ${address}`);
  if (!x) return null;
  return {
    tokenAddress: String(x.token_address),
    symbol: str(x.symbol),
    name: str(x.name),
    createdAt: ms(x.created_at),
    developer: str(x.developer_address),
    dex: str(x.dex),
    devHoldingPct: fnum(x.dev_holding_pct),
    isHoneypot: str(x.is_honeypot),
    mintAuthority: str(x.mint_authority),
    freezeAuthority: str(x.freeze_authority),
    gtScore: fnum(x.gt_score),
    holders: fnum(x.holders_count),
    top10Pct: fnum(x.top10_pct),
    infoFetchedAt: x.info_fetched_at ? ms(x.info_fetched_at) : null,
    graduatedAt: x.graduated_at ? ms(x.graduated_at) : null,
  };
}

export interface MarketRow {
  tokenAddress: string;
  poolAddress: string;
  symbol: string | null;
  name: string | null;
  role: 'original' | 'copycat';
  dex: string | null;
  isBondingCurve: boolean;
  change: number | null;
  priceUsd: number | null;
  reserveUsd: number | null;
  buyersH1: number | null;
  sellersH1: number | null;
  volumeH24: number | null;
  graduationPct: number | null;
  takenAt: number | null;
}

interface TxWindow {
  buyers?: number | null;
  sellers?: number | null;
}

export async function burstMarkets(
  db: Db,
  burstId: string,
): Promise<{ rows: MarketRow[]; summary: string; takenAt: number | null }> {
  const r = await rows<Row>(
    db,
    sql`select m.*, s.price_usd, s.reserve_usd, s.transactions, s.volume_usd, s.launchpad, s.taken_at
        from burst_markets m left join lateral (
          select * from pool_snapshots p where p.pool_address = m.pool_address order by taken_at desc limit 1
        ) s on true where m.burst_id = ${burstId}`,
  );
  const list: MarketRow[] = r.map((x) => {
    const tx = json<Record<string, TxWindow>>(x.transactions);
    const vol = json<Record<string, number | null>>(x.volume_usd);
    const lp = json<{ graduationPct?: number | null }>(x.launchpad);
    return {
      tokenAddress: String(x.token_address),
      poolAddress: String(x.pool_address),
      symbol: str(x.symbol),
      name: str(x.name),
      role: x.role === 'original' ? 'original' : 'copycat',
      dex: str(x.dex),
      isBondingCurve: Boolean(x.is_bonding_curve),
      change: changeSince(fnum(x.price_at_detection), fnum(x.price_usd)),
      priceUsd: fnum(x.price_usd),
      reserveUsd: fnum(x.reserve_usd),
      buyersH1: tx?.h1?.buyers ?? null,
      sellersH1: tx?.h1?.sellers ?? null,
      volumeH24: vol?.h24 ?? null,
      graduationPct: lp?.graduationPct ?? null,
      takenAt: x.taken_at ? ms(x.taken_at) : null,
    };
  });
  list.sort((a, b) =>
    a.role === b.role ? (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0) : a.role === 'original' ? -1 : 1,
  );
  const [b] = await rows<Row>(db, sql`select detected_at from bursts where id = ${burstId}`);
  const summary = b
    ? reactionSummary(
        ms(b.detected_at),
        list.map((m) => ({ role: m.role, change: m.change, buyersH1: m.buyersH1 })),
      )
    : '';
  const takenAt = list.reduce<number | null>(
    (m, x) => (x.takenAt != null && (m == null || x.takenAt > m) ? x.takenAt : m),
    null,
  );
  return { rows: list, summary, takenAt };
}

/** Price of the original and the copycats' average change, over time since detection (home panel). */
export async function reactionSeries(
  db: Db,
  burstId: string,
): Promise<{ t: number; original: number | null; copycats: number | null }[]> {
  const r = await rows<Row>(
    db,
    sql`select s.taken_at, m.role, s.price_usd, m.price_at_detection from burst_markets m
        join pool_snapshots s on s.pool_address = m.pool_address
        where m.burst_id = ${burstId} and s.taken_at >= m.added_at order by s.taken_at`,
  );
  const by = new Map<number, { o: number | null; c: number[] }>();
  for (const x of r) {
    const tms = ms(x.taken_at);
    const e = by.get(tms) ?? { o: null, c: [] };
    const ch = changeSince(fnum(x.price_at_detection), fnum(x.price_usd));
    if (ch != null) {
      if (x.role === 'original') e.o = ch;
      else e.c.push(ch);
    }
    by.set(tms, e);
  }
  return [...by.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([tms, e]) => ({
      t: tms,
      original: e.o,
      copycats: e.c.length ? e.c.reduce((s, v) => s + v, 0) / e.c.length : null,
    }));
}

export interface Candle {
  t: number;
  c: number;
  v: number;
}

/** OHLCV since launch for the token market page: 15-second steps, from the CoinGecko on-chain API. */
export async function candles(db: Db, pool: string, since: number): Promise<Candle[]> {
  if (env.fixture) {
    const [x] = await rows<Row>(db, sql`select value from kv where key = ${`ohlcv:${pool}`}`);
    const v = json<number[][]>(x?.value);
    if (v) return v.map((c) => ({ t: c[0]!, c: c[4]!, v: c[5]! }));
  }
  const cg = coingecko();
  if (!cg) return [];
  const g = globalThis as unknown as { __ohlcv?: Map<string, { at: number; data: Candle[] }> };
  g.__ohlcv ??= new Map();
  const hit = g.__ohlcv.get(pool);
  if (hit && Date.now() - hit.at < 60_000) return hit.data;
  try {
    const age = Date.now() - since;
    const list =
      age < 75 * MIN
        ? await cg.ohlcv(pool, 'second', 15, 300)
        : await cg.ohlcv(pool, 'minute', age < 5 * HOUR ? 1 : 5, 300);
    const data = list.filter((c) => c.t >= since - MIN).map((c) => ({ t: c.t, c: c.c, v: c.v }));
    g.__ohlcv.set(pool, { at: Date.now(), data });
    return data;
  } catch {
    return hit?.data ?? [];
  }
}

export interface PoolMarket {
  burst: BurstSummary;
  market: MarketRow;
  token: LaunchInfo | null;
  safety: ReturnType<typeof safetyChecks>;
  candles: Candle[];
  checks: ReturnType<typeof burstChecks>;
  baseRate: number | null;
  baseRateN: number | null;
  volumeSinceLaunch: number | null;
}

/** The safety rules for a token, used by the market page and enforced again by /api/swap/order. */
export function tokenSafety(token: LaunchInfo | null) {
  return safetyChecks({
    isHoneypot:
      token?.isHoneypot === 'yes' || token?.isHoneypot === 'true'
        ? true
        : token?.isHoneypot === 'no' || token?.isHoneypot === 'false'
          ? false
          : null,
    mintAuthority: token?.mintAuthority ?? null,
    freezeAuthority: token?.freezeAuthority ?? null,
    devHoldingPct: token?.devHoldingPct ?? null,
    top10Pct: token?.top10Pct ?? null,
    gtScore: token?.gtScore ?? null,
  });
}

export async function poolMarket(
  db: Db,
  burstId: string,
  pool: string,
  now = Date.now(),
): Promise<PoolMarket | null> {
  const burst = await burstById(db, burstId);
  if (!burst) return null;
  const m = await burstMarkets(db, burstId);
  const market = m.rows.find((r) => r.poolAddress === pool);
  if (!market) return null;
  const token = await launch(db, market.tokenAddress);
  const safety = tokenSafety(token);
  const series = await candles(db, pool, token?.createdAt ?? burst.startedAt);
  const checks = burstChecks({
    detectedAt: burst.detectedAt,
    now,
    graduatedAt: token?.graduatedAt ?? null,
    bondingProgressPct: market.graduationPct,
    gtTrendingAt: burst.gtTrendingAt,
  });
  const [br] = await rows<Row>(
    db,
    sql`select sum(base_rate * base_rate_n) / nullif(sum(base_rate_n), 0) as r, sum(base_rate_n) as n from burst_outcomes where horizon = '24h' and base_rate is not null`,
  );
  const volumeSinceLaunch = series.length ? series.reduce((s, c) => s + c.v, 0) : market.volumeH24;
  return {
    burst,
    market,
    token,
    safety,
    candles: series,
    checks,
    baseRate: fnum(br?.r),
    baseRateN: fnum(br?.n),
    volumeSinceLaunch,
  };
}

export interface BurstOutcome {
  horizon: string;
  checkedAt: number;
  originalGraduated: boolean | null;
  originalPriceUsd: number | null;
  themeTrended: boolean | null;
  baseRate: number | null;
  baseRateN: number | null;
}

export async function burstOutcomes(db: Db, burstId: string): Promise<BurstOutcome[]> {
  const r = await rows<Row>(
    db,
    sql`select * from burst_outcomes where burst_id = ${burstId} order by checked_at`,
  );
  return r.map((x) => ({
    horizon: String(x.horizon),
    checkedAt: ms(x.checked_at),
    originalGraduated: x.original_graduated == null ? null : Boolean(x.original_graduated),
    originalPriceUsd: fnum(x.original_price_usd),
    themeTrended: x.theme_trended == null ? null : Boolean(x.theme_trended),
    baseRate: fnum(x.base_rate),
    baseRateN: fnum(x.base_rate_n),
  }));
}

// ---------------------------------------------------------------- Street Rate

/**
 * Every Street Rate figure uses one basis (UX rebuild, section 2): premium and net both at the best
 * exchange that passes the quote filters. The median across exchanges is kept as secondary context.
 */
export interface CurrencyRow {
  fiat: string;
  country: string;
  /** Premium at the best eligible exchange: the headline figure. */
  rawPremium: number;
  /** Volume-weighted median across eligible exchanges, for context. */
  medianPremium: number;
  netOn1000: number | null;
  /** The cost breakdown on $1,000 at the best exchange, rescaled in the browser to "Your amount". */
  costs: CostBreakdown | null;
  depthUsd: number | null;
  bestExchangeId: string | null;
  bestExchangeName: string | null;
  /** True when the trading fee is the default, not the exchange's own listed fee. */
  estimated: boolean;
  venues: number;
  volumeUsd: number;
  takenAt: number;
  state: ReturnType<typeof mapState>;
  rift: { id: string; openedAt: number; persistent: boolean } | null;
  /** The most recent closed rift, for "Closed 2 h ago". */
  closedAt: number | null;
  confidence: Confidence;
  /** Premium at the best exchange over the last 24 hours, oldest first, about 48 points. */
  spark: number[];
}

export async function streetRate(
  db: Db,
  coin = 'tether',
): Promise<{ rows: CurrencyRow[]; takenAt: number | null }> {
  const r = await rows<Row>(
    db,
    sql`select distinct on (p.fiat) p.*, s.last_traded_at as best_last_traded_at, u.exchange_name as best_exchange_name
        from premium_snapshots p
        left join ticker_snapshots s on s.coin_id = p.coin_id and s.fiat = p.fiat and s.exchange_id = p.best_exchange_id and s.taken_at = p.taken_at
        left join market_universe u on u.coin_id = p.coin_id and u.fiat = p.fiat and u.exchange_id = p.best_exchange_id
        where p.coin_id = ${coin} and p.fiat <> 'USD'
          and p.taken_at >= (select max(taken_at) from premium_snapshots where coin_id = ${coin} and fiat <> 'USD') - interval '30 minutes'
        order by p.fiat, p.taken_at desc`,
  );
  const latest = r.reduce((m, x) => Math.max(m, ms(x.taken_at)), 0);
  const [open, closed, spark] = await Promise.all([
    rows<Row>(
      db,
      sql`select id, fiat, opened_at, persistent from rifts where coin_id = ${coin} and closed_at is null`,
    ),
    rows<Row>(
      db,
      sql`select fiat, max(closed_at) as closed_at from rifts where coin_id = ${coin} and closed_at is not null group by fiat`,
    ),
    rows<Row>(
      db,
      sql`select fiat, floor(extract(epoch from taken_at) / 1800) as b, avg(coalesce(best_raw_premium, raw_premium)) as v
          from premium_snapshots where coin_id = ${coin} and fiat <> 'USD' and taken_at >= ${new Date(latest - 24 * HOUR)}
          group by fiat, b order by fiat, b`,
    ),
  ]);
  const byFiat = new Map(
    open.map((x) => [
      String(x.fiat),
      { id: String(x.id), openedAt: ms(x.opened_at), persistent: Boolean(x.persistent) },
    ]),
  );
  const closedBy = new Map(closed.map((x) => [String(x.fiat), ms(x.closed_at)]));
  const sparkBy = new Map<string, number[]>();
  for (const x of spark) {
    const k = String(x.fiat);
    const l = sparkBy.get(k) ?? [];
    l.push(num(x.v));
    sparkBy.set(k, l);
  }
  const list = r.map((x) => {
    const fiat = String(x.fiat);
    const median = num(x.raw_premium);
    const p = fnum(x.best_raw_premium) ?? median;
    const takenAt = ms(x.taken_at);
    const best = str(x.best_exchange_id);
    const depthUsd = fnum(x.depth_usd);
    const lastTraded = x.best_last_traded_at ? ms(x.best_last_traded_at) : null;
    return {
      fiat,
      country: currency(fiat).country,
      rawPremium: p,
      medianPremium: median,
      netOn1000: fnum(x.net_on_1000),
      costs: json<CostBreakdown>(x.costs),
      depthUsd,
      bestExchangeId: best,
      bestExchangeName: str(x.best_exchange_name) ?? best,
      estimated: feesEstimated(best),
      venues: num(x.venues),
      volumeUsd: num(x.volume_usd),
      takenAt,
      state: mapState(p),
      rift: byFiat.get(fiat) ?? null,
      closedAt: closedBy.get(fiat) ?? null,
      confidence: riftConfidence({
        fiat,
        venues: num(x.venues),
        depthUsd,
        quoteAgeMs: lastTraded != null ? Math.max(0, takenAt - lastTraded) : null,
      }),
      spark: sparkBy.get(fiat) ?? [],
    } satisfies CurrencyRow;
  });
  list.sort((a, b) => b.rawPremium - a.rawPremium);
  const takenAt = list.reduce<number | null>((m, x) => (m == null || x.takenAt > m ? x.takenAt : m), null);
  return { rows: list, takenAt };
}

export interface VenueRow {
  exchangeId: string;
  name: string;
  last: number;
  lastUsd: number;
  rawPremium: number;
  spreadPct: number | null;
  depthDownUsd: number | null;
  volumeUsd: number;
  costs: CostBreakdown;
  tradeUrl: string | null;
  /** Why the quote fails the sanity filters, or null when it is usable. */
  excluded: string | null;
  /** True when the trading fee is the default, not the exchange's own. */
  estimated: boolean;
}

async function latestVenues(
  db: Db,
  coin: string,
  fiat: string,
): Promise<{
  /** Usable exchanges, best first. */
  venues: VenueRow[];
  /** Exchanges left out by the sanity filters, each with its reason. */
  excluded: VenueRow[];
  takenAt: number;
  globalUsd: number;
  fxRef: number | null;
  rawPremium: number;
  medianPremium: number;
  solPriceUsd: number;
  confidence: Confidence;
} | null> {
  const [snap] = await rows<Row>(
    db,
    sql`select * from premium_snapshots where coin_id = ${coin} and fiat = ${fiat} order by taken_at desc limit 1`,
  );
  if (!snap) return null;
  const takenAt = ms(snap.taken_at);
  const globalUsd = num(snap.global_usd);
  const t = await rows<Row>(
    db,
    sql`select s.*, u.exchange_name, u.trade_url from ticker_snapshots s
        left join market_universe u on u.coin_id = s.coin_id and u.exchange_id = s.exchange_id and u.fiat = s.fiat
        where s.coin_id = ${coin} and s.fiat = ${fiat} and s.taken_at = ${new Date(takenAt)}`,
  );
  const [sol] = await rows<Row>(
    db,
    sql`select global_usd from premium_snapshots where coin_id = 'solana' order by taken_at desc limit 1`,
  );
  const names = new Map(
    t.map((x) => [
      String(x.exchange_id),
      { name: str(x.exchange_name) ?? String(x.exchange_id), url: str(x.trade_url) },
    ]),
  );
  const tickers: Ticker[] = t.map((x) => ({
    exchangeId: String(x.exchange_id),
    fiat,
    last: num(x.last),
    lastUsd: num(x.last_usd),
    volumeUsd: num(x.volume_usd),
    spreadPct: fnum(x.spread_pct),
    depthUpUsd: fnum(x.depth_up_usd),
    depthDownUsd: fnum(x.depth_down_usd),
    isStale: Boolean(x.is_stale),
    isAnomaly: Boolean(x.is_anomaly),
    lastTradedAt: x.last_traded_at ? ms(x.last_traded_at) : null,
  }));
  // Same inputs as the worker (streetrate.ts), so every page shows the same net as the stored snapshot.
  const [fee] = await rows<Row>(db, sql`select value from kv where key = 'jupiter_fee_bps'`);
  const solPriceUsd = fnum(sol?.global_usd) ?? 150;
  const opts = { solPriceUsd, jupiterFeeBps: fnum(fee?.value), tradingFees: exchangeFees };
  const p = computePremium(tickers, globalUsd, takenAt, opts);
  const row = (tk: Ticker, rawPremium: number, costs: CostBreakdown, excluded: string | null): VenueRow => ({
    exchangeId: tk.exchangeId,
    name: names.get(tk.exchangeId)?.name ?? tk.exchangeId,
    last: tk.last,
    lastUsd: tk.lastUsd,
    rawPremium,
    spreadPct: tk.spreadPct,
    depthDownUsd: tk.depthDownUsd,
    volumeUsd: tk.volumeUsd,
    costs,
    tradeUrl: names.get(tk.exchangeId)?.url ?? null,
    excluded,
    estimated: feesEstimated(tk.exchangeId),
  });
  const venues = (p?.perVenue ?? []).map((v) => row(v.ticker, v.rawPremium, v.costs, null));
  const excludedList = p
    ? p.excluded
    : tickers.map((tk) => ({ ticker: tk, rawPremium: tk.lastUsd / globalUsd - 1, reason: 'Not usable' }));
  const excluded = excludedList.map((v) =>
    row(
      v.ticker,
      v.rawPremium,
      costsOn({
        premium: v.rawPremium,
        spreadPct: v.ticker.spreadPct,
        depthDownUsd: v.ticker.depthDownUsd,
        solPriceUsd,
      }),
      v.reason,
    ),
  );
  const best = venues[0];
  const bestTicker = best ? tickers.find((x) => x.exchangeId === best.exchangeId) : undefined;
  return {
    venues,
    excluded,
    takenAt,
    globalUsd,
    fxRef: fnum(snap.fx_ref),
    rawPremium: best?.rawPremium ?? fnum(snap.best_raw_premium) ?? num(snap.raw_premium),
    medianPremium: p?.rawPremium ?? num(snap.raw_premium),
    solPriceUsd,
    confidence: riftConfidence({
      fiat,
      venues: venues.length,
      depthUsd: best?.depthDownUsd ?? null,
      quoteAgeMs: bestTicker?.lastTradedAt != null ? Math.max(0, takenAt - bestTicker.lastTradedAt) : null,
    }),
  };
}

export interface RiftInfo {
  id: string;
  openedAt: number;
  closedAt: number | null;
  openRawPremium: number | null;
  openNet: number | null;
  peakNet: number;
  persistent: boolean;
  receipt: ReceiptInfo | null;
  peakAt: number | null;
}

async function riftFor(db: Db, coin: string, fiat: string): Promise<RiftInfo | null> {
  const [x] = await rows<Row>(
    db,
    sql`select * from rifts where coin_id = ${coin} and fiat = ${fiat} order by (closed_at is null) desc, opened_at desc limit 1`,
  );
  if (!x) return null;
  const id = String(x.id);
  const rc = await receiptsFor(db, [id]);
  const [pk] = await rows<Row>(
    db,
    sql`select taken_at from premium_snapshots where coin_id = ${coin} and fiat = ${fiat} and taken_at >= ${x.opened_at as Date} order by net_on_1000 desc nulls last limit 1`,
  );
  return {
    id,
    openedAt: ms(x.opened_at),
    closedAt: x.closed_at ? ms(x.closed_at) : null,
    openRawPremium: fnum(x.open_raw_premium),
    openNet: fnum(x.open_net),
    peakNet: num(x.peak_net),
    persistent: Boolean(x.persistent),
    receipt: rc.get(id) ?? null,
    peakAt: pk ? ms(pk.taken_at) : null,
  };
}

export type Range = '24h' | '7d' | '30d';
export const RANGES: Record<Range, { ms: number; bucketSec: number; label: string }> = {
  '24h': { ms: 24 * HOUR, bucketSec: 300, label: '24 h' },
  '7d': { ms: 7 * 24 * HOUR, bucketSec: 1800, label: '7 d' },
  '30d': { ms: 30 * 24 * HOUR, bucketSec: 7200, label: '30 d' },
};

export interface RiftPage {
  coin: string;
  fiat: string;
  /** Premium at the best eligible exchange. */
  rawPremium: number;
  medianPremium: number;
  globalUsd: number;
  localUsd: number;
  fxRef: number | null;
  takenAt: number;
  venues: VenueRow[];
  excluded: VenueRow[];
  range: Range;
  /** Premium at the best exchange and the cost share, bucketed for the range. */
  series: { t: number; premium: number; costPct: number | null }[];
  /** When the data starts, if later than the range's start ("Since 07:23"). */
  collectingSince: number | null;
  /** Median ± one standard deviation over 30 days, once there is a day of data. */
  normal: { mid: number; low: number; high: number } | null;
  rift: RiftInfo | null;
  openPremium: number | null;
  confidence: Confidence;
  solPriceUsd: number;
}

async function premiumSeries(db: Db, coin: string, fiat: string, end: number, range: Range) {
  const R = RANGES[range];
  const s = await rows<Row>(
    db,
    sql`select floor(extract(epoch from taken_at) / ${R.bucketSec}) * ${R.bucketSec} as b,
          avg(coalesce(best_raw_premium, raw_premium)) as premium,
          avg((costs->>'total')::float / nullif((costs->>'size')::float, 0)) as cost_pct
        from premium_snapshots where coin_id = ${coin} and fiat = ${fiat} and taken_at >= ${new Date(end - R.ms)}
        group by b order by b`,
  );
  const [first] = await rows<Row>(
    db,
    sql`select min(taken_at) as t from premium_snapshots where coin_id = ${coin} and fiat = ${fiat}`,
  );
  const since = first?.t ? ms(first.t) : null;
  return {
    series: s.map((x) => ({ t: num(x.b) * 1000, premium: num(x.premium), costPct: fnum(x.cost_pct) })),
    collectingSince: since != null && since > end - R.ms + R.bucketSec * 1000 ? since : null,
  };
}

async function normalRange(db: Db, coin: string, fiat: string, end: number) {
  const [x] = await rows<Row>(
    db,
    sql`select percentile_cont(0.5) within group (order by coalesce(best_raw_premium, raw_premium)) as mid,
          stddev_samp(coalesce(best_raw_premium, raw_premium)) as sd, min(taken_at) as first, count(*) as n
        from premium_snapshots where coin_id = ${coin} and fiat = ${fiat} and taken_at >= ${new Date(end - 30 * 24 * HOUR)}`,
  );
  if (!x || x.mid == null || x.sd == null || end - ms(x.first) < 24 * HOUR) return null;
  const mid = num(x.mid);
  const sd = num(x.sd);
  return { mid, low: mid - sd, high: mid + sd };
}

export async function riftPage(
  db: Db,
  fiat: string,
  coin = 'tether',
  range: Range = '24h',
): Promise<RiftPage | null> {
  fiat = fiat.toUpperCase();
  if (!/^[A-Z]{3}$/.test(fiat)) return null;
  const lv = await latestVenues(db, coin, fiat);
  if (!lv) return null;
  const [ps, normal, rift] = await Promise.all([
    premiumSeries(db, coin, fiat, lv.takenAt, range),
    normalRange(db, coin, fiat, lv.takenAt),
    riftFor(db, coin, fiat),
  ]);
  const openPoint = rift ? ps.series.find((p) => p.t >= rift.openedAt) : undefined;
  return {
    coin,
    fiat,
    rawPremium: lv.rawPremium,
    medianPremium: lv.medianPremium,
    globalUsd: lv.globalUsd,
    localUsd: lv.globalUsd * (1 + lv.rawPremium),
    fxRef: lv.fxRef,
    takenAt: lv.takenAt,
    venues: lv.venues,
    excluded: lv.excluded,
    range,
    series: ps.series,
    collectingSince: ps.collectingSince,
    normal,
    rift,
    openPremium: rift?.openRawPremium ?? openPoint?.premium ?? null,
    confidence: lv.confidence,
    solPriceUsd: lv.solPriceUsd,
  };
}

export interface ExchangePage {
  coin: string;
  fiat: string;
  venue: VenueRow;
  rank: number;
  venueCount: number;
  takenAt: number;
  fxRef: number | null;
  series: { t: number; gap: number }[];
  collectingSince: number | null;
  rift: RiftInfo | null;
  check: ReturnType<typeof riftCheck> | null;
  confidence: Confidence;
  solPriceUsd: number;
}

export async function exchangePage(
  db: Db,
  fiat: string,
  exchangeId: string,
  coin = 'tether',
  now = Date.now(),
): Promise<ExchangePage | null> {
  fiat = fiat.toUpperCase();
  if (!/^[A-Z]{3}$/.test(fiat)) return null;
  const lv = await latestVenues(db, coin, fiat);
  if (!lv) return null;
  let idx = lv.venues.findIndex((v) => v.exchangeId === exchangeId);
  const venue = idx >= 0 ? lv.venues[idx]! : lv.excluded.find((v) => v.exchangeId === exchangeId);
  if (!venue) return null;
  if (idx < 0) idx = lv.venues.length;
  const s = await rows<Row>(
    db,
    sql`select t.taken_at, t.last_usd, p.global_usd from ticker_snapshots t
        join premium_snapshots p on p.taken_at = t.taken_at and p.coin_id = t.coin_id and p.fiat = t.fiat
        where t.coin_id = ${coin} and t.fiat = ${fiat} and t.exchange_id = ${exchangeId}
        and t.taken_at >= ${new Date(lv.takenAt - 24 * HOUR)} order by t.taken_at`,
  );
  const series = s.map((x) => ({ t: ms(x.taken_at), gap: num(x.last_usd) / num(x.global_usd) - 1 }));
  const rift = await riftFor(db, coin, fiat);
  const first = series[0]?.t ?? null;
  return {
    coin,
    fiat,
    venue,
    rank: idx + 1,
    venueCount: lv.venues.length,
    takenAt: lv.takenAt,
    fxRef: lv.fxRef,
    series,
    collectingSince: first != null && first > lv.takenAt - 23 * HOUR ? first : null,
    rift,
    check: rift
      ? riftCheck({
          openedAt: rift.openedAt,
          closedAt: rift.closedAt,
          now,
          netNow: lv.venues[0]?.costs.net ?? null,
        })
      : null,
    confidence: lv.confidence,
    solPriceUsd: lv.solPriceUsd,
  };
}

// ---------------------------------------------------------------- feed ("Worth a look")

export interface FeedItem {
  kind: 'burst' | 'rift' | 'lasting';
  id: string;
  key: string;
  at: number;
  title: string;
  value: string;
  unit: string | null;
  why: string;
  /** The one action the item invites, and what the user should expect from it. */
  next: { action: string; expect: string };
  href: string;
  receipt: ReceiptInfo | null;
}

export async function worthALook(db: Db, now = Date.now(), coin = 'tether'): Promise<FeedItem[]> {
  const items: FeedItem[] = [];
  const bursts = await recentBursts(db, { sinceMs: now - 6 * HOUR, limit: 6 });
  for (const b of bursts) {
    const lead =
      b.gtTrendingAt != null
        ? ` Spotted ${formatDuration(b.gtTrendingAt - b.detectedAt).replace(/ \d+ s$/, '')} before it trended on GeckoTerminal.`
        : ' Not on GeckoTerminal trending yet.';
    items.push({
      kind: 'burst',
      id: b.id,
      key: `burst:${b.id}`,
      at: b.detectedAt,
      title: b.label,
      value: `M${b.magnitude.toFixed(1)}`,
      unit: null,
      why: `${formatInt(b.tokenCount)} tokens in ${formatDuration(Math.max(b.windowMs, MIN)).replace(/ \d+ s$/, '')} from ${b.creatorsKnown < b.tokenCount ? 'at least ' : ''}${formatInt(b.distinctCreators)} creators. The first was ${b.originalSymbol ?? 'unnamed'}.${lead}`,
      next: {
        action: `Compare ${b.originalSymbol ?? 'the original'} with its copycats`,
        expect:
          'Every copy ranked by volume, then the market for any of them, where you can swap through Jupiter, watch it or set an alert. Your wallet shows the exact amounts before you sign.',
      },
      href: `/seismograph/${b.id}`,
      receipt: b.receipt,
    });
  }
  const sr = await streetRate(db, coin);
  const sym = coinSymbol(coin);
  const rifts = sr.rows.filter((r) => r.rift);
  const rc = await receiptsFor(
    db,
    rifts.map((r) => r.rift!.id),
  );
  for (const r of rifts) {
    const cur = currency(r.fiat);
    const x = formatPct(Math.abs(r.rawPremium), { sign: false, digits: 1 });
    const lasting = r.rift!.persistent;
    const days = Math.max(1, Math.floor((now - r.rift!.openedAt) / (24 * HOUR)));
    items.push({
      kind: lasting ? 'lasting' : 'rift',
      id: r.rift!.id,
      key: `rift:${coin}:${r.fiat}`,
      at: r.rift!.openedAt,
      title: cur.country,
      value: formatPct(r.rawPremium, { sign: true, digits: 1 }),
      unit: sym,
      why: lasting
        ? `${sym} has cost about ${x} more in ${cur.plural} for ${days} day${days === 1 ? '' : 's'}. A gap that lasts usually means money can't move freely, so read it as currency stress, not a trade.`
        : `${sym} costs ${x} ${r.rawPremium >= 0 ? 'more' : 'less'} in ${cur.plural} than the global price.${
            r.rawPremium > 0 && r.netOn1000 != null
              ? ` After costs, $1,000 nets about ${formatUsd(r.netOn1000, { digits: 2 })} at the best exchange.`
              : ''
          }`,
      next: lasting
        ? {
            action: `Watch ${cur.country} and get an alert when the gap closes`,
            expect:
              'Nothing to trade. Faultline tells you when the gap narrows, which usually signals easing controls.',
          }
        : r.rawPremium > 0
          ? {
              action: `Compare ${cur.country} exchanges and route ${sym} to the best one`,
              expect:
                r.netOn1000 != null
                  ? `About ${formatUsd(r.netOn1000, { digits: 2 })} on $1,000 after fees and spread. Prices move, so check the live quote first.`
                  : 'A ranked list of exchanges with the cost of each step. Prices move, so check the live quote first.',
            }
          : {
              action: `See where ${sym} is cheapest in ${cur.plural}`,
              expect:
                'A ranked list of exchanges with spreads and depth, so you can buy below the global price.',
            },
      href: `/street-rate/${r.fiat.toLowerCase()}${coin === 'tether' ? '' : `?coin=${coin}`}`,
      receipt: rc.get(r.rift!.id) ?? null,
    });
  }
  // One focus at a time: the three newest bursts, the two newest rifts, and the widest lasting rift.
  const byNew = (a: FeedItem, b: FeedItem) => b.at - a.at;
  const pick = [
    ...items
      .filter((i) => i.kind === 'burst')
      .sort(byNew)
      .slice(0, 3),
    ...items
      .filter((i) => i.kind === 'rift')
      .sort(byNew)
      .slice(0, 2),
    ...items.filter((i) => i.kind === 'lasting').slice(0, 1),
  ];
  return pick.sort(byNew);
}

export async function feedPage(db: Db, cursor: number | null, limit = 30) {
  const r = await rows<Row>(
    db,
    cursor
      ? sql`select * from feed_events where id < ${cursor} order by id desc limit ${limit}`
      : sql`select * from feed_events order by id desc limit ${limit}`,
  );
  const events = r.map((x) => ({
    id: num(x.id),
    kind: String(x.kind),
    refId: String(x.ref_id),
    createdAt: ms(x.created_at),
    payload: json<Record<string, unknown>>(x.payload),
  }));
  return { events, nextCursor: events.length === limit ? events[events.length - 1]!.id : null };
}

export async function feedAfter(db: Db, after: number) {
  const r = await rows<Row>(db, sql`select * from feed_events where id > ${after} order by id limit 50`);
  return r.map((x) => ({
    id: num(x.id),
    kind: String(x.kind),
    refId: String(x.ref_id),
    createdAt: ms(x.created_at),
    payload: json<Record<string, unknown>>(x.payload),
  }));
}

export async function lastFeedId(db: Db): Promise<number> {
  const [x] = await rows<Row>(db, sql`select coalesce(max(id), 0) as id from feed_events`);
  return num(x?.id);
}

// ---------------------------------------------------------------- track record

export interface Rate {
  k: number;
  n: number;
  p: number | null;
  lo: number | null;
  hi: number | null;
  method: 'normal' | 'wilson' | null;
}

function rate(k: number, n: number): Rate {
  if (!n) return { k, n, p: null, lo: null, hi: null, method: null };
  const i = proportionInterval(k, n);
  return { k, n, p: k / n, lo: i.low, hi: i.high, method: i.method };
}

export async function trackRecord(db: Db, now = Date.now()) {
  const [b] = await rows<Row>(
    db,
    sql`select count(*) as n,
      count(*) filter (where detected_at <= ${new Date(now - 6 * HOUR)}) as n6,
      count(*) filter (where detected_at <= ${new Date(now - 6 * HOUR)} and gt_trending_at is not null and gt_trending_at <= detected_at + interval '6 hours') as k6
      from bursts`,
  );
  const leads = await rows<Row>(
    db,
    sql`select extract(epoch from (gt_trending_at - detected_at)) / 60 as m from bursts
        where gt_trending_at is not null and gt_trending_at <= detected_at + interval '6 hours' and detected_at <= ${new Date(now - 6 * HOUR)}`,
  );
  const [g] = await rows<Row>(
    db,
    sql`select count(*) as n, count(*) filter (where original_graduated) as k,
        sum(base_rate * base_rate_n) as bk, sum(base_rate_n) as bn from burst_outcomes where horizon = '24h'`,
  );
  const mags = await rows<Row>(
    db,
    sql`select floor(magnitude) as m, count(*) as c from bursts group by 1 order by 1`,
  );
  const [sr] = await rows<Row>(
    db,
    sql`select (select count(*) from premium_snapshots where fiat <> 'USD') as snaps, (select count(*) from ticker_snapshots) as obs`,
  );
  const per = await rows<Row>(
    db,
    sql`select fiat, count(*) as n, count(*) filter (where net_on_1000 > 10) as k from premium_snapshots
        where coin_id = 'tether' and fiat <> 'USD' group by fiat order by fiat`,
  );
  const [rf] = await rows<Row>(
    db,
    sql`select count(*) as opened, count(*) filter (where closed_at is not null) as closed,
        count(*) filter (where closed_at is null) as open, count(*) filter (where persistent) as persistent from rifts`,
  );
  const durs = await rows<Row>(
    db,
    sql`select extract(epoch from (closed_at - opened_at)) / 60 as m from rifts where closed_at is not null`,
  );
  const [h1] = await rows<Row>(
    db,
    sql`select count(*) as n, count(*) filter (where s.net_on_1000 > 10) as k from rifts r
        join lateral (select net_on_1000 from premium_snapshots p where p.coin_id = r.coin_id and p.fiat = r.fiat
          and p.taken_at >= r.opened_at + interval '1 hour' order by taken_at limit 1) s on true
        where r.opened_at <= ${new Date(now - HOUR)}`,
  );
  const [rc] = await rows<Row>(
    db,
    sql`select count(*) filter (where status = 'confirmed') as n from receipts`,
  );
  const last = await rows<Row>(
    db,
    sql`select r.id, r.kind, r.ref_id, r.status, r.cluster, r.signature, r.confirmed_at, r.created_at,
          coalesce(rf.payload, b.payload) as payload, rf.fiat, rf.coin_id, rf.opened_at, rf.closed_at,
          b.label, b.detected_at, b.ended_at
        from receipts r
        left join rifts rf on r.kind = 'rift' and rf.id::text = r.ref_id
        left join bursts b on r.kind = 'burst' and b.id::text = r.ref_id
        order by r.created_at desc limit 20`,
  );
  const [all] = await rows<Row>(db, sql`select count(*) as n from receipts`);
  const [start] = await rows<Row>(db, sql`select min(bin_start) as s from launch_bins`);
  const opened = num(rf?.opened);
  return {
    loggingSince: start?.s ? ms(start.s) : null,
    seismo: {
      published: num(b?.n),
      trended: rate(num(b?.k6), num(b?.n6)),
      lead: medianIqr(leads.map((x) => num(x.m)).sort((a, c) => a - c)),
      graduated: rate(num(g?.k), num(g?.n)),
      baseRate: rate(Math.round(num(g?.bk)), num(g?.bn)),
      magnitudes: mags.map((x) => ({ m: num(x.m), count: num(x.c) })),
    },
    street: {
      snapshots: num(sr?.snaps),
      observations: num(sr?.obs),
      perCurrency: per.map((x) => ({ fiat: String(x.fiat), ...rate(num(x.k), num(x.n)) })),
      opened,
      closed: num(rf?.closed),
      stillOpen: rate(num(rf?.open), opened),
      persistent: num(rf?.persistent),
      medianDuration: medianIqr(durs.map((x) => num(x.m)).sort((a, c) => a - c)),
      aboveAfterHour: rate(num(h1?.k), num(h1?.n)),
    },
    receipts: {
      total: num(rc?.n),
      all: num(all?.n),
      last: last.map((x) => {
        const fiat = str(x.fiat);
        const coin = str(x.coin_id);
        return {
          id: String(x.id),
          kind: String(x.kind),
          refId: String(x.ref_id),
          status: String(x.status),
          cluster: String(x.cluster),
          signature: str(x.signature),
          payload: json<unknown>(x.payload),
          /** "Rift, Nigeria USDT" or "Burst, pepe cat". */
          name:
            x.kind === 'rift'
              ? `Rift, ${fiat ? currency(fiat).country : 'unknown'} ${coin ? coinSymbol(coin) : ''}`.trim()
              : `Burst, ${str(x.label) ?? 'unknown theme'}`,
          href:
            x.kind === 'rift'
              ? fiat
                ? `/street-rate/${fiat.toLowerCase()}${coin && coin !== 'tether' ? `?coin=${coin}` : ''}`
                : null
              : `/seismograph/${String(x.ref_id)}`,
          openedAt: x.opened_at ? ms(x.opened_at) : x.detected_at ? ms(x.detected_at) : null,
          closedAt: x.closed_at ? ms(x.closed_at) : x.ended_at ? ms(x.ended_at) : null,
          at: x.confirmed_at ? ms(x.confirmed_at) : ms(x.created_at),
        };
      }),
    },
  };
}
export type TrackRecord = Awaited<ReturnType<typeof trackRecord>>;

// ---------------------------------------------------------------- receipts and health

export async function receiptPage(db: Db, id: string) {
  const [r] = await rows<Row>(db, sql`select * from receipts where id = ${id}`);
  if (!r) return null;
  const table = r.kind === 'rift' ? sql`rifts` : sql`bursts`;
  const [src] = await rows<Row>(
    db,
    sql`select payload, payload_hash from ${table} where id = ${String(r.ref_id)}`,
  );
  return {
    id: String(r.id),
    kind: String(r.kind) as 'burst' | 'rift',
    refId: String(r.ref_id),
    memo: String(r.memo),
    hash: String(r.hash),
    cluster: String(r.cluster),
    signature: str(r.signature),
    slot: fnum(r.slot),
    status: String(r.status),
    createdAt: ms(r.created_at),
    confirmedAt: r.confirmed_at ? ms(r.confirmed_at) : null,
    payload: json<Record<string, unknown>>(src?.payload),
  };
}

export async function health(db: Db, now = Date.now()) {
  const [h] = await rows<Row>(db, sql`select * from heartbeats order by beat_at desc limit 1`);
  const status = json<Record<string, unknown>>(h?.status) ?? {};
  const lastMessageAt = typeof status.lastMessageAt === 'number' ? status.lastMessageAt : null;
  return {
    ok: h ? now - ms(h.beat_at) < 3 * MIN : false,
    heartbeatAgeSec: h ? Math.round((now - ms(h.beat_at)) / 1000) : null,
    socket: status.socket ?? null,
    lastG4MessageAgeSec: lastMessageAt ? Math.round((now - lastMessageAt) / 1000) : null,
    credits: status.credits ?? null,
    slowdown: status.slowdown ?? null,
    receipts: status.receipts
      ? {
          pending: (status.receipts as Record<string, unknown>).pending ?? null,
          cluster: (status.receipts as Record<string, unknown>).cluster ?? null,
          enabled: (status.receipts as Record<string, unknown>).enabled ?? null,
        }
      : null,
  };
}

/** Briefing numbers for the home h1. */
export async function briefing(db: Db, now = Date.now()) {
  const v = await vitals(db, now);
  const bursts = await recentBursts(db, { sinceMs: now - HOUR, limit: 50 });
  const sr = await streetRate(db, 'tether');
  const biggest = [...bursts].sort((a, b) => b.magnitude - a.magnitude)[0] ?? null;
  const widest = sr.rows.filter((r) => r.rift).sort((a, b) => b.rawPremium - a.rawPremium)[0] ?? null;
  return { v, burstsHour: bursts.length, biggest, widest, riftsOpen: sr.rows.filter((r) => r.rift).length };
}

/** When the newest data landed: a launch bin, a Street Rate snapshot or a worker heartbeat. */
export async function dataAge(db: Db) {
  const [x] = await rows<Row>(
    db,
    sql`select (select max(bin_start) from launch_bins where total > 0) as bin,
      (select max(taken_at) from premium_snapshots) as snap,
      (select max(beat_at) from heartbeats) as beat`,
  );
  const bin = x?.bin ? ms(x.bin) : null;
  const snap = x?.snap ? ms(x.snap) : null;
  const beat = x?.beat ? ms(x.beat) : null;
  const updatedAt = Math.max(bin ?? 0, snap ?? 0) || null;
  return { updatedAt, launchesAt: bin, streetRateAt: snap, workerAt: beat };
}

/** What the shared verifier needs for each receipt id. */
export async function receiptRefs(db: Db, ids: string[]) {
  const clean = ids.map((i) => i.replace(/[^0-9a-f-]/gi, '')).filter(Boolean);
  if (!clean.length) return [];
  const r = await rows<Row>(
    db,
    sql`select r.id, r.kind, r.ref_id, r.cluster, r.signature, r.status, coalesce(rf.payload, b.payload) as payload
        from receipts r
        left join rifts rf on r.kind = 'rift' and rf.id::text = r.ref_id
        left join bursts b on r.kind = 'burst' and b.id::text = r.ref_id
        where r.id in ${sql.raw(`(${clean.map((i) => `'${i}'`).join(',')})`)}`,
  );
  return r.map((x) => ({
    id: String(x.id),
    kind: String(x.kind),
    refId: String(x.ref_id),
    cluster: String(x.cluster),
    signature: str(x.signature),
    status: String(x.status),
    payload: json<unknown>(x.payload),
  }));
}

// ---------------------------------------------------------------- themes now (Today)

export type ThemeStage = 'Forming' | 'Burst' | 'Cooling';
export interface ThemeNow {
  themeId: string;
  label: string;
  last10: number;
  stage: ThemeStage;
  burstId: string | null;
  magnitude: number | null;
}

/**
 * The three busiest themes over the last 10 minutes. Burst while a burst is open, Cooling within an
 * hour of one ending, Forming otherwise.
 */
export async function themesNow(db: Db, now = Date.now(), limit = 3): Promise<ThemeNow[]> {
  const r = await rows<Row>(
    db,
    sql`select l.theme_id, t.label, count(*) as c,
          (select b.id from bursts b where b.theme_id = l.theme_id order by b.detected_at desc limit 1) as burst_id,
          (select b.magnitude from bursts b where b.theme_id = l.theme_id order by b.detected_at desc limit 1) as mag,
          (select b.ended_at from bursts b where b.theme_id = l.theme_id order by b.detected_at desc limit 1) as ended,
          (select b.detected_at from bursts b where b.theme_id = l.theme_id order by b.detected_at desc limit 1) as detected
        from launches l join themes t on t.id = l.theme_id
        where l.created_at >= ${new Date(now - 10 * MIN)} and l.theme_id is not null
        group by l.theme_id, t.label order by c desc limit ${limit}`,
  );
  return r.map((x) => {
    const detected = x.detected ? ms(x.detected) : null;
    const ended = x.ended ? ms(x.ended) : null;
    const stage: ThemeStage =
      detected != null && ended == null && detected > now - 6 * HOUR
        ? 'Burst'
        : ended != null && ended > now - HOUR
          ? 'Cooling'
          : 'Forming';
    return {
      themeId: String(x.theme_id),
      label: String(x.label),
      last10: num(x.c),
      stage,
      burstId: stage === 'Forming' ? null : str(x.burst_id),
      magnitude: stage === 'Forming' ? null : fnum(x.mag),
    };
  });
}
