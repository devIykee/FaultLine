import { describe, expect, it } from 'vitest';
import { burstConfidence, riftConfidence } from './confidence.js';
import { computePremium, costsOn, exclusionReason, rescaleCosts, type Ticker } from './premium.js';

const now = Date.UTC(2026, 11, 11, 7, 50);
const t = (id: string, lastUsd: number, extra: Partial<Ticker> = {}): Ticker => ({
  exchangeId: id,
  fiat: 'INR',
  last: lastUsd * 88,
  lastUsd,
  volumeUsd: 500_000,
  spreadPct: 0.3,
  depthUpUsd: 200_000,
  depthDownUsd: 200_000,
  isStale: false,
  isAnomaly: false,
  lastTradedAt: now - 60_000,
  ...extra,
});

describe('quote sanity filters', () => {
  it('drops spreads over 2%, depth under $5,000 and quotes older than 15 minutes, with a reason', () => {
    expect(exclusionReason(t('a', 1.09, { spreadPct: 800 }), now)).toBe('Spread 800%');
    expect(exclusionReason(t('a', 1.09, { spreadPct: -800 }), now)).toBe('Spread 800%');
    expect(exclusionReason(t('a', 1.09, { spreadPct: 2.5 }), now)).toBe('Spread 2.5%');
    expect(exclusionReason(t('a', 1.09, { spreadPct: 2 }), now)).toBeNull();
    expect(exclusionReason(t('a', 1.09, { depthDownUsd: 21 }), now)).toBe('Depth $21');
    expect(exclusionReason(t('a', 1.09, { depthDownUsd: 4_999 }), now)).toBe('Depth $4,999');
    expect(exclusionReason(t('a', 1.09, { depthDownUsd: 5_000 }), now)).toBeNull();
    expect(exclusionReason(t('a', 1.09, { lastTradedAt: now - 16 * 60_000 }), now)).toBe(
      'Last trade 16 min ago',
    );
    expect(exclusionReason(t('a', 1.09, { lastTradedAt: now - 14 * 60_000 }), now)).toBeNull();
  });

  it('keeps excluded quotes out of the median and the best exchange (India, 11 Dec 2026)', () => {
    const r = computePremium(
      [t('coindcx', 1.095, { spreadPct: 800, depthDownUsd: 21 }), t('koinpark', 1.085), t('wazirx', 1.083)],
      1,
      now,
      { solPriceUsd: 137 },
    )!;
    expect(r.perVenue.map((v) => v.ticker.exchangeId)).not.toContain('coindcx');
    expect(r.excluded).toEqual([expect.objectContaining({ reason: 'Spread 800%' })]);
    expect(r.excluded[0]!.ticker.exchangeId).toBe('coindcx');
    expect(r.best!.costs.net).toBeLessThanOrEqual(r.best!.costs.gross);
    expect(r.best!.costs.net).toBeLessThan(90);
  });

  it('returns no premium when every quote is excluded', () => {
    expect(computePremium([t('a', 1.1, { spreadPct: 900 })], 1, now, { solPriceUsd: 137 })).toBeNull();
  });
});

describe('costs', () => {
  it('are never negative, and net never exceeds the gross gap', () => {
    // A negative spread used to make costs negative: −$7,038.06 of "costs" on India.
    const c = costsOn({ premium: 0.0954, spreadPct: -800, depthDownUsd: 21, solPriceUsd: 137 });
    for (const k of ['swap', 'spread', 'tradingFee', 'withdrawal', 'network', 'slippage', 'total'] as const)
      expect(c[k]).toBeGreaterThanOrEqual(0);
    expect(c.net).toBeLessThanOrEqual(c.gross);
  });

  it('treat NaN inputs as no cost instead of poisoning the total', () => {
    const c = costsOn({ premium: 0.02, spreadPct: Number.NaN, depthDownUsd: null, solPriceUsd: Number.NaN });
    expect(Number.isFinite(c.total)).toBe(true);
    expect(c.net).toBeLessThanOrEqual(c.gross);
  });

  it('keep a discount negative', () => {
    const c = costsOn({ premium: -0.039, spreadPct: 0.2, depthDownUsd: 300_000, solPriceUsd: 137 });
    expect(c.gross).toBe(-39);
    expect(c.net).toBeLessThan(-39);
  });

  it('rescale to another amount: percentages scale, fixed fees stay, slippage follows depth', () => {
    const base = costsOn({ premium: 0.093, spreadPct: 0.5, depthDownUsd: 40_000, solPriceUsd: 137 });
    const big = rescaleCosts(base, 20_000, 40_000);
    expect(big.gross).toBe(1860);
    expect(big.spread).toBe(100);
    expect(big.withdrawal).toBe(base.withdrawal);
    expect(big.network).toBe(base.network);
    expect(big.slippage).toBe(200); // 20,000 × 0.02 × (20,000 / 40,000)
    expect(big.net).toBeLessThanOrEqual(big.gross);
    expect(rescaleCosts(base, 1000, 40_000)).toEqual(base);
    expect(rescaleCosts(base, 0, 40_000)).toEqual(base);
  });
});

describe('confidence', () => {
  it('grades rifts by exchanges, depth, freshness and the reference rate', () => {
    expect(riftConfidence({ fiat: 'NGN', venues: 1, depthUsd: 50_000, quoteAgeMs: 0 })).toEqual({
      grade: 'low',
      reason: 'Based on 1 exchange',
    });
    expect(riftConfidence({ fiat: 'TRY', venues: 3, depthUsd: 12_000, quoteAgeMs: 0 }).grade).toBe('low');
    expect(riftConfidence({ fiat: 'ARS', venues: 4, depthUsd: 300_000, quoteAgeMs: 0 }).grade).toBe('low');
    expect(riftConfidence({ fiat: 'TRY', venues: 2, depthUsd: 300_000, quoteAgeMs: 0 }).grade).toBe('medium');
    expect(riftConfidence({ fiat: 'TRY', venues: 3, depthUsd: 60_000, quoteAgeMs: 0 }).grade).toBe('medium');
    expect(riftConfidence({ fiat: 'TRY', venues: 3, depthUsd: 300_000, quoteAgeMs: 9 * 60_000 }).grade).toBe(
      'medium',
    );
    expect(riftConfidence({ fiat: 'TRY', venues: 3, depthUsd: 300_000, quoteAgeMs: 60_000 })).toEqual({
      grade: 'high',
      reason: '3 exchanges, $300K to move the price 2%',
    });
  });

  it('grades bursts', () => {
    expect(burstConfidence({ tokens: 37, creators: 21, magnitude: 4.4, published: true }).grade).toBe('high');
    expect(burstConfidence({ tokens: 9, creators: 5, magnitude: 3.2, published: true }).grade).toBe('medium');
    expect(burstConfidence({ tokens: 4, creators: 3, magnitude: 2.6, published: false }).grade).toBe('low');
  });
});
