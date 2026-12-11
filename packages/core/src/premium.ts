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

/**
 * Why a quote can't be used, or null when it can (UX rebuild, section 2). Excluded quotes stay
 * visible in exchange tables with this reason; they never feed the median, the best exchange or a rift.
 */
export function exclusionReason(t: Ticker, now: number, cfg = streetRateConfig): string | null {
  if (!Number.isFinite(t.lastUsd) || !(t.lastUsd > 0)) return 'No usable price';
  if (t.isStale || t.isAnomaly) return 'Flagged stale by CoinGecko';
  if (!t.lastTradedAt) return 'No last trade time';
  const age = now - t.lastTradedAt;
  if (age > cfg.maxTickerAgeMinutes * 60_000) return `Last trade ${Math.round(age / 60_000)} min ago`;
  if (!(t.volumeUsd >= cfg.minTickerVolumeUsd))
    return `Volume under $${(cfg.minTickerVolumeUsd / 1000).toFixed(0)}K`;
  if (t.spreadPct != null && !(t.spreadPct >= 0 && t.spreadPct <= cfg.maxSpreadPct))
    return `Spread ${fmtPctPlain(Math.abs(t.spreadPct))}`;
  // A book that a few thousand dollars can move 2% is no place to trade.
  if (t.depthDownUsd != null && t.depthDownUsd < cfg.minDepthUsd)
    return `Depth $${Math.round(t.depthDownUsd).toLocaleString('en-US')}`;
  return null;
}

const fmtPctPlain = (x: number) => `${Math.abs(x) >= 10 ? Math.round(x) : x.toFixed(1)}%`;

export function isEligible(t: Ticker, now: number, cfg = streetRateConfig): boolean {
  return exclusionReason(t, now, cfg) == null;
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
/** A cost is never negative and never NaN: bad inputs count as no cost, and the quote filters catch them. */
const cost = (x: number) => (Number.isFinite(x) && x > 0 ? r2(x) : 0);

export function costsOn(i: CostInputs, cfg = streetRateConfig): CostBreakdown {
  const size = i.size ?? cfg.tradeSize;
  const d = cfg.defaults;
  const gross = Number.isFinite(i.premium) ? r2(size * i.premium) : 0;
  const swap = cost(size * (i.jupiterFeeBps != null ? i.jupiterFeeBps / 10_000 : d.jupiterFeePct));
  const spread = cost(size * ((i.spreadPct ?? 0) / 100));
  const tradingFee = cost(size * (i.tradingFeePct ?? d.tradingFeePct));
  const withdrawal = cost(i.withdrawalUsd ?? d.withdrawalUsd);
  const lamports = d.baseFeeLamports + (i.priorityLamports ?? d.typicalPriorityLamports);
  const network = Math.max(0.01, cost(Math.ceil((lamports / 1e9) * (i.solPriceUsd || 0) * 100) / 100));
  const slippage = slippageOn(size, i.depthDownUsd, cfg);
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
    // Costs are never negative, so net never passes the gross gap.
    net: Math.min(gross, r2(gross - total)),
  };
}

function slippageOn(size: number, depthDownUsd: number | null, cfg = streetRateConfig): number {
  if (!depthDownUsd || !(depthDownUsd > 0) || size <= cfg.slippage.depthShareTrigger * depthDownUsd) return 0;
  return cost(size * cfg.slippage.coefficient * (size / depthDownUsd));
}

/**
 * The same breakdown for another trade size, from one computed earlier (the "Your amount" input).
 * Percentage costs scale with the size, withdrawal and network fees stay fixed, and slippage is
 * recomputed against the book's depth.
 */
export function rescaleCosts(
  c: CostBreakdown,
  size: number,
  depthDownUsd: number | null,
  cfg = streetRateConfig,
): CostBreakdown {
  if (!(size > 0) || !(c.size > 0)) return c;
  const k = size / c.size;
  const gross = r2(c.gross * k);
  const swap = cost(c.swap * k);
  const spread = cost(c.spread * k);
  const tradingFee = cost(c.tradingFee * k);
  const withdrawal = cost(c.withdrawal);
  const network = cost(c.network);
  const slippage = slippageOn(size, depthDownUsd, cfg);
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
    net: Math.min(gross, r2(gross - total)),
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
  /** Quotes left out, each with the reason, so tables can show them greyed. */
  excluded: { ticker: Ticker; rawPremium: number; reason: string }[];
}

export function computePremium(
  tickers: Ticker[],
  globalUsd: number,
  now: number,
  opts: { solPriceUsd: number; jupiterFeeBps?: number | null; tradingFees?: Record<string, number> },
): PremiumResult | null {
  if (!(globalUsd > 0)) return null;
  const cfg = streetRateConfig;
  const excluded: PremiumResult['excluded'] = [];
  const gap = (t: Ticker) => (Number.isFinite(t.lastUsd) ? t.lastUsd / globalUsd - 1 : 0);
  const basic: Ticker[] = [];
  for (const t of tickers) {
    const reason = exclusionReason(t, now, cfg);
    if (reason) excluded.push({ ticker: t, rawPremium: gap(t), reason });
    else basic.push(t);
  }
  if (!basic.length) return null;
  const median = weightedMedian(basic.map((t) => ({ value: t.lastUsd, weight: t.volumeUsd })))!;
  let el = basic;
  if (basic.length >= cfg.minVenuesForOutliers) {
    el = [];
    for (const t of basic) {
      const off = t.lastUsd / median - 1;
      if (Math.abs(off) <= cfg.maxVenueDeviation) el.push(t);
      else
        excluded.push({
          ticker: t,
          rawPremium: gap(t),
          reason: `Price ${fmtPctPlain(Math.abs(off) * 100)} off the other exchanges`,
        });
    }
  }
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
    excluded,
  };
}

export type MapState = 'thrust1' | 'thrust2' | 'thrust3' | 'normal' | 'neutral';
export function mapState(rawPremium: number, cfg = streetRateConfig): MapState {
  if (rawPremium >= cfg.thrustThreshold)
    return rawPremium >= 0.03 ? 'thrust3' : rawPremium >= 0.01 ? 'thrust2' : 'thrust1';
  if (rawPremium <= -cfg.thrustThreshold) return 'normal';
  return 'neutral';
}
