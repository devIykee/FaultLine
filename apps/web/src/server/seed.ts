/**
 * Fixture mode seed (B15). Builds a believable day of data relative to "now": launches and 10-second bins,
 * three live bursts plus a history of scored bursts, and 24 hours of Street Rate snapshots.
 * Prices anchor on the recorded CoinGecko responses in fixtures/recorded where those cover a currency
 * (KRW, BRL, EUR on real exchanges); the other currencies use made-up exchange names, as the mockups do.
 * Street Rate rows are produced by the real engines (computePremium, stepRift, riftPayload), so the
 * numbers on the pages are consistent with each other.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  burstPayload,
  computePremium,
  hashPayload,
  initialRift,
  isPersistent,
  meanNet,
  memoText,
  type RiftState,
  riftPayload,
  stepRift,
  type Ticker,
} from '@faultline/core';
import { type Db, t } from '@faultline/db';

const MIN = 60_000;
const HOUR = 60 * MIN;
const BIN = 10_000;

function prng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = prng(20261210);
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const addr = (len = 44) => Array.from({ length: len }, () => B58[Math.floor(rand() * 58)]).join('');
const uuid = () => {
  const h = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16)).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const poisson = (lambda: number) => {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand();
  } while (p > L);
  return k - 1;
};
const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());

async function chunked<T>(rows: T[], size: number, fn: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

interface BurstSpec {
  label: string;
  words: string[];
  symbols: string[];
  detectedAgoMin: number;
  windowMin: number;
  tokens: number;
  creators: number;
  magnitude: number;
  detectLagSec: number;
  ended: boolean;
  origChange: number;
  copyChange: number;
  gtTrendAfterMin: number | null;
}

const LIVE_BURSTS: BurstSpec[] = [
  {
    label: 'Goblin Chair',
    words: [
      'Goblin Chair',
      'GoblinChair',
      'Goblin Chair Official',
      'Chair Goblin',
      'Baby Goblin Chair',
      'The Goblin Chair',
    ],
    symbols: ['GOBCHAIR', 'GOBLINCHAIR', 'GCHAIR', 'CHAIRGOBLIN', 'GOBCHAIR2', 'BABYGOB'],
    detectedAgoMin: 12,
    windowMin: 9,
    tokens: 37,
    creators: 21,
    magnitude: 5.3,
    detectLagSec: 101,
    ended: false,
    origChange: 1.82,
    copyChange: -0.54,
    gtTrendAfterMin: null,
  },
  {
    label: 'Tiny Frog Wizard',
    words: ['Tiny Frog Wizard', 'TinyFrogWizard', 'Frog Wizard Tiny', 'Tiny Frog Wizard CTO'],
    symbols: ['TFWIZ', 'TINYFROG', 'FROGWIZ', 'TFW'],
    detectedAgoMin: 31,
    windowMin: 6,
    tokens: 18,
    creators: 12,
    magnitude: 4.4,
    detectLagSec: 84,
    ended: false,
    origChange: 0.41,
    copyChange: -0.38,
    gtTrendAfterMin: 19,
  },
  {
    label: 'Moon Cat President',
    words: ['Moon Cat President', 'MoonCatPresident', 'President Moon Cat', 'Moon Cat Pres'],
    symbols: ['MCPRES', 'MOONCAT', 'PRESCAT', 'MCP'],
    detectedAgoMin: 52,
    windowMin: 7,
    tokens: 14,
    creators: 9,
    magnitude: 3.6,
    detectLagSec: 132,
    ended: true,
    origChange: -0.22,
    copyChange: -0.61,
    gtTrendAfterMin: null,
  },
];

const HISTORY_THEMES = [
  'Sad Pepe Banker',
  'Dog In Hat',
  'Retard Cat',
  'Hawk Tuah Bear',
  'Trump Kitten',
  'Chill Guy Duck',
  'Doge Lawyer',
  'Pnut Squirrel',
  'Fartcoin Baby',
  'Grumpy Toad',
  'Giga Penguin',
  'Moo Deng Hippo',
  'Elon Frog',
  'Sigma Cat',
  'Based Bonk',
  'Wif Hat Dog',
  'Mew Cat',
  'Popcat Party',
  'Michi Cat',
  'Goat Prophet',
  'Ai Agent Pig',
  'Bitcoin Bear',
  'Lofi Cat',
  'Useless Coin',
];

export async function seedFixtures(db: Db, now = Date.now()): Promise<void> {
  const nowBin = Math.floor(now / BIN) * BIN;

  // ---- Background launches: 10-second bins for the last 24 hours, about 27 a minute with a daily swell.
  const binRows: (typeof t.launchBins.$inferInsert)[] = [];
  const counts = new Map<number, number>();
  for (let b = nowBin - 24 * HOUR; b <= nowBin; b += BIN) {
    const hour = new Date(b).getUTCHours();
    const swell = 0.75 + 0.35 * Math.sin(((hour - 9) / 24) * 2 * Math.PI);
    const n = poisson(4.5 * swell);
    counts.set(b, n);
  }

  // ---- Live bursts.
  const liveBurstIds: string[] = [];
  const launches: (typeof t.launches.$inferInsert)[] = [];
  const marketsRows: (typeof t.burstMarkets.$inferInsert)[] = [];
  const snaps: (typeof t.poolSnapshots.$inferInsert)[] = [];
  const kvRows: (typeof t.kv.$inferInsert)[] = [];
  const burstRows: (typeof t.bursts.$inferInsert)[] = [];
  const receiptRows: (typeof t.receipts.$inferInsert)[] = [];
  const feedRows: (typeof t.feedEvents.$inferInsert)[] = [];
  const themeRows: (typeof t.themes.$inferInsert)[] = [];

  for (const spec of LIVE_BURSTS) {
    const id = uuid();
    liveBurstIds.push(id);
    const themeId = `t_${spec.label.toLowerCase().replace(/\s+/g, '_')}`;
    const detectedAt = now - spec.detectedAgoMin * MIN;
    const firstAt = detectedAt - spec.detectLagSec * 1000;
    const creators = Array.from({ length: spec.creators }, () => addr());
    const members: {
      address: string;
      pool: string;
      symbol: string;
      name: string;
      at: number;
      creator: string;
    }[] = [];
    for (let i = 0; i < spec.tokens; i++) {
      // The first launch opens the burst; the rest spread over the window, front-loaded.
      const at = i === 0 ? firstAt : firstAt + Math.floor(spec.windowMin * MIN * rand() ** 1.6);
      const v = i < spec.symbols.length ? i : Math.floor(rand() * spec.symbols.length);
      const symbol =
        i < spec.symbols.length ? spec.symbols[v]! : `${spec.symbols[v]}${Math.floor(rand() * 90 + 10)}`;
      members.push({
        address: `${addr(40)}pump`,
        pool: addr(),
        symbol,
        name: spec.words[v % spec.words.length]!,
        at,
        creator: i === 0 ? creators[0]! : creators[i % spec.creators]!,
      });
    }
    members.sort((a, b) => a.at - b.at);
    const orig = members[0]!;
    for (const m of members) {
      const b = Math.floor(m.at / BIN) * BIN;
      counts.set(b, (counts.get(b) ?? 0) + 1);
      const isOrig = m === orig;
      launches.push({
        tokenAddress: m.address,
        eventType: 'launchpad_new',
        name: m.name,
        symbol: m.symbol,
        poolAddress: m.pool,
        createdAt: new Date(m.at),
        receivedAt: new Date(m.at + 2000),
        source: 'g4',
        themeId,
        developerAddress: m.creator,
        devHoldingPct: isOrig ? 6.1 : Math.round(rand() * 2000) / 100,
        isHoneypot: 'false',
        mintAuthority: null,
        freezeAuthority: null,
        gtScore: isOrig ? 41 : Math.round(rand() * 40),
        holdersCount: isOrig ? 1906 : Math.round(rand() * 300),
        top10Pct: isOrig ? 54 : Math.round(30 + rand() * 50),
        dex: 'pump-fun',
        infoFetchedAt: new Date(detectedAt + 30_000),
        namesFetchedAt: new Date(m.at + 5000),
      });
      const priceAt = isOrig ? 0.00011 : 0.000004 + rand() * 0.00002;
      const change = isOrig ? spec.origChange : Math.max(-0.95, spec.copyChange + gauss() * 0.15);
      const reserve = isOrig ? 84_210 : Math.round(400 + rand() ** 3 * 10_000);
      const buyers = isOrig ? 1284 : Math.round(rand() ** 2 * 220);
      marketsRows.push({
        burstId: id,
        tokenAddress: m.address,
        poolAddress: m.pool,
        dex: 'pump-fun',
        role: isOrig ? 'original' : 'copycat',
        isBondingCurve: true,
        symbol: m.symbol,
        name: m.name,
        priceAtDetection: priceAt,
        addedAt: new Date(detectedAt),
      });
      // Snapshots every 2 minutes since detection, so "original against copycats" has a line to draw.
      for (let at = detectedAt + 2 * MIN; at < now - 2 * MIN; at += 2 * MIN) {
        const f = (at - detectedAt) / (now - detectedAt);
        snaps.push({
          poolAddress: m.pool,
          takenAt: new Date(at),
          priceUsd: priceAt * (1 + change * Math.sqrt(f) + gauss() * 0.04 * f),
          reserveUsd: reserve * (0.5 + f / 2),
        });
      }
      snaps.push({
        poolAddress: m.pool,
        takenAt: new Date(now - MIN),
        priceUsd: priceAt * (1 + change),
        reserveUsd: reserve,
        fdvUsd: priceAt * (1 + change) * 1e9,
        priceChange: { m5: gauss() * 5, h1: change * 70, h24: change * 100 },
        transactions: {
          h1: {
            buys: buyers * 2,
            sells: Math.round(buyers * 1.1),
            buyers,
            sellers: isOrig ? 611 : Math.round(buyers * (0.8 + rand())),
          },
        },
        volumeUsd: { h1: reserve * 4, h24: isOrig ? 1_210_000 : reserve * 6 },
        launchpad: {
          graduationPct: isOrig ? 67 : Math.round(rand() * 30),
          completed: false,
          completedAt: null,
          destinationPool: null,
        },
      });
      if (isOrig) {
        // Price since launch in 15-second candles, ending at the snapshot price.
        const end = priceAt * (1 + change);
        const candles: number[][] = [];
        let p = priceAt * 0.35;
        for (let at = Math.floor(m.at / 15_000) * 15_000; at <= now; at += 15_000) {
          const target = at < detectedAt ? priceAt : end;
          const pull = at < detectedAt ? 0.06 : 0.03;
          const o = p;
          p = Math.max(1e-8, p + (target - p) * pull + p * gauss() * 0.03);
          const v = Math.round((at < detectedAt + 10 * MIN ? 2200 : 900) * (0.4 + rand()));
          candles.push([
            at,
            o,
            Math.max(o, p) * (1 + rand() * 0.01),
            Math.min(o, p) * (1 - rand() * 0.01),
            p,
            v,
          ]);
        }
        candles[candles.length - 1]![4] = end;
        kvRows.push({ key: `ohlcv:${m.pool}`, value: candles, updatedAt: new Date(now) });
      }
    }
    const payload = burstPayload({
      id,
      detectedAt: new Date(detectedAt).toISOString(),
      theme: spec.label,
      magnitude: spec.magnitude,
      tokenCount: spec.tokens,
      distinctCreators: spec.creators,
      originalAddress: orig.address,
      firstLaunchAt: new Date(firstAt).toISOString(),
    });
    const hash = hashPayload(payload);
    burstRows.push({
      id,
      themeId,
      label: spec.label,
      startedAt: new Date(firstAt),
      detectedAt: new Date(detectedAt),
      endedAt: spec.ended ? new Date(firstAt + (spec.windowMin + 10) * MIN) : null,
      status: spec.ended ? 'ended' : 'active',
      magnitude: spec.magnitude,
      tokenCount: spec.tokens,
      distinctCreators: spec.creators,
      creatorsKnown: spec.tokens,
      originalAddress: orig.address,
      gtTrendingAt: spec.gtTrendAfterMin != null ? new Date(detectedAt + spec.gtTrendAfterMin * MIN) : null,
      payload,
      payloadHash: hash,
      receiptId: id,
    });
    receiptRows.push(sampleReceipt(id, 'burst', hash, detectedAt));
    feedRows.push({
      kind: 'burst_detected',
      refId: id,
      createdAt: new Date(detectedAt),
      payload: { label: spec.label, magnitude: spec.magnitude, tokens: spec.tokens, creators: spec.creators },
    });
    themeRows.push({
      id: themeId,
      label: spec.label,
      keyWords: spec.label.toLowerCase().split(' '),
      joinedKey: spec.label.toLowerCase().replace(/\s+/g, ''),
      firstSeenAt: new Date(firstAt),
      lastSeenAt: new Date(members[members.length - 1]!.at),
      memberCount: spec.tokens,
      representatives: [],
    });
  }

  for (const [b, n] of counts)
    binRows.push({
      binStart: new Date(b),
      total: n,
      launchpadNew: Math.round(n * 0.93),
      dexNew: n - Math.round(n * 0.93),
      graduated: rand() < 0.02 ? 1 : 0,
    });

  // ---- Scored history: bursts over the last 3 days with outcomes, for the track record.
  const history = 46;
  for (let i = 0; i < history; i++) {
    const id = uuid();
    const detectedAt = now - (8 + rand() * 64) * HOUR;
    const label = HISTORY_THEMES[i % HISTORY_THEMES.length]!;
    const mag = Math.round((3 + rand() ** 2 * 2.6) * 10) / 10;
    const tokens = Math.round(8 + rand() * 30);
    const creators = Math.max(4, Math.round(tokens * (0.4 + rand() * 0.4)));
    const original = `${addr(40)}pump`;
    const trended = rand() < 0.58;
    const graduated = rand() < 0.085;
    const payload = burstPayload({
      id,
      detectedAt: new Date(detectedAt).toISOString(),
      theme: label,
      magnitude: mag,
      tokenCount: tokens,
      distinctCreators: creators,
      originalAddress: original,
      firstLaunchAt: new Date(detectedAt - 120_000).toISOString(),
    });
    const hash = hashPayload(payload);
    burstRows.push({
      id,
      themeId: `h_${i}`,
      label,
      startedAt: new Date(detectedAt - 120_000),
      detectedAt: new Date(detectedAt),
      endedAt: new Date(detectedAt + 25 * MIN),
      status: 'ended',
      magnitude: mag,
      tokenCount: tokens,
      distinctCreators: creators,
      creatorsKnown: tokens,
      originalAddress: original,
      gtTrendingAt: trended ? new Date(detectedAt + (4 + rand() ** 2 * 60) * MIN) : null,
      payload,
      payloadHash: hash,
      receiptId: id,
    });
    receiptRows.push(sampleReceipt(id, 'burst', hash, detectedAt));
    const horizons: [string, number][] = [
      ['6h', 6],
      ['24h', 24],
    ];
    for (const [h, hours] of horizons) {
      if (now - detectedAt < hours * HOUR) continue;
      await db.insert(t.burstOutcomes).values({
        burstId: id,
        horizon: h,
        checkedAt: new Date(detectedAt + hours * HOUR),
        originalGraduated: h === '24h' ? graduated : null,
        themeTrended: trended,
        baseRate: h === '24h' ? 0.0098 + rand() * 0.002 : null,
        baseRateN: h === '24h' ? 38_000 + Math.round(rand() * 2000) : null,
      });
    }
  }

  await chunked(binRows, 1000, (p) => db.insert(t.launchBins).values(p));
  await chunked(launches, 500, (p) => db.insert(t.launches).values(p));
  await db.insert(t.themes).values(themeRows);
  await chunked(burstRows, 200, (p) => db.insert(t.bursts).values(p));
  await chunked(marketsRows, 500, (p) => db.insert(t.burstMarkets).values(p));
  await chunked(snaps, 500, (p) => db.insert(t.poolSnapshots).values(p));
  await db.insert(t.kv).values(kvRows);

  // ---- Street Rate: 24 hours of snapshots every 15 minutes, through the real engines.
  await seedStreetRate(db, now, receiptRows, feedRows);

  await chunked(receiptRows, 200, (p) => db.insert(t.receipts).values(p));
  feedRows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  await chunked(feedRows, 200, (p) => db.insert(t.feedEvents).values(p));
  await db.insert(t.heartbeats).values({
    worker: 'main',
    beatAt: new Date(now),
    status: {
      socket: 'open',
      sample: true,
      g4Messages: 0,
      lastG4At: now,
      credits: { estimated: 0, slowdown: 1 },
      receipts: { queued: 0 },
    },
  });
  await db.insert(t.kv).values({ key: 'fixture_seeded_at', value: now, updatedAt: new Date(now) });
  void liveBurstIds;
}

function sampleReceipt(
  id: string,
  kind: 'burst' | 'rift',
  hash: string,
  at: number,
): typeof t.receipts.$inferInsert {
  return {
    id,
    kind,
    refId: id,
    memo: memoText(kind, id, hash),
    hash,
    cluster: 'sample',
    signature: null,
    status: 'confirmed',
    attempts: 1,
    createdAt: new Date(at),
    confirmedAt: new Date(at + 1800),
  };
}

interface VenueSpec {
  id: string;
  name: string;
  /** Premium offset from the currency's middle, in fraction. */
  offset: number;
  spread: number;
  volume: number;
  depth: number;
}
interface CurrencySpec {
  fiat: string;
  /** Middle premium now and 24 hours ago, in fraction. */
  now: number;
  dayAgo: number;
  /** Optional fixed opening: the premium is low before this many hours ago, then jumps. */
  stepAtHours?: number;
  venues: VenueSpec[];
  persistentDays?: number;
}

