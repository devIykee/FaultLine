/** Burst detection, gating, publishing and lifecycle (B8 steps 4–8, 11). */
import { randomUUID } from 'node:crypto';
import {
  applyGate,
  baselineShare,
  burstPayload,
  detectBursts,
  hashPayload,
  magnitude,
  memoText,
  pickOriginal,
  seismoConfig,
  type ThemeIndex,
} from '@faultline/core';
import { t } from '@faultline/db';
import { eq, inArray, sql } from 'drizzle-orm';
import type { Ctx } from './ctx.js';
import { emit } from './feed.js';
import { ms, num, rows } from './sql.js';

const MIN = 60_000;

interface Pending {
  firstGateAt: number;
}

export class Seismograph {
  /** Themes that met the size gate but are waiting up to 60 s for creator info. */
  private pending = new Map<string, Pending>();
  /** Token-info fetches queued, earliest first. */
  infoQueue: string[] = [];
  private readonly infoTries = new Map<string, number>();
  private queued = new Set<string>();

  constructor(
    private readonly ctx: Ctx,
    private readonly themes: ThemeIndex,
  ) {}

  /** Whole-market launches per minute for the window, oldest first. */
  private async minuteTotals(from: number, to: number): Promise<number[]> {
    const n = Math.round((to - from) / MIN);
    const out = new Array<number>(n).fill(0);
    const r = await rows<{ m: unknown; c: unknown }>(
      this.ctx.db,
      sql`select date_trunc('minute', bin_start) as m, sum(total) as c from launch_bins
          where bin_start >= ${new Date(from)} and bin_start < ${new Date(to)} group by 1`,
    );
    for (const x of r) {
      const i = Math.floor((ms(x.m) - from) / MIN);
      if (i >= 0 && i < n) out[i] = num(x.c);
    }
    return out;
  }

  private async themeMinutes(themeId: string, from: number, to: number): Promise<number[]> {
    const n = Math.round((to - from) / MIN);
    const out = new Array<number>(n).fill(0);
    const r = await rows<{ m: unknown; c: unknown }>(
      this.ctx.db,
      sql`select date_trunc('minute', created_at) as m, count(*) as c from launches
          where theme_id = ${themeId} and created_at >= ${new Date(from)} and created_at < ${new Date(to)} group by 1`,
    );
    for (const x of r) {
      const i = Math.floor((ms(x.m) - from) / MIN);
      if (i >= 0 && i < n) out[i] = num(x.c);
    }
    return out;
  }

  private async baseline(themeId: string, windowStart: number): Promise<{ p0: number; allPrev: number }> {
    const prevFrom = new Date(windowStart - seismoConfig.baselineHours * 3600_000);
    const prevTo = new Date(windowStart);
    const [a] = await rows<{ c: unknown }>(
      this.ctx.db,
      sql`select coalesce(sum(total),0) as c from launch_bins where bin_start >= ${prevFrom} and bin_start < ${prevTo}`,
    );
    const [b] = await rows<{ c: unknown }>(
      this.ctx.db,
      sql`select count(*) as c from launches where theme_id = ${themeId} and created_at >= ${prevFrom} and created_at < ${prevTo}`,
    );
    return { p0: baselineShare(num(b?.c), num(a?.c)), allPrev: num(a?.c) };
  }

