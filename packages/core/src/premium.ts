/** Street Rate math (B9 steps 3 and 4): local price, premium, costs and net on $1,000. */
import { streetRateConfig } from './config.js';

export interface Ticker {
  exchangeId: string;
  exchangeName?: string;
  fiat: string;
  last: number;
  lastUsd: number;
  volumeUsd: number;
  spreadPct: number | null;
  depthUpUsd: number | null;
  depthDownUsd: number | null;
  isStale: boolean;
  isAnomaly: boolean;
  lastTradedAt: number | null;
}

export function isEligible(t: Ticker, now: number, cfg = streetRateConfig): boolean {
  if (t.isStale || t.isAnomaly) return false;
  if (!t.lastTradedAt || now - t.lastTradedAt > cfg.maxTickerAgeMinutes * 60_000) return false;
  if (!(t.volumeUsd >= cfg.minTickerVolumeUsd)) return false;
  if (t.spreadPct != null && !(t.spreadPct >= 0 && t.spreadPct <= cfg.maxSpreadPct)) return false;
  // A book that can't take the trade size is no place to trade it.
  if (t.depthDownUsd != null && t.depthDownUsd < cfg.tradeSize * cfg.slippage.depthShareTrigger) return false;
  return Number.isFinite(t.lastUsd) && t.lastUsd > 0;
}

export function weightedMedian(values: { value: number; weight: number }[]): number | null {
  const v = values.filter((x) => Number.isFinite(x.value) && x.weight > 0).sort((a, b) => a.value - b.value);
  if (!v.length) return null;
  const total = v.reduce((s, x) => s + x.weight, 0);
  let acc = 0;
  for (const x of v) {
    acc += x.weight;
    if (acc >= total / 2) return x.value;
  }
  return v[v.length - 1]!.value;
}

export interface CostInputs {
  size?: number;
  premium: number;
  spreadPct: number | null;
  depthDownUsd: number | null;
  solPriceUsd: number;
  jupiterFeeBps?: number | null;
  tradingFeePct?: number | null;
  withdrawalUsd?: number | null;
  priorityLamports?: number;
}

export interface CostBreakdown {
  size: number;
  gross: number;
  swap: number;
  spread: number;
  tradingFee: number;
  withdrawal: number;
  network: number;
  slippage: number;
  total: number;
  net: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function costsOn(i: CostInputs, cfg = streetRateConfig): CostBreakdown {
  const size = i.size ?? cfg.tradeSize;
  const d = cfg.defaults;
  const gross = r2(size * i.premium);
  const swap = r2(size * (i.jupiterFeeBps != null ? i.jupiterFeeBps / 10_000 : d.jupiterFeePct));
  const spread = r2(size * ((i.spreadPct ?? 0) / 100));
  const tradingFee = r2(size * (i.tradingFeePct ?? d.tradingFeePct));
  const withdrawal = r2(i.withdrawalUsd ?? d.withdrawalUsd);
  const lamports = d.baseFeeLamports + (i.priorityLamports ?? d.typicalPriorityLamports);
  const network = Math.max(0.01, Math.ceil((lamports / 1e9) * i.solPriceUsd * 100) / 100);
  let slippage = 0;
  if (i.depthDownUsd && size > cfg.slippage.depthShareTrigger * i.depthDownUsd)
    slippage = r2(size * cfg.slippage.coefficient * (size / i.depthDownUsd));
  const total = r2(swap + spread + tradingFee + withdrawal + network + slippage);
  return {
    size,
    gross,
    swap,
    spread,
    tradingFee,
    withdrawal,
    network,
    slippage,
    total,
    net: r2(gross - total),
  };
}

export interface PremiumResult {
  globalUsd: number;
  localUsd: number;
  rawPremium: number;
  venues: number;
  volumeUsd: number;
  best: { exchangeId: string; rawPremium: number; costs: CostBreakdown } | null;
  perVenue: { ticker: Ticker; rawPremium: number; costs: CostBreakdown }[];
}

export function computePremium(
  tickers: Ticker[],
  globalUsd: number,
  now: number,
  opts: { solPriceUsd: number; jupiterFeeBps?: number | null; tradingFees?: Record<string, number> },
): PremiumResult | null {
  const basic = tickers.filter((t) => isEligible(t, now));
  if (!basic.length || !(globalUsd > 0)) return null;
  const median = weightedMedian(basic.map((t) => ({ value: t.lastUsd, weight: t.volumeUsd })))!;
  const cfg = streetRateConfig;
  const el =
    basic.length >= cfg.minVenuesForOutliers
      ? basic.filter((t) => Math.abs(t.lastUsd / median - 1) <= cfg.maxVenueDeviation)
      : basic;
  if (!el.length) return null;
  const localUsd = weightedMedian(el.map((t) => ({ value: t.lastUsd, weight: t.volumeUsd })))!;
  const perVenue = el
    .map((t) => {
      const rawPremium = t.lastUsd / globalUsd - 1;
      return {
        ticker: t,
        rawPremium,
        costs: costsOn({
          premium: rawPremium,
          spreadPct: t.spreadPct,
          depthDownUsd: t.depthDownUsd,
          solPriceUsd: opts.solPriceUsd,
          jupiterFeeBps: opts.jupiterFeeBps,
          tradingFeePct: opts.tradingFees?.[t.exchangeId] ?? null,
        }),
      };
    })
    .sort((a, b) => b.costs.net - a.costs.net);
  const top = perVenue[0]!;
  return {
    globalUsd,
    localUsd,
    rawPremium: localUsd / globalUsd - 1,
    venues: el.length,
    volumeUsd: el.reduce((s, t) => s + t.volumeUsd, 0),
    best: { exchangeId: top.ticker.exchangeId, rawPremium: top.rawPremium, costs: top.costs },
    perVenue,
  };
}

export type MapState = 'thrust1' | 'thrust2' | 'thrust3' | 'normal' | 'neutral';
export function mapState(rawPremium: number, cfg = streetRateConfig): MapState {
  if (rawPremium >= cfg.thrustThreshold)
    return rawPremium >= 0.03 ? 'thrust3' : rawPremium >= 0.01 ? 'thrust2' : 'thrust1';
  if (rawPremium <= -cfg.thrustThreshold) return 'normal';
  return 'neutral';
}
