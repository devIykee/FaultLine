/** Street Rate discovery, snapshots, premiums and rifts (B9). */
import { randomUUID } from 'node:crypto';
import { type FiatTicker, fiatRates, parseFiatTickers } from '@faultline/coingecko';
import {
  computePremium,
  exchangeFees,
  hashPayload,
  initialRift,
  isPersistent,
  meanNet,
  memoText,
  missRift,
  type RiftState,
  riftPayload,
  stepRift,
  streetRateConfig,
  type Ticker,
} from '@faultline/core';
import { t } from '@faultline/db';
import { and, eq, isNull } from 'drizzle-orm';

import type { Ctx } from './ctx.js';
import { emit } from './feed.js';

export const COINS = [
  { id: 'tether', symbol: 'USDT' },
  { id: 'usd-coin', symbol: 'USDC' },
  { id: 'bitcoin', symbol: 'BTC' },
  { id: 'solana', symbol: 'SOL' },
] as const;

/** Codes CoinGecko quotes as fiat that /exchange_rates lacks. */
const EXTRA_FIAT = ['VES'];

export class StreetRate {
  fx = new Map<string, number>();
  global = new Map<string, number>();
  jupiterFeeBps: number | null = null;

  constructor(private readonly ctx: Ctx) {}

  async refreshFx(): Promise<void> {
    this.fx = fiatRates(await this.ctx.cg.exchangeRates());
  }

  async refreshGlobal(): Promise<void> {
    const r = await this.ctx.cg.simplePrice(COINS.map((c) => c.id));
    for (const c of COINS) if (r[c.id]) this.global.set(c.id, r[c.id]!.usd);
  }

  private fiatCodes(): Set<string> {
    return new Set([...this.fx.keys(), ...EXTRA_FIAT]);
  }

  /** Daily: page through each coin's tickers and store every coin, exchange and fiat combination. */
  async discover(maxPages = 60): Promise<number> {
    if (!this.fx.size) await this.refreshFx();
    const now = new Date(this.ctx.now());
    let stored = 0;
    for (const c of COINS) {
      const found = new Map<string, FiatTicker>();
      for (let page = 1; page <= maxPages; page++) {
        const r = await this.ctx.cg.tickers(c.id, page);
        for (const tk of parseFiatTickers(r, c.symbol, this.fiatCodes())) {
          const k = `${tk.exchangeId}|${tk.fiat}`;
          const prev = found.get(k);
          if (!prev || tk.volumeUsd > prev.volumeUsd) found.set(k, tk);
        }
        if (r.tickers.length < 100) break;
      }
      const byFiat = new Map<string, number>();
      for (const tk of found.values()) byFiat.set(tk.fiat, (byFiat.get(tk.fiat) ?? 0) + tk.volumeUsd);
      for (const tk of found.values()) {
        const row = {
          coinId: c.id,
          exchangeId: tk.exchangeId,
          exchangeName: tk.exchangeName,
          fiat: tk.fiat,
          volumeUsd24h: tk.volumeUsd,
          tradeUrl: tk.tradeUrl,
          discoveredAt: now,
          active: (byFiat.get(tk.fiat) ?? 0) >= streetRateConfig.minCurrencyVolumeUsd,
        };
        await this.ctx.db
          .insert(t.marketUniverse)
          .values(row)
          .onConflictDoUpdate({
            target: [t.marketUniverse.coinId, t.marketUniverse.exchangeId, t.marketUniverse.fiat],
            set: row,
          });
        stored++;
      }
    }
    return stored;
  }