function recordedVenues(fiat: string): { premium: number; venues: VenueSpec[] } | null {
  try {
    const dir = join(process.cwd(), '..', '..', 'fixtures', 'recorded');
    const rates = JSON.parse(readFileSync(join(dir, 'exchange_rates.json'), 'utf8')).rates as Record<
      string,
      { value: number }
    >;
    const usd = rates.usd!.value;
    const fx = rates[fiat.toLowerCase()]!.value / usd;
    const venues: VenueSpec[] = [];
    for (const f of ['tickers_tether_p1', 'tickers_tether_p2']) {
      const body = JSON.parse(readFileSync(join(dir, `${f}.json`), 'utf8')) as {
        tickers: {
          base: string;
          target: string;
          last: number;
          market: { name: string; identifier: string };
          converted_volume: { usd: number };
          bid_ask_spread_percentage: number | null;
          cost_to_move_down_usd?: number;
        }[];
      };
      for (const tk of body.tickers) {
        if (tk.base !== 'USDT' || tk.target !== fiat) continue;
        venues.push({
          id: tk.market.identifier,
          name: tk.market.name,
          offset: tk.last / fx - 1,
          spread: tk.bid_ask_spread_percentage ?? 0.1,
          volume: tk.converted_volume.usd,
          depth: tk.cost_to_move_down_usd ?? tk.converted_volume.usd / 40,
        });
      }
    }
    if (!venues.length) return null;
    const mid =
      venues.reduce((s, v) => s + v.offset * v.volume, 0) / venues.reduce((s, v) => s + v.volume, 0);
    for (const v of venues) v.offset -= mid;
    return { premium: mid, venues };
  } catch {
    return null;
  }
}

