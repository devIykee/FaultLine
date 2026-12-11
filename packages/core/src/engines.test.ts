import { describe, expect, it } from 'vitest';
import { placeFlags } from './band.js';
import { slowdownFactor } from './credits.js';
import { formatPct, formatUsd } from './format.js';
import { applyGate } from './gate.js';
import { buyerShare, changeSince, reactionSummary } from './markets.js';
import { pickOriginal, safetyChecks, shortAddress } from './original.js';
import { computePremium, costsOn, mapState, type Ticker, weightedMedian } from './premium.js';
import {
  burstPayload,
  canonicalJson,
  hashPayload,
  memoFromLogs,
  memoText,
  parseMemo,
  riftPayload,
} from './receipt.js';
import { initialRift, isPersistent, type RiftState, stepRift } from './rifts.js';
import { burstChecks } from './scoring.js';
import { medianIqr, normalInterval, proportionInterval, wilsonInterval } from './stats.js';

describe('alert gate', () => {
  const ok = { inBurstNow: true, tokens: 37, distinctCreators: 21, creatorsKnown: 37, magnitude: 5.3 };
  it('passes a real burst', () => expect(applyGate(ok).pass).toBe(true));
  it('rejects a single farm', () => expect(applyGate({ ...ok, distinctCreators: 2 }).pass).toBe(false));
  it('rejects a low creator ratio', () =>
    expect(applyGate({ ...ok, distinctCreators: 10 }).pass).toBe(false));
  it('rejects small and weak bursts', () => {
    expect(applyGate({ ...ok, tokens: 4, distinctCreators: 4 }).pass).toBe(false);
    expect(applyGate({ ...ok, magnitude: 2.9 }).pass).toBe(false);
    expect(applyGate({ ...ok, inBurstNow: false }).pass).toBe(false);
  });
  it('marks incomplete creator info', () =>
    expect(applyGate({ ...ok, creatorsKnown: 30 }).creatorsAtLeast).toBe(true));
});

describe('original and safety', () => {
  it('picks the earliest, breaking ties by first received', () => {
    const now = 10 * 3600_000;
    const o = pickOriginal(
      [
        { tokenAddress: 'b', createdAt: now - 100, receivedAt: 5 },
        { tokenAddress: 'a', createdAt: now - 100, receivedAt: 3 },
        { tokenAddress: 'c', createdAt: now - 50, receivedAt: 1 },
      ],
      now,
    );
    expect(o?.tokenAddress).toBe('a');
  });
  it('blocks honeypots and freezable tokens, warns on the rest', () => {
    const base = {
      isHoneypot: false,
      freezeAuthority: null,
      mintAuthority: null,
      devHoldingPct: 2,
      top10Pct: 30,
      gtScore: 60,
    } as const;
    expect(safetyChecks(base).blocked).toBe(false);
    expect(safetyChecks({ ...base, isHoneypot: true }).blocked).toBe(true);
    expect(safetyChecks({ ...base, freezeAuthority: 'X' }).blocked).toBe(true);
    const w = safetyChecks({ ...base, mintAuthority: 'X', devHoldingPct: 12, top10Pct: 55, gtScore: 10 });
    expect(w.blocked).toBe(false);
    expect(w.checks.filter((c) => c.level === 'warn').map((c) => c.id)).toEqual([
      'mint',
      'dev',
      'top10',
      'gt',
    ]);
  });
  it('shortens addresses', () =>
    expect(shortAddress('7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr')).toBe('7GCi…W2hr'));
});

describe('markets', () => {
  it('computes change since detection', () => {
    expect(changeSince(1, 2.82)).toBeCloseTo(1.82);
    expect(changeSince(0, 2)).toBeNull();
  });
  it('builds the reaction summary', () => {
    const m = [
      { role: 'original' as const, change: 1.82, buyersH1: 300 },
      { role: 'copycat' as const, change: -0.5, buyersH1: 50 },
      { role: 'copycat' as const, change: -0.58, buyersH1: 50 },
    ];
    expect(buyerShare(m)).toBeCloseTo(0.75);
    const s = reactionSummary(Date.UTC(2026, 11, 10, 17, 19), m, 'UTC');
    expect(s).toBe(
      'Since Faultline spotted the burst at 17:19, the original is up 182% and the copycats are down 54% on average. Three in four buyers in the last hour chose the original.',
    );
  });
  it('leaves out clauses the data cannot support', () => {
    const s = reactionSummary(0, [{ role: 'original', change: null, buyersH1: null }], 'UTC');
    expect(s).toBe('');
  });
});