  /** Every 5 minutes: tickers for the active universe, then premiums and rifts. */
  async snapshot(): Promise<{ tickers: number; premiums: number }> {
    const ctx = this.ctx;
    if (!this.fx.size) await this.refreshFx();
    if (!this.global.size) await this.refreshGlobal();
    const universe = await ctx.db.select().from(t.marketUniverse).where(eq(t.marketUniverse.active, true));
    const now = ctx.now();
    const takenAt = new Date(now);
    let tickerCount = 0;
    let premiums = 0;
    for (const c of COINS) {
      const mine = universe.filter((u) => u.coinId === c.id);
      if (!mine.length) continue;
      const want = new Set(mine.map((u) => `${u.exchangeId}|${u.fiat}`));
      const exchanges = [...new Set(mine.map((u) => u.exchangeId))];
      const got = new Map<string, FiatTicker>();
      for (let i = 0; i < exchanges.length; i += 10) {
        const batch = exchanges.slice(i, i + 10);
        for (let page = 1; page <= 3; page++) {
          const r = await ctx.cg.tickers(c.id, page, batch);
          for (const tk of parseFiatTickers(r, c.symbol, this.fiatCodes())) {
            const k = `${tk.exchangeId}|${tk.fiat}`;
            if (want.has(k) && !got.has(k)) got.set(k, tk);
          }
          const missing = batch.some((ex) =>
            mine.some((u) => u.exchangeId === ex && !got.has(`${ex}|${u.fiat}`)),
          );
          if (r.tickers.length < 100 || !missing) break;
        }
      }
      const byFiat = new Map<string, Ticker[]>();
      for (const tk of got.values()) {
        const fx = this.fx.get(tk.fiat);
        const lastUsd = fx ? tk.last / fx : (tk.convertedLastUsd ?? Number.NaN);
        if (fx && tk.convertedLastUsd && Math.abs(lastUsd / tk.convertedLastUsd - 1) > 0.002)
          ctx.log.debug(
            { fiat: tk.fiat, exchange: tk.exchangeId },
            'converted_last.usd differs from last / fx_ref by more than 0.2%',
          );
        await ctx.db
          .insert(t.tickerSnapshots)
          .values({
            takenAt,
            coinId: c.id,
            exchangeId: tk.exchangeId,
            fiat: tk.fiat,
            last: tk.last,
            lastUsd: Number.isFinite(lastUsd) ? lastUsd : 0,
            convertedLastUsd: tk.convertedLastUsd,
            volumeUsd: tk.volumeUsd,
            spreadPct: tk.spreadPct,
            depthUpUsd: tk.depthUpUsd,
            depthDownUsd: tk.depthDownUsd,
            isStale: tk.isStale,
            isAnomaly: tk.isAnomaly,
            lastTradedAt: tk.lastTradedAt ? new Date(tk.lastTradedAt) : null,
          })
          .onConflictDoNothing();
        tickerCount++;
        const list = byFiat.get(tk.fiat) ?? [];
        list.push({
          exchangeId: tk.exchangeId,
          exchangeName: tk.exchangeName,
          fiat: tk.fiat,
          last: tk.last,
          lastUsd,
          volumeUsd: tk.volumeUsd,
          spreadPct: tk.spreadPct,
          depthUpUsd: tk.depthUpUsd,
          depthDownUsd: tk.depthDownUsd,
          isStale: tk.isStale,
          isAnomaly: tk.isAnomaly,
          lastTradedAt: tk.lastTradedAt,
        });
        byFiat.set(tk.fiat, list);
      }
      const global = this.global.get(c.id);
      const sol = this.global.get('solana') ?? 150;
      if (!global) continue;
      const seen = new Set<string>();
      for (const [fiat, list] of byFiat) {
        const p = computePremium(list, global, now, {
          solPriceUsd: sol,
          jupiterFeeBps: this.jupiterFeeBps,
          tradingFees: exchangeFees,
        });
        if (!p) continue;
        seen.add(fiat);
        const best = p.perVenue[0]!;
        await ctx.db
          .insert(t.premiumSnapshots)
          .values({
            takenAt,
            coinId: c.id,
            fiat,
            globalUsd: global,
            localUsd: p.localUsd,
            rawPremium: p.rawPremium,
            bestExchangeId: best.ticker.exchangeId,
            bestRawPremium: best.rawPremium,
            netOn1000: best.costs.net,
            costs: best.costs,
            fxRef: this.fx.get(fiat) ?? null,
            venues: p.venues,
            volumeUsd: p.volumeUsd,
            depthUsd: best.ticker.depthDownUsd,
          })
          .onConflictDoNothing();
        premiums++;
        // One basis for a rift: premium and net both at the best eligible exchange (UX rebuild, section 2).
        await this.stepRift(c.id, fiat, best.costs.net, best.rawPremium, best.ticker.exchangeId, now);
      }
      // Pairs with a rift open (or opening) but no eligible tickers this round: count it as a miss.
      const watched = await ctx.db.select().from(t.riftWatch).where(eq(t.riftWatch.coinId, c.id));
      for (const w of watched) {
        const st = w.state as RiftState;
        if (!seen.has(w.fiat) && (st.open || st.above > 0))
          await this.stepRift(c.id, w.fiat, null, 0, '', now);
      }
    }
    return { tickers: tickerCount, premiums };
  }