  /** Runs every 30 s. */
  async tick(): Promise<{
    candidates: {
      themeId: string;
      label: string;
      tokens: number;
      magnitude: number;
      inBurst: boolean;
      reasons: string[];
    }[];
  }> {
    const now = this.ctx.now();
    const to = Math.floor(now / MIN) * MIN; // last complete minute; the current one is still filling
    const from = to - seismoConfig.lookbackHours * 3600_000;
    const recent = await rows<{ theme_id: string; c: unknown }>(
      this.ctx.db,
      sql`select theme_id, count(*) as c from launches where theme_id is not null and created_at >= ${new Date(now - 30 * MIN)}
          group by theme_id having count(*) >= ${seismoConfig.minThemeLaunches30m}`,
    );
    const active = await this.ctx.db.select().from(t.bursts).where(eq(t.bursts.status, 'active'));
    const ids = new Set([...recent.map((r) => r.theme_id), ...active.map((b) => b.themeId)]);
    const d = await this.minuteTotals(from, to);
    const candidates: Awaited<ReturnType<Seismograph['tick']>>['candidates'] = [];
    for (const themeId of ids) {
      const r = await this.themeMinutes(themeId, from, to);
      const { p0, allPrev } = await this.baseline(themeId, from);
      // With under a day of history the baseline is thin; fall back to the window itself, minus the last 30 min.
      let base = p0;
      if (allPrev < 5000) {
        const cut = d.length - 30;
        const dAll = d.slice(0, cut).reduce((s, x) => s + x, 0);
        const rAll = r.slice(0, cut).reduce((s, x) => s + x, 0);
        base = baselineShare(rAll, dAll);
      }
      const dd = d.map((x, i) => Math.max(x, r[i]!));
      const res = detectBursts(dd, r, base, {
        s: seismoConfig.surpriseS,
        gamma: seismoConfig.gamma,
        maxP1: seismoConfig.maxP1,
      });
      const existing = active.find((b) => b.themeId === themeId);
      if (!res.burst) {
        if (existing) await this.maybeEnd(existing.id, existing.label, null, now);
        continue;
      }
      const startMs = from + res.burst.start * MIN;
      const endMs = from + (res.burst.end + 1) * MIN;
      const rr = r.slice(res.burst.start, res.burst.end + 1).reduce((s, x) => s + x, 0);
      const dsum = dd.slice(res.burst.start, res.burst.end + 1).reduce((s, x) => s + x, 0);
      const M = magnitude(rr, dsum, base);
      const label = this.themes.label(themeId) || themeId;
      const members = await rows<{
        token_address: string;
        created_at: unknown;
        received_at: unknown;
        developer_address: string | null;
        info_fetched_at: unknown;
      }>(
        this.ctx.db,
        sql`select token_address, created_at, received_at, developer_address, info_fetched_at from launches
            where theme_id = ${themeId} and created_at >= ${new Date(startMs)} and created_at < ${new Date(endMs)} order by created_at`,
      );
      const tokens = members.length;
      const known = members.filter((m) => m.info_fetched_at != null);
      const creators = new Set(known.map((m) => m.developer_address).filter(Boolean)).size;
      const gate = applyGate({
        inBurstNow: res.inBurstNow,
        tokens,
        distinctCreators: creators,
        creatorsKnown: known.length,
        magnitude: M,
      });
      candidates.push({
        themeId,
        label,
        tokens,
        magnitude: M,
        inBurst: res.inBurstNow,
        reasons: gate.reasons,
      });

      if (existing) {
        if (!res.inBurstNow) await this.maybeEnd(existing.id, label, endMs, now);
        else await this.update(existing, { tokens, creators, known: known.length, M });
        continue;
      }
      // Size gate met: fetch creator info for up to 60 members, earliest first.
      const sizeOk =
        res.inBurstNow && tokens >= seismoConfig.gate.minTokens && M >= seismoConfig.gate.minMagnitude;
      if (!sizeOk) {
        this.pending.delete(themeId);
        continue;
      }
      for (const m of members.slice(0, seismoConfig.maxInfoPerBurst))
        if (m.info_fetched_at == null && !this.queued.has(m.token_address)) {
          this.queued.add(m.token_address);
          this.infoQueue.push(m.token_address);
        }
      const p = this.pending.get(themeId) ?? { firstGateAt: now };
      this.pending.set(themeId, p);
      const waited = now - p.firstGateAt;
      const complete = known.length >= Math.min(tokens, seismoConfig.maxInfoPerBurst);
      if (!complete && waited < seismoConfig.creatorWaitMs) continue;
      if (!gate.pass) continue;
      this.pending.delete(themeId);
      await this.publish({ themeId, label, startMs, M, tokens, creators, known: known.length, members, now });
    }
    return { candidates };
  }

  private async publish(p: {
    themeId: string;
    label: string;
    startMs: number;
    M: number;
    tokens: number;
    creators: number;
    known: number;
    members: { token_address: string; created_at: unknown; received_at: unknown }[];
    now: number;
  }) {
    const ctx = this.ctx;
    const themeMembers = await rows<{ token_address: string; created_at: unknown; received_at: unknown }>(
      ctx.db,
      sql`select token_address, created_at, received_at from launches where theme_id = ${p.themeId} and created_at >= ${new Date(p.now - 24 * 3600_000)}`,
    );
    const orig = pickOriginal(
      themeMembers.map((m) => ({
        tokenAddress: m.token_address,
        createdAt: ms(m.created_at),
        receivedAt: ms(m.received_at),
      })),
      p.now,
    )!;
    const id = randomUUID();
    const payload = burstPayload({
      id,
      detectedAt: new Date(p.now).toISOString(),
      theme: p.label,
      magnitude: p.M,
      tokenCount: p.tokens,
      distinctCreators: p.creators,
      originalAddress: orig.tokenAddress,
      firstLaunchAt: new Date(ms(p.members[0]!.created_at)).toISOString(),
    });
    const hash = hashPayload(payload);
    // The burst and its receipt are saved together, so a burst never points at a missing receipt.
    await ctx.db.transaction(async (tx) => {
      await tx.insert(t.bursts).values({
        id,
        themeId: p.themeId,
        label: p.label,
        startedAt: new Date(p.startMs),
        detectedAt: new Date(p.now),
        status: 'active',
        magnitude: p.M,
        tokenCount: p.tokens,
        distinctCreators: p.creators,
        creatorsKnown: p.known,
        originalAddress: orig.tokenAddress,
        payload,
        payloadHash: hash,
        receiptId: id,
      });
      await tx.insert(t.receipts).values({
        id,
        kind: 'burst',
        refId: id,
        memo: memoText('burst', id, hash),
        hash,
        cluster: ctx.receipts.cluster,
        status: 'queued',
        createdAt: new Date(p.now),
      });
    });
    await addBurstMarkets(
      ctx,
      id,
      p.themeId,
      orig.tokenAddress,
      p.members.map((m) => m.token_address),
    );
    await emit(ctx, 'burst_detected', id, {
      label: p.label,
      magnitude: p.M,
      tokens: p.tokens,
      creators: p.creators,
      creatorsAtLeast: p.known < p.tokens,
      originalAddress: orig.tokenAddress,
    });
    ctx.log.info(
      { burst: id, theme: p.label, magnitude: p.M.toFixed(2), tokens: p.tokens },
      'burst published',
    );
  }