describe('premium and costs', () => {
  it('reproduces the mockup cost lines', () => {
    const c = costsOn({ premium: 0.042, spreadPct: 0.6, depthDownUsd: 100_000, solPriceUsd: 150 });
    expect([c.gross, c.swap, c.spread, c.tradingFee, c.withdrawal, c.network, c.slippage]).toEqual([
      42, 1, 6, 3.5, 0.5, 0.01, 0,
    ]);
    expect(c.net).toBe(30.99);
  });
  it('adds slippage on thin books', () => {
    const c = costsOn({ premium: 0.05, spreadPct: 0, depthDownUsd: 2000, solPriceUsd: 150 });
    expect(c.slippage).toBe(10);
  });
  it('uses a volume-weighted median', () => {
    expect(
      weightedMedian([
        { value: 1, weight: 1 },
        { value: 2, weight: 10 },
        { value: 3, weight: 1 },
      ]),
    ).toBe(2);
  });
  it('filters ineligible tickers and picks the best venue', () => {
    const now = Date.now();
    const t = (id: string, lastUsd: number, extra: Partial<Ticker> = {}): Ticker => ({
      exchangeId: id,
      fiat: 'ARS',
      last: lastUsd * 1440,
      lastUsd,
      volumeUsd: 50_000,
      spreadPct: 0.3,
      depthUpUsd: 50_000,
      depthDownUsd: 50_000,
      isStale: false,
      isAnomaly: false,
      lastTradedAt: now - 60_000,
      ...extra,
    });
    const r = computePremium(
      [t('a', 1.03), t('b', 1.045), t('c', 1.2, { isStale: true }), t('d', 1.3, { volumeUsd: 5 })],
      1,
      now,
      { solPriceUsd: 150 },
    )!;
    expect(r.venues).toBe(2);
    expect(r.best?.exchangeId).toBe('b');
  });
  it('drops venues with impossible spreads or books too thin for the trade', () => {
    const now = Date.now();
    const t = (id: string, lastUsd: number, extra: Partial<Ticker> = {}): Ticker => ({
      exchangeId: id,
      fiat: 'X',
      last: lastUsd,
      lastUsd,
      volumeUsd: 50_000,
      spreadPct: 0.3,
      depthUpUsd: 50_000,
      depthDownUsd: 50_000,
      isStale: false,
      isAnomaly: false,
      lastTradedAt: now - 60_000,
      ...extra,
    });
    // CoinDCX INR on 11 Dec 2026: spread -800% and $20 of depth turned into +$7,132 "net".
    const r = computePremium(
      [t('coindcx', 1.093, { spreadPct: -800, depthDownUsd: 20 }), t('koinpark', 1.085), t('koinbx', 1.083)],
      1,
      now,
      { solPriceUsd: 150 },
    )!;
    expect(r.venues).toBe(2);
    expect(r.best?.exchangeId).toBe('koinpark');
    expect(r.best!.costs.net).toBeLessThan(100);
  });
  it('drops a venue far from the others in the same currency', () => {
    const now = Date.now();
    const t = (id: string, lastUsd: number, extra: Partial<Ticker> = {}): Ticker => ({
      exchangeId: id,
      fiat: 'X',
      last: lastUsd,
      lastUsd,
      volumeUsd: 50_000,
      spreadPct: 0.3,
      depthUpUsd: 50_000,
      depthDownUsd: 50_000,
      isStale: false,
      isAnomaly: false,
      lastTradedAt: now - 60_000,
      ...extra,
    });
    // Bitget EUR 1.6% above 13 venues at ~0% gave +$11.69 on a 0.0% premium.
    const r = computePremium(
      [t('bitget', 1.016), t('kraken', 1.0), t('okx', 1.0003), t('bybit', 0.9998)],
      1,
      now,
      { solPriceUsd: 150 },
    )!;
    expect(r.venues).toBe(3);
    expect(r.best?.exchangeId).not.toBe('bitget');
  });
  it('maps premiums to map states', () => {
    expect(mapState(0.001)).toBe('neutral');
    expect(mapState(0.005)).toBe('thrust1');
    expect(mapState(0.02)).toBe('thrust2');
    expect(mapState(0.05)).toBe('thrust3');
    expect(mapState(-0.01)).toBe('normal');
  });
});

