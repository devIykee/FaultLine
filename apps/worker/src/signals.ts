/** Burst markets refresh (B8 8b), trending and lead time (step 9) and outcomes (step 10). */
import { normalizeName } from '@faultline/core';
import { t } from '@faultline/db';
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import type { Ctx } from './ctx.js';
import { emit } from './feed.js';
import { ms, num, rows } from './sql.js';

/** Every minute while any burst is active: all its pools. For a day after it ends: the original's pool every 5 minutes. */
export async function refreshBurstMarkets(ctx: Ctx, minute: number): Promise<number> {
  const now = ctx.now();
  const active = await ctx.db.select({ id: t.bursts.id }).from(t.bursts).where(eq(t.bursts.status, 'active'));
  const recent = await ctx.db
    .select({ id: t.bursts.id })
    .from(t.bursts)
    .where(and(eq(t.bursts.status, 'ended'), gte(t.bursts.endedAt, new Date(now - 24 * 3600_000))));
  const pools = new Set<string>();
  if (active.length) {
    for (const m of await ctx.db
      .select()
      .from(t.burstMarkets)
      .where(
        inArray(
          t.burstMarkets.burstId,
          active.map((b) => b.id),
        ),
      ))
      pools.add(m.poolAddress);
  }
  if (recent.length && minute % 5 === 0) {
    for (const m of await ctx.db
      .select()
      .from(t.burstMarkets)
      .where(
        and(
          inArray(
            t.burstMarkets.burstId,
            recent.map((b) => b.id),
          ),
          eq(t.burstMarkets.role, 'original'),
        ),
      ))
      pools.add(m.poolAddress);
  }
  const list = [...pools];
  let n = 0;
  for (let i = 0; i < list.length; i += 50) {
    const got = await ctx.cg.poolsMulti(list.slice(i, i + 50));
    for (const p of got) {
      await ctx.db
        .insert(t.poolSnapshots)
        .values({
          poolAddress: p.address,
          takenAt: new Date(now),
          priceUsd: p.priceUsd,
          reserveUsd: p.reserveUsd,
          fdvUsd: p.fdvUsd,
          priceChange: p.priceChange,
          transactions: p.transactions,
          volumeUsd: p.volumeUsd,
          launchpad: p.launchpad,
        })
        .onConflictDoNothing();
      // Fill a missing price at detection and DEX from the first read.
      await ctx.db.execute(
        sql`update burst_markets set price_at_detection = coalesce(price_at_detection, ${p.priceUsd}), dex = coalesce(dex, ${p.dex}) where pool_address = ${p.address}`,
      );
      n++;
    }
  }
  return n;
}

const norm = (s: string | null | undefined) => normalizeName(s ?? '').joined;

async function markTrending(
  ctx: Ctx,
  source: 'gt' | 'cg',
  items: { key: string; name: string | null; symbol: string | null; address: string | null }[],
) {
  const now = new Date(ctx.now());
  for (const it of items) {
    await ctx.db
      .insert(t.trendingSeen)
      .values({ source, key: it.key, name: it.name, symbol: it.symbol, firstSeenAt: now, lastSeenAt: now })
      .onConflictDoUpdate({ target: [t.trendingSeen.source, t.trendingSeen.key], set: { lastSeenAt: now } });
  }
  // Bursts from the last 24 hours that have not trended on this source yet.
  const col = source === 'gt' ? t.bursts.gtTrendingAt : t.bursts.cgTrendingAt;
  const open = await ctx.db
    .select({ id: t.bursts.id, label: t.bursts.label, themeId: t.bursts.themeId })
    .from(t.bursts)
    .where(and(isNull(col), gte(t.bursts.detectedAt, new Date(ctx.now() - 24 * 3600_000))));
  for (const b of open) {
    const members = await ctx.db
      .select({ a: t.burstMarkets.tokenAddress })
      .from(t.burstMarkets)
      .where(eq(t.burstMarkets.burstId, b.id));
    const addrs = new Set(members.map((m) => m.a));
    const key = norm(b.label);
    const hit = items.find(
      (it) =>
        (it.address && addrs.has(it.address)) ||
        (key.length >= 4 &&
          (norm(it.name) === key || norm(it.symbol) === key || norm(it.name).includes(key))),
    );
    if (!hit) continue;
    await ctx.db
      .update(t.bursts)
      .set(source === 'gt' ? { gtTrendingAt: now } : { cgTrendingAt: now })
      .where(eq(t.bursts.id, b.id));
    await emit(ctx, 'trending_seen', b.id, { label: b.label, source });
  }
}