  private async update(
    b: typeof t.bursts.$inferSelect,
    n: { tokens: number; creators: number; known: number; M: number },
  ) {
    if (n.tokens === b.tokenCount && n.creators === b.distinctCreators && Math.abs(n.M - b.magnitude) < 0.05)
      return;
    await this.ctx.db
      .update(t.bursts)
      .set({ tokenCount: n.tokens, distinctCreators: n.creators, creatorsKnown: n.known, magnitude: n.M })
      .where(eq(t.bursts.id, b.id));
    await emit(this.ctx, 'burst_updated', b.id, {
      label: b.label,
      magnitude: n.M,
      tokens: n.tokens,
      creators: n.creators,
    });
  }

  /** A burst ends after 10 minutes back in the quiet state. */
  private async maybeEnd(id: string, label: string, lastBurstEnd: number | null, now: number) {
    const [b] = await this.ctx.db.select().from(t.bursts).where(eq(t.bursts.id, id));
    if (!b) return;
    const last = lastBurstEnd ?? b.detectedAt.getTime();
    if (now - last < seismoConfig.endAfterQuietMinutes * MIN) return;
    await this.ctx.db
      .update(t.bursts)
      .set({ status: 'ended', endedAt: new Date(now) })
      .where(eq(t.bursts.id, id));
    await emit(this.ctx, 'burst_ended', id, { label });
  }

  /** Drains up to n token-info fetches (B8 step 6). Cached for good. */
  async fetchInfo(n = 20): Promise<number> {
    let done = 0;
    while (done < n && this.infoQueue.length) {
      const a = this.infoQueue.shift()!;
      try {
        const i = await this.ctx.cg.tokenInfo(a);
        await this.ctx.db
          .update(t.launches)
          .set({
            developerAddress: i.developerAddress,
            devHoldingPct: i.devHoldingPct,
            isHoneypot: i.isHoneypot == null ? null : String(i.isHoneypot),
            mintAuthority: i.mintAuthority,
            freezeAuthority: i.freezeAuthority,
            gtScore: i.gtScore,
            holdersCount: i.holdersCount,
            top10Pct: i.top10Pct,
            infoFetchedAt: new Date(this.ctx.now()),
          })
          .where(eq(t.launches.tokenAddress, a));
      } catch (e) {
        // Only a 404, or a third failure, counts as "fetched, no creator"; anything else goes back in the queue.
        const tries = (this.infoTries.get(a) ?? 0) + 1;
        const gone = (e as { status?: number }).status === 404;
        this.ctx.log.warn({ token: a, err: (e as Error).message, tries }, 'token info failed');
        if (gone || tries >= 3) {
          this.infoTries.delete(a);
          await this.ctx.db
            .update(t.launches)
            .set({ infoFetchedAt: new Date(this.ctx.now()) })
            .where(eq(t.launches.tokenAddress, a));
        } else {
          this.infoTries.set(a, tries);
          this.infoQueue.push(a);
          break;
        }
      }
      done++;
    }
    return done;
  }
}

/** Writes "Where it trades" rows for every member with a pool, with the price at detection. */
export async function addBurstMarkets(
  ctx: Ctx,
  burstId: string,
  themeId: string,
  original: string,
  memberAddrs: string[],
): Promise<void> {
  const addrs = [...new Set([original, ...memberAddrs])];
  const launches = await ctx.db
    .select({
      token_address: t.launches.tokenAddress,
      pool_address: t.launches.poolAddress,
      symbol: t.launches.symbol,
      name: t.launches.name,
    })
    .from(t.launches)
    .where(inArray(t.launches.tokenAddress, addrs));
  const withPool = launches.filter((l) => l.pool_address);
  const pools = new Map<string, { priceUsd: number | null; dex: string | null }>();
  for (let i = 0; i < withPool.length; i += 50) {
    try {
      for (const p of await ctx.cg.poolsMulti(withPool.slice(i, i + 50).map((l) => l.pool_address!)))
        pools.set(p.address, p);
    } catch (e) {
      ctx.log.warn({ err: (e as Error).message }, 'pools/multi at detection failed');
    }
  }
  for (const l of withPool) {
    const p = pools.get(l.pool_address!);
    await ctx.db
      .insert(t.burstMarkets)
      .values({
        burstId,
        tokenAddress: l.token_address,
        poolAddress: l.pool_address!,
        dex: p?.dex ?? null,
        role: l.token_address === original ? 'original' : 'copycat',
        isBondingCurve: p?.dex === 'pump-fun',
        symbol: l.symbol,
        name: l.name,
        priceAtDetection: p?.priceUsd ?? null,
        addedAt: new Date(ctx.now()),
      })
      .onConflictDoNothing();
  }
  void themeId;
}