describe('rift state machine', () => {
  const run = (nets: number[]) => {
    let s: RiftState = initialRift();
    const events: string[] = [];
    nets.forEach((n, i) => {
      const r = stepRift(s, n, i * 300_000);
      s = r.state;
      if (r.event) events.push(r.event.type);
    });
    return { s, events };
  };
  it('opens after three snapshots at $10 or more', () => {
    expect(run([12, 12]).s.open).toBe(false);
    const r = run([12, 11, 15]);
    expect(r.s.open).toBe(true);
    expect(r.s.openedAt).toBe(0);
    expect(r.events).toEqual(['opened']);
  });
  it('needs the three in a row', () => expect(run([12, 4, 12, 12]).s.open).toBe(false));
  it('closes after three under $5 and tracks peak and mean', () => {
    const r = run([12, 12, 12, 30, 4, 4, 6, 4, 4, 4]);
    expect(r.events).toEqual([
      'opened',
      'updated',
      'updated',
      'updated',
      'updated',
      'updated',
      'updated',
      'closed',
    ]);
    const mid = run([12, 12, 12, 30]);
    expect(mid.s.peakNet).toBe(30);
    expect(mid.s.sumNet / mid.s.snapshots).toBe(21);
  });
  it('labels a day-long rift persistent', () => {
    expect(isPersistent(0, 23 * 3600_000)).toBe(false);
    expect(isPersistent(0, 24 * 3600_000)).toBe(true);
  });
});

describe('intervals', () => {
  it('matches the brief margins', () => {
    expect(normalInterval(5000, 10_000).margin * 100).toBeCloseTo(0.98, 1);
    expect(normalInterval(500, 1000).margin * 100).toBeCloseTo(3.1, 1);
    expect(normalInterval(50, 100).margin * 100).toBeCloseTo(9.8, 1);
  });
  it('uses Wilson for small samples and extreme rates', () => {
    expect(proportionInterval(5, 50).method).toBe('wilson');
    expect(proportionInterval(2, 1000).method).toBe('wilson');
    expect(proportionInterval(500, 1000).method).toBe('normal');
    const w = wilsonInterval(0, 20);
    expect(w.low).toBe(0);
    expect(w.high).toBeGreaterThan(0.1);
  });
  it('computes median and IQR', () => {
    expect(medianIqr([1, 2, 3, 4, 5])).toEqual({ median: 3, q1: 2, q3: 4, n: 5 });
  });
});

describe('receipts', () => {
  it('canonicalizes JSON with sorted keys', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: 'x' } })).toBe(
      '{"a":{"c":"x","d":[2,{"y":2,"z":1}]},"b":1}',
    );
    expect(hashPayload({ a: 1, b: 2 })).toBe(hashPayload({ b: 2, a: 1 }));
  });
  it('builds and parses memos under 160 bytes', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const p = burstPayload({
      id,
      detectedAt: '2026-12-10T17:19:00.000Z',
      theme: 'Goblin Chair',
      magnitude: 5.3456,
      tokenCount: 37,
      distinctCreators: 21,
      originalAddress: 'So11111111111111111111111111111111111111112',
      firstLaunchAt: '2026-12-10T17:10:00.000Z',
    });
    expect(p.scoring.checks[0]!.id).toBe('original_graduates');
    const h = hashPayload(p);
    const m = memoText('burst', id, h);
    expect(Buffer.byteLength(m)).toBeLessThan(160);
    expect(parseMemo(m)).toEqual({ kind: 'burst', id, hash: h });
    expect(
      memoFromLogs([
        'Program MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr invoke [1]',
        `Program log: Memo (len ${m.length}): "${m}"`,
      ]),
    ).toBe(m);
    // The current Memo program logs the length, then the text on its own line (seen on devnet, 11 Dec).
    expect(
      memoFromLogs([
        'Program Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH invoke [1]',
        `Program log: Memo (len ${m.length})`,
        `Program log: ${m}`,
        'Program Memo4c2pN8afCj432Lb7RMVKi9PbQnnW7ewFFaV3oAH success',
      ]),
    ).toBe(m);
    expect(memoFromLogs(['Program log: Memo (len 5)', 'Program log: hello'])).toBeNull();
    const r = riftPayload({
      id,
      openedAt: 'x',
      coin: 'tether',
      fiat: 'ARS',
      rawPremium: 0.0412345678,
      netOn1000: 30.987,
      bestExchange: 'tango',
    });
    expect(r.netOn1000).toBe(30.99);
  });
});