  /** Advances the rift state machine. `net` null means no eligible tickers this round. */
  private async stepRift(
    coinId: string,
    fiat: string,
    net: number | null,
    rawPremium: number,
    bestExchange: string,
    now: number,
  ) {
    const ctx = this.ctx;
    const [w] = await ctx.db
      .select()
      .from(t.riftWatch)
      .where(and(eq(t.riftWatch.coinId, coinId), eq(t.riftWatch.fiat, fiat)));
    const prev = (w?.state as RiftState | undefined) ?? initialRift();
    const { state, event } = net == null ? missRift(prev, now) : stepRift(prev, net, now);
    const ws = { coinId, fiat, state, updatedAt: new Date(now) };
    const saveWatch = (db: typeof ctx.db) =>
      db
        .insert(t.riftWatch)
        .values(ws)
        .onConflictDoUpdate({ target: [t.riftWatch.coinId, t.riftWatch.fiat], set: ws });
    if (event?.type !== 'opened') await saveWatch(ctx.db);
    if (event?.type === 'opened' && net != null) {
      const id = randomUUID();
      const payload = riftPayload({
        id,
        openedAt: new Date(event.at).toISOString(),
        coin: coinId,
        fiat,
        rawPremium,
        netOn1000: net,
        bestExchange,
      });
      const hash = hashPayload(payload);
      // The rift, its receipt and the open watch state are saved together, or not at all (retried next round).
      await ctx.db.transaction(async (tx) => {
        await tx.insert(t.rifts).values({
          id,
          coinId,
          fiat,
          openedAt: new Date(event.at),
          openRawPremium: rawPremium,
          openNet: net,
          peakNet: state.peakNet,
          meanNet: meanNet(state),
          snapshots: state.snapshots,
          state,
          payload,
          payloadHash: hash,
          receiptId: id,
        });
        await tx.insert(t.receipts).values({
          id,
          kind: 'rift',
          refId: id,
          memo: memoText('rift', id, hash),
          hash,
          cluster: ctx.receipts.cluster,
          status: 'queued',
          createdAt: new Date(now),
        });
        await saveWatch(tx as unknown as typeof ctx.db);
      });
      await emit(ctx, 'rift_opened', id, { coin: coinId, fiat, rawPremium, net, bestExchange });
    } else if (event) {
      const [open] = await ctx.db
        .select()
        .from(t.rifts)
        .where(and(eq(t.rifts.coinId, coinId), eq(t.rifts.fiat, fiat), isNull(t.rifts.closedAt)));
      if (!open) return;
      if (event.type === 'closed') {
        await ctx.db
          .update(t.rifts)
          .set({ closedAt: new Date(now) })
          .where(eq(t.rifts.id, open.id));
        await emit(ctx, 'rift_closed', open.id, { coin: coinId, fiat });
      } else {
        await ctx.db
          .update(t.rifts)
          .set({
            peakNet: state.peakNet,
            meanNet: meanNet(state),
            snapshots: state.snapshots,
            state,
            persistent: isPersistent(open.openedAt.getTime(), now),
          })
          .where(eq(t.rifts.id, open.id));
        if (net != null) await emit(ctx, 'rift_updated', open.id, { coin: coinId, fiat, rawPremium, net });
      }
    }
  }

  /** The Jupiter swap fee from a live quote, when Jupiter is configured. */
  async refreshJupiterFee(): Promise<void> {
    if (!this.ctx.jup) return;
    const q = await this.ctx.jup.order({
      inputMint: 'So11111111111111111111111111111111111111112',
      outputMint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
      amount: String(1e9),
    });
    if ('requestId' in q && q.feeBps != null) {
      this.jupiterFeeBps = q.feeBps;
      // The web app reads this so its cost breakdowns match the stored net on $1,000.
      const now = new Date();
      await this.ctx.db
        .insert(t.kv)
        .values({ key: 'jupiter_fee_bps', value: q.feeBps, updatedAt: now })
        .onConflictDoUpdate({ target: t.kv.key, set: { value: q.feeBps, updatedAt: now } });
    }
  }
}