const made = (
  id: string,
  name: string,
  offset: number,
  spread: number,
  volume: number,
  depth: number,
): VenueSpec => ({ id, name, offset, spread, volume, depth });

function currencySpecs(): CurrencySpec[] {
  const krw = recordedVenues('KRW');
  const brl = recordedVenues('BRL');
  const eur = recordedVenues('EUR');
  const list: CurrencySpec[] = [
    {
      fiat: 'ARS',
      now: 0.041,
      dayAgo: 0.012,
      stepAtHours: 3.2,
      venues: [
        made('tango-exchange', 'Tango Exchange', 0.001, 0.6, 3_800_000, 42_000),
        made('pampa-trade', 'Pampa Trade', 0, 0.9, 1_900_000, 18_500),
        made('austral-x', 'Austral X', -0.005, 0.8, 1_100_000, 11_200),
        made('plata-spot', 'Plata Spot', -0.001, 1.4, 640_000, 6_300),
      ],
    },
    {
      fiat: 'VES',
      now: 0.068,
      dayAgo: 0.064,
      persistentDays: 4,
      venues: [
        made('caribe-coin', 'Caribe Coin', 0.002, 1.8, 900_000, 9_000),
        made('orinoco-x', 'Orinoco X', -0.003, 2.2, 420_000, 4_100),
      ],
    },
    {
      fiat: 'NGN',
      now: 0.027,
      dayAgo: 0.021,
      stepAtHours: 9,
      venues: [
        made('lagoon-exchange', 'Lagoon Exchange', 0.002, 0.7, 2_600_000, 24_000),
        made('savanna-trade', 'Savanna Trade', -0.002, 2.6, 1_200_000, 12_000),
        made('niger-spot', 'Niger Spot', 0, 1.3, 510_000, 3_200),
      ],
    },
    {
      fiat: 'EGP',
      now: 0.033,
      dayAgo: 0.03,
      stepAtHours: 14,
      venues: [
        made('nile-spot', 'Nile Spot', 0.001, 0.9, 700_000, 7_400),
        made('pharos-trade', 'Pharos Trade', -0.002, 1.2, 380_000, 3_900),
      ],
    },
    {
      fiat: 'TRY',
      now: 0.019,
      dayAgo: 0.016,
      venues: [
        made('bosphorus-x', 'Bosphorus X', 0.001, 0.4, 5_200_000, 60_000),
        made('anatolia-trade', 'Anatolia Trade', -0.001, 0.5, 2_100_000, 21_000),
      ],
    },
    {
      fiat: 'PKR',
      now: 0.024,
      dayAgo: 0.011,
      stepAtHours: 5.5,
      venues: [
        made('indus-spot', 'Indus Spot', 0.001, 0.8, 640_000, 6_100),
        made('karakoram-x', 'Karakoram X', -0.002, 1.0, 300_000, 3_000),
      ],
    },
    {
      fiat: 'KRW',
      now: krw?.premium ?? 0.022,
      dayAgo: (krw?.premium ?? 0.022) - 0.006,
      stepAtHours: 7,
      venues: krw?.venues ?? [made('han-river', 'Han River Exchange', 0, 0.1, 50_000_000, 900_000)],
    },
    {
      fiat: 'BRL',
      now: brl?.premium ?? 0.0045,
      dayAgo: 0.003,
      venues: brl?.venues ?? [made('ipanema-x', 'Ipanema X', 0, 0.1, 40_000_000, 500_000)],
    },
    {
      fiat: 'JPY',
      now: -0.003,
      dayAgo: -0.002,
      venues: [made('sakura-exchange', 'Sakura Exchange', 0, 0.2, 9_000_000, 120_000)],
    },
    {
      fiat: 'EUR',
      now: eur?.premium ?? -0.0003,
      dayAgo: -0.0002,
      venues: eur?.venues ?? [made('euro-spot', 'Euro Spot', 0, 0.05, 50_000_000, 800_000)],
    },
    {
      fiat: 'GBP',
      now: 0.0011,
      dayAgo: 0.0008,
      venues: [made('thames-x', 'Thames X', 0, 0.2, 3_000_000, 40_000)],
    },
    {
      fiat: 'UAH',
      now: 0.009,
      dayAgo: 0.008,
      venues: [made('dnipro-trade', 'Dnipro Trade', 0, 0.5, 2_200_000, 20_000)],
    },
    {
      fiat: 'ZAR',
      now: 0.004,
      dayAgo: 0.005,
      venues: [made('cape-exchange', 'Cape Exchange', 0, 0.4, 1_500_000, 16_000)],
    },
    {
      fiat: 'INR',
      now: 0.031,
      dayAgo: 0.029,
      stepAtHours: 20,
      venues: [
        made('ganga-x', 'Ganga X', 0.001, 0.6, 4_100_000, 38_000),
        made('deccan-trade', 'Deccan Trade', -0.001, 0.9, 1_400_000, 14_000),
        // The live CoinDCX quote of 11 Dec 2026: an 800% spread and $21 of depth. Always excluded.
        made('coindcx-sample', 'CoinDCX', 0.064, 800, 900_000, 21),
      ],
    },
    {
      fiat: 'MXN',
      now: -0.004,
      dayAgo: -0.003,
      venues: [made('azteca-spot', 'Azteca Spot', 0, 0.3, 1_800_000, 22_000)],
    },
  ];
  return list;
}