export async function checkGeckoTerminalTrending(ctx: Ctx): Promise<number> {
  const items: { key: string; name: string | null; symbol: string | null; address: string | null }[] = [];
  for (const page of [1, 2]) {
    for (const { pool, token } of await ctx.cg.trendingPools(page, '5m'))
      items.push({
        key: pool.address,
        name: token?.name ?? pool.name,
        symbol: token?.symbol ?? null,
        address: pool.baseTokenAddress,
      });
  }
  await markTrending(ctx, 'gt', items);
  return items.length;
}

export async function checkCoinGeckoTrending(ctx: Ctx): Promise<number> {
  const r = await ctx.cg.searchTrending();
  const items = r.coins.map((c) => ({
    key: c.item.id,
    name: c.item.name,
    symbol: c.item.symbol,
    address: (c.item.platforms as Record<string, string> | undefined)?.solana ?? null,
  }));
  await markTrending(ctx, 'cg', items);
  return items.length;
}

export async function checkNews(ctx: Ctx): Promise<number> {
  const r = await ctx.cg.news(1);
  const list = (Array.isArray(r) ? r : (r as { data: unknown[] }).data) as { title?: string }[];
  const open = await ctx.db
    .select({ id: t.bursts.id, label: t.bursts.label })
    .from(t.bursts)
    .where(and(isNull(t.bursts.newsAt), gte(t.bursts.detectedAt, new Date(ctx.now() - 24 * 3600_000))));
  for (const b of open) {
    const words = normalizeName(b.label).words.filter((w) => w.length >= 3);
    if (!words.length) continue;
    if (
      list.some((n) => {
        const tw = new Set(normalizeName(n.title ?? '').words);
        return words.every((w) => tw.has(w));
      })
    )
      await ctx.db
        .update(t.bursts)
        .set({ newsAt: new Date(ctx.now()) })
        .where(eq(t.bursts.id, b.id));
  }
  return list.length;
}

const HORIZONS: [string, number][] = [
  ['1h', 3600_000],
  ['6h', 6 * 3600_000],
  ['24h', 24 * 3600_000],
];

/** Graduation base rate: launchpad_new tokens from the same hours that graduated within 24 h. */
export async function baseRate(
  ctx: Ctx,
  from: number,
  to: number,
): Promise<{ rate: number | null; n: number }> {
  const [r] = await rows<{ n: unknown; g: unknown }>(
    ctx.db,
    sql`select count(*) as n, count(*) filter (where graduated_at is not null and graduated_at <= created_at + interval '24 hours') as g
        from launches where event_type = 'launchpad_new' and created_at >= ${new Date(from)} and created_at < ${new Date(to)}`,
  );
  const n = num(r?.n);
  return { rate: n ? num(r?.g) / n : null, n };
}

export async function checkOutcomes(ctx: Ctx): Promise<number> {
  const now = ctx.now();
  let done = 0;
  for (const [h, dt] of HORIZONS) {
    const due = await rows<{
      id: string;
      original_address: string;
      detected_at: unknown;
      gt_trending_at: unknown;
    }>(
      ctx.db,
      sql`select b.id, b.original_address, b.detected_at, b.gt_trending_at from bursts b
          where b.detected_at <= ${new Date(now - dt)} and b.detected_at >= ${new Date(now - dt - 48 * 3600_000)}
          and not exists (select 1 from burst_outcomes o where o.burst_id = b.id and o.horizon = ${h}) limit 50`,
    );
    if (!due.length) continue;
    const tokens = await ctx.cg.tokensMulti(due.map((d) => d.original_address));
    const byAddr = new Map(tokens.map((x) => [x.address, x]));
    for (const d of due) {
      const tok = byAddr.get(d.original_address);
      const det = ms(d.detected_at);
      const [l] = await ctx.db
        .select({ g: t.launches.graduatedAt })
        .from(t.launches)
        .where(eq(t.launches.tokenAddress, d.original_address));
      const graduated = Boolean(tok?.launchpad?.completed) || (l?.g != null && l.g.getTime() <= det + dt);
      // Base rate from the two hours before detection: by the 24 h check every one of those tokens has had a full day.
      const br = h === '24h' ? await baseRate(ctx, det - 2 * 3600_000, det) : { rate: null, n: 0 };
      await ctx.db
        .insert(t.burstOutcomes)
        .values({
          burstId: d.id,
          horizon: h,
          checkedAt: new Date(now),
          originalGraduated: graduated,
          originalPriceUsd: tok?.priceUsd ?? null,
          originalReserveUsd: tok?.reserveUsd ?? null,
          originalVolumeH24: tok?.volumeH24 ?? null,
          themeTrended: d.gt_trending_at != null && ms(d.gt_trending_at) <= det + dt,
          baseRate: br.rate,
          baseRateN: br.n,
        })
        .onConflictDoNothing();
      done++;
    }
  }
  return done;
}