describe('scoring status', () => {
  const det = 1_000_000_000;
  it('is pending with bonding progress, then met or missed', () => {
    const p = burstChecks({
      detectedAt: det,
      now: det + 3600_000,
      graduatedAt: null,
      bondingProgressPct: 67,
      gtTrendingAt: null,
    });
    expect(p.map((c) => c.status)).toEqual(['pending', 'pending']);
    expect(p[0]!.detail).toBe('Pending, 67% filled');
    const later = burstChecks({
      detectedAt: det,
      now: det + 25 * 3600_000,
      graduatedAt: det + 7200_000,
      bondingProgressPct: null,
      gtTrendingAt: null,
    });
    expect(later.map((c) => c.status)).toEqual(['met', 'missed']);
  });
});

describe('credit meter', () => {
  it('doubles intervals over the cap and when credits run short', () => {
    expect(
      slowdownFactor({
        creditsToday: 100,
        dailyCap: 22000,
        remainingMonthly: 400_000,
        dailyRate: 19_000,
        daysLeft: 20,
      }).factor,
    ).toBe(1);
    expect(
      slowdownFactor({
        creditsToday: 23_000,
        dailyCap: 22000,
        remainingMonthly: 400_000,
        dailyRate: 19_000,
        daysLeft: 20,
      }).factor,
    ).toBe(2);
    expect(
      slowdownFactor({
        creditsToday: 23_000,
        dailyCap: 22000,
        remainingMonthly: 100_000,
        dailyRate: 19_000,
        daysLeft: 20,
      }).factor,
    ).toBe(4);
  });
});

describe('format and flags', () => {
  it('uses a real minus sign', () => {
    expect(formatPct(-0.054)).toBe('−5.4%');
    expect(formatUsd(-0, { sign: true })).toBe('$0.00');
    expect(formatUsd(-0.001, { sign: true })).toBe('$0.00');
    expect(formatUsd(-1.5, { sign: true })).toBe('−$1.50');
    expect(formatUsd(-3.5)).toBe('−$3.50');
    expect(formatUsd(30.99, { sign: true })).toBe('+$30.99');
  });
  it('keeps the larger burst label when flags crowd', () => {
    const f = placeFlags([
      { x: 0, magnitude: 3, label: 'a' },
      { x: 30, magnitude: 5, label: 'b' },
      { x: 200, magnitude: 4, label: 'c' },
    ]);
    expect(f.map((x) => x.showLabel)).toEqual([false, true, true]);
  });
});

describe('review fixes', () => {
  it('judges the creator ratio on known creators while info is incomplete', async () => {
    const { applyGate } = await import('./gate.js');
    // 300 tokens, info for 60 so far, 40 distinct creators: 40/60 passes; 40/300 would not.
    expect(
      applyGate({ inBurstNow: true, tokens: 300, distinctCreators: 40, creatorsKnown: 60, magnitude: 5 })
        .pass,
    ).toBe(true);
    expect(
      applyGate({ inBurstNow: true, tokens: 300, distinctCreators: 40, creatorsKnown: 300, magnitude: 5 })
        .pass,
    ).toBe(false);
  });
  it('closes a rift after three rounds with no data', async () => {
    const { initialRift, stepRift, missRift } = await import('./rifts.js');
    let s = initialRift();
    for (let i = 0; i < 3; i++) s = stepRift(s, 20, i).state;
    expect(s.open).toBe(true);
    s = missRift(s, 4).state;
    s = missRift(s, 5).state;
    const r = missRift(s, 6);
    expect(r.event?.type).toBe('closed');
    expect(missRift({ ...initialRift(), above: 2, pendingSince: 1 }, 7).state.above).toBe(0);
  });
});