async function seedStreetRate(
  db: Db,
  now: number,
  receiptRows: (typeof t.receipts.$inferInsert)[],
  feedRows: (typeof t.feedEvents.$inferInsert)[],
) {
  const step = 15 * MIN;
  const start = now - 24 * HOUR;
  const specs = currencySpecs();
  const fxBase: Record<string, number> = {
    ARS: 1451.4,
    VES: 62.1,
    NGN: 1540,
    EGP: 49.3,
    TRY: 38.9,
    PKR: 281,
    KRW: 1462,
    BRL: 5.43,
    JPY: 154.2,
    EUR: 0.861,
    GBP: 0.752,
    UAH: 41.6,
    ZAR: 17.4,
    INR: 88.4,
    MXN: 18.3,
  };
  const global = { tether: 1.0, 'usd-coin': 0.9999, bitcoin: 91_240, solana: 141.3 };
  const universe: (typeof t.marketUniverse.$inferInsert)[] = [];
  for (const s of specs)
    for (const v of s.venues)
      universe.push({
        coinId: 'tether',
        exchangeId: v.id,
        exchangeName: v.name,
        fiat: s.fiat,
        volumeUsd24h: v.volume,
        tradeUrl: null,
        discoveredAt: new Date(start),
        active: true,
      });
  await db.insert(t.marketUniverse).values(universe);

  const tickers: (typeof t.tickerSnapshots.$inferInsert)[] = [];
  const premiums: (typeof t.premiumSnapshots.$inferInsert)[] = [];
  const rifts = new Map<string, typeof t.rifts.$inferInsert>();
  const riftRows: (typeof t.rifts.$inferInsert)[] = [];
  const watch = new Map<string, RiftState>();

  for (let at = start; at <= now; at += step) {
    const frac = (at - start) / (now - start);
    // Global prices for the other coins, so the coin switch has data and SOL's price feeds network fees.
    for (const [coinId, g] of Object.entries(global))
      premiums.push({
        takenAt: new Date(at),
        coinId,
        fiat: 'USD',
        globalUsd: g * (1 + gauss() * 0.002),
        localUsd: g,
        rawPremium: 0,
        venues: 0,
        volumeUsd: 0,
        fxRef: 1,
      });
    for (const s of specs) {
      const hoursAgo = (now - at) / HOUR;
      let mid = s.dayAgo + (s.now - s.dayAgo) * frac;
      if (s.stepAtHours != null && hoursAgo > s.stepAtHours) mid = Math.min(mid, 0.006 + gauss() * 0.001);
      mid += gauss() * 0.0012;
      if (at === now || now - at < step) mid = s.now;
      const fx = fxBase[s.fiat] ?? 1;
      const list: Ticker[] = s.venues.map((v) => {
        const p = mid + v.offset + (at === now ? 0 : gauss() * 0.0006);
        const lastUsd = global.tether * (1 + p);
        return {
          exchangeId: v.id,
          exchangeName: v.name,
          fiat: s.fiat,
          last: lastUsd * fx,
          lastUsd,
          volumeUsd: v.volume * (0.8 + rand() * 0.4),
          spreadPct: v.spread,
          depthUpUsd: v.depth,
          depthDownUsd: v.depth,
          isStale: false,
          isAnomaly: false,
          lastTradedAt: at - 60_000,
        };
      });
      for (const tk of list)
        tickers.push({
          takenAt: new Date(at),
          coinId: 'tether',
          exchangeId: tk.exchangeId,
          fiat: s.fiat,
          last: tk.last,
          lastUsd: tk.lastUsd,
          convertedLastUsd: tk.lastUsd,
          volumeUsd: tk.volumeUsd,
          spreadPct: tk.spreadPct,
          depthUpUsd: tk.depthUpUsd,
          depthDownUsd: tk.depthDownUsd,
          isStale: false,
          isAnomaly: false,
          lastTradedAt: new Date(tk.lastTradedAt!),
        });
      const p = computePremium(list, global.tether, at, { solPriceUsd: global.solana });
      if (!p) continue;
      const best = p.perVenue[0]!;
      premiums.push({
        takenAt: new Date(at),
        coinId: 'tether',
        fiat: s.fiat,
        globalUsd: global.tether,
        localUsd: p.localUsd,
        rawPremium: p.rawPremium,
        bestExchangeId: best.ticker.exchangeId,
        bestRawPremium: best.rawPremium,
        netOn1000: best.costs.net,
        costs: best.costs,
        fxRef: fx,
        venues: p.venues,
        volumeUsd: p.volumeUsd,
        depthUsd: best.ticker.depthDownUsd,
      });
      // Rift lifecycle, the same state machine the worker runs.
      const key = s.fiat;
      let state = watch.get(key) ?? initialRift();
      if (s.persistentDays && at === start) {
        // A rift that opened days before the seeded window.
        const openedAt = now - s.persistentDays * 24 * HOUR;
        state = {
          ...initialRift(),
          open: true,
          openedAt,
          peakNet: best.costs.net,
          sumNet: best.costs.net * 300,
          snapshots: 300,
        };
        const id = uuid();
        const payload = riftPayload({
          id,
          openedAt: new Date(openedAt).toISOString(),
          coin: 'tether',
          fiat: s.fiat,
          rawPremium: s.dayAgo - 0.004,
          netOn1000: best.costs.net - 4,
          bestExchange: best.ticker.exchangeId,
        });
        const hash = hashPayload(payload);
        const row = {
          id,
          coinId: 'tether',
          fiat: s.fiat,
          openedAt: new Date(openedAt),
          closedAt: null,
          openRawPremium: payload.rawPremium,
          openNet: payload.netOn1000,
          peakNet: state.peakNet,
          meanNet: meanNet(state),
          snapshots: state.snapshots,
          persistent: true,
          state,
          payload,
          payloadHash: hash,
          receiptId: id,
        };
        rifts.set(key, row);
        riftRows.push(row);
        receiptRows.push(sampleReceipt(id, 'rift', hash, openedAt));
      }
      const { state: next, event } = stepRift(state, best.costs.net, at);
      watch.set(key, next);
      if (event?.type === 'opened') {
        const id = uuid();
        const payload = riftPayload({
          id,
          openedAt: new Date(event.at).toISOString(),
          coin: 'tether',
          fiat: s.fiat,
          rawPremium: best.rawPremium,
          netOn1000: best.costs.net,
          bestExchange: best.ticker.exchangeId,
        });
        const hash = hashPayload(payload);
        const row = {
          id,
          coinId: 'tether',
          fiat: s.fiat,
          openedAt: new Date(event.at),
          closedAt: null as Date | null,
          openRawPremium: best.rawPremium,
          openNet: best.costs.net,
          peakNet: next.peakNet,
          meanNet: meanNet(next),
          snapshots: next.snapshots,
          persistent: false,
          state: next,
          payload,
          payloadHash: hash,
          receiptId: id,
        };
        rifts.set(key, row);
        riftRows.push(row);
        receiptRows.push(sampleReceipt(id, 'rift', hash, event.at));
        feedRows.push({
          kind: 'rift_opened',
          refId: id,
          createdAt: new Date(event.at),
          payload: {
            coin: 'tether',
            fiat: s.fiat,
            rawPremium: best.rawPremium,
            net: best.costs.net,
            bestExchange: best.ticker.exchangeId,
          },
        });
      } else if (event?.type === 'closed') {
        const r = rifts.get(key);
        if (r) {
          r.closedAt = new Date(at);
          rifts.delete(key);
          feedRows.push({
            kind: 'rift_closed',
            refId: r.id,
            createdAt: new Date(at),
            payload: { coin: 'tether', fiat: s.fiat },
          });
        }
      } else if (event?.type === 'updated') {
        const r = rifts.get(key);
        if (r) {
          r.peakNet = next.peakNet;
          r.meanNet = meanNet(next);
          r.snapshots = next.snapshots;
          r.state = next;
          r.persistent = isPersistent(r.openedAt.getTime(), at);
        }
      }
    }
  }
  for (const [fiat, state] of watch)
    await db.insert(t.riftWatch).values({ coinId: 'tether', fiat, state, updatedAt: new Date(now) });
  await chunked(tickers, 1000, (p) => db.insert(t.tickerSnapshots).values(p));
  await chunked(premiums, 1000, (p) => db.insert(t.premiumSnapshots).values(p));
  await chunked(riftRows, 200, (p) => db.insert(t.rifts).values(p));
}
