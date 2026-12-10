import {
  bigint,
  bigserial,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const launches = pgTable(
  'launches',
  {
    tokenAddress: text('token_address').primaryKey(),
    eventType: text('event_type').notNull(),
    name: text('name'),
    symbol: text('symbol'),
    poolAddress: text('pool_address'),
    createdAt: ts('created_at').notNull(),
    receivedAt: ts('received_at').notNull(),
    source: text('source').notNull(),
    themeId: text('theme_id'),
    graduatedAt: ts('graduated_at'),
    graduatedPool: text('graduated_pool'),
    developerAddress: text('developer_address'),
    devHoldingPct: doublePrecision('dev_holding_pct'),
    isHoneypot: text('is_honeypot'),
    mintAuthority: text('mint_authority'),
    freezeAuthority: text('freeze_authority'),
    gtScore: doublePrecision('gt_score'),
    holdersCount: integer('holders_count'),
    top10Pct: doublePrecision('top10_pct'),
    dex: text('dex'),
    infoFetchedAt: ts('info_fetched_at'),
    namesFetchedAt: ts('names_fetched_at'),
  },
  (t) => [
    index('launches_created_idx').on(t.createdAt),
    index('launches_theme_idx').on(t.themeId, t.createdAt),
    index('launches_noname_idx').on(t.namesFetchedAt),
  ],
);

export const launchBins = pgTable('launch_bins', {
  binStart: ts('bin_start').primaryKey(),
  total: integer('total').notNull().default(0),
  launchpadNew: integer('launchpad_new').notNull().default(0),
  dexNew: integer('dex_new').notNull().default(0),
  graduated: integer('graduated').notNull().default(0),
});

export const themes = pgTable(
  'themes',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    keyWords: text('key_words').array().notNull(),
    joinedKey: text('joined_key').notNull(),
    firstSeenAt: ts('first_seen_at').notNull(),
    lastSeenAt: ts('last_seen_at').notNull(),
    memberCount: integer('member_count').notNull().default(0),
    representatives: jsonb('representatives').notNull(),
  },
  (t) => [index('themes_last_seen_idx').on(t.lastSeenAt)],
);

export const bursts = pgTable(
  'bursts',
  {
    id: uuid('id').primaryKey(),
    themeId: text('theme_id').notNull(),
    label: text('label').notNull(),
    startedAt: ts('started_at').notNull(),
    detectedAt: ts('detected_at').notNull(),
    endedAt: ts('ended_at'),
    status: text('status').notNull(),
    magnitude: doublePrecision('magnitude').notNull(),
    tokenCount: integer('token_count').notNull(),
    distinctCreators: integer('distinct_creators').notNull(),
    creatorsKnown: integer('creators_known').notNull(),
    originalAddress: text('original_address').notNull(),
    gtTrendingAt: ts('gt_trending_at'),
    cgTrendingAt: ts('cg_trending_at'),
    newsAt: ts('news_at'),
    payload: jsonb('payload').notNull(),
    payloadHash: text('payload_hash').notNull(),
    receiptId: text('receipt_id'),
  },
  (t) => [index('bursts_detected_idx').on(t.detectedAt), index('bursts_theme_idx').on(t.themeId)],
);

export const burstOutcomes = pgTable(
  'burst_outcomes',
  {
    burstId: uuid('burst_id').notNull(),
    horizon: text('horizon').notNull(),
    checkedAt: ts('checked_at').notNull(),
    originalGraduated: boolean('original_graduated'),
    originalPriceUsd: doublePrecision('original_price_usd'),
    originalReserveUsd: doublePrecision('original_reserve_usd'),
    originalVolumeH24: doublePrecision('original_volume_h24'),
    themeTrended: boolean('theme_trended'),
    baseRate: doublePrecision('base_rate'),
    baseRateN: integer('base_rate_n'),
  },
  (t) => [primaryKey({ columns: [t.burstId, t.horizon] })],
);

export const burstMarkets = pgTable(
  'burst_markets',
  {
    burstId: uuid('burst_id').notNull(),
    tokenAddress: text('token_address').notNull(),
    poolAddress: text('pool_address').notNull(),
    dex: text('dex'),
    role: text('role').notNull(),
    isBondingCurve: boolean('is_bonding_curve').notNull().default(false),
    symbol: text('symbol'),
    name: text('name'),
    priceAtDetection: doublePrecision('price_at_detection'),
    addedAt: ts('added_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.burstId, t.poolAddress] }),
    index('burst_markets_pool_idx').on(t.poolAddress),
  ],
);

export const poolSnapshots = pgTable(
  'pool_snapshots',
  {
    poolAddress: text('pool_address').notNull(),
    takenAt: ts('taken_at').notNull(),
    priceUsd: doublePrecision('price_usd'),
    reserveUsd: doublePrecision('reserve_usd'),
    fdvUsd: doublePrecision('fdv_usd'),
    priceChange: jsonb('price_change'),
    transactions: jsonb('transactions'),
    volumeUsd: jsonb('volume_usd'),
    launchpad: jsonb('launchpad'),
  },
  (t) => [primaryKey({ columns: [t.poolAddress, t.takenAt] })],
);

export const marketUniverse = pgTable(
  'market_universe',
  {
    coinId: text('coin_id').notNull(),
    exchangeId: text('exchange_id').notNull(),
    exchangeName: text('exchange_name').notNull(),
    fiat: text('fiat').notNull(),
    volumeUsd24h: doublePrecision('volume_usd_24h').notNull(),
    tradeUrl: text('trade_url'),
    discoveredAt: ts('discovered_at').notNull(),
    active: boolean('active').notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.coinId, t.exchangeId, t.fiat] })],
);

export const tickerSnapshots = pgTable(
  'ticker_snapshots',
  {
    takenAt: ts('taken_at').notNull(),
    coinId: text('coin_id').notNull(),
    exchangeId: text('exchange_id').notNull(),
    fiat: text('fiat').notNull(),
    last: doublePrecision('last').notNull(),
    lastUsd: doublePrecision('last_usd').notNull(),
    convertedLastUsd: doublePrecision('converted_last_usd'),
    volumeUsd: doublePrecision('volume_usd').notNull(),
    spreadPct: doublePrecision('spread_pct'),
    depthUpUsd: doublePrecision('depth_up_usd'),
    depthDownUsd: doublePrecision('depth_down_usd'),
    isStale: boolean('is_stale').notNull(),
    isAnomaly: boolean('is_anomaly').notNull(),
    lastTradedAt: ts('last_traded_at'),
  },
  (t) => [
    primaryKey({ columns: [t.takenAt, t.coinId, t.exchangeId, t.fiat] }),
    index('ticker_snap_lookup_idx').on(t.coinId, t.fiat, t.exchangeId, t.takenAt),
  ],
);

export const premiumSnapshots = pgTable(
  'premium_snapshots',
  {
    takenAt: ts('taken_at').notNull(),
    coinId: text('coin_id').notNull(),
    fiat: text('fiat').notNull(),
    globalUsd: doublePrecision('global_usd').notNull(),
    localUsd: doublePrecision('local_usd').notNull(),
    rawPremium: doublePrecision('raw_premium').notNull(),
    bestExchangeId: text('best_exchange_id'),
    bestRawPremium: doublePrecision('best_raw_premium'),
    netOn1000: doublePrecision('net_on_1000'),
    costs: jsonb('costs'),
    fxRef: doublePrecision('fx_ref'),
    venues: integer('venues').notNull(),
    volumeUsd: doublePrecision('volume_usd').notNull(),
    depthUsd: doublePrecision('depth_usd'),
  },
  (t) => [
    primaryKey({ columns: [t.takenAt, t.coinId, t.fiat] }),
    index('premium_lookup_idx').on(t.coinId, t.fiat, t.takenAt),
  ],
);

export const rifts = pgTable(
  'rifts',
  {
    id: uuid('id').primaryKey(),
    coinId: text('coin_id').notNull(),
    fiat: text('fiat').notNull(),
    openedAt: ts('opened_at').notNull(),
    closedAt: ts('closed_at'),
    openRawPremium: doublePrecision('open_raw_premium'),
    openNet: doublePrecision('open_net'),
    peakNet: doublePrecision('peak_net').notNull(),
    meanNet: doublePrecision('mean_net').notNull(),
    snapshots: integer('snapshots').notNull(),
    persistent: boolean('persistent').notNull().default(false),
    state: jsonb('state').notNull(),
    payload: jsonb('payload').notNull(),
    payloadHash: text('payload_hash').notNull(),
    receiptId: text('receipt_id'),
  },
  (t) => [index('rifts_lookup_idx').on(t.coinId, t.fiat, t.openedAt)],
);

export const riftWatch = pgTable(
  'rift_watch',
  {
    coinId: text('coin_id').notNull(),
    fiat: text('fiat').notNull(),
    state: jsonb('state').notNull(),
    updatedAt: ts('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.coinId, t.fiat] })],
);

export const receipts = pgTable(
  'receipts',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    refId: text('ref_id').notNull(),
    memo: text('memo').notNull(),
    hash: text('hash').notNull(),
    cluster: text('cluster').notNull(),
    signature: text('signature'),
    slot: bigint('slot', { mode: 'number' }),
    status: text('status').notNull(),
    error: text('error'),
    attempts: integer('attempts').notNull().default(0),
    createdAt: ts('created_at').notNull(),
    confirmedAt: ts('confirmed_at'),
  },
  (t) => [index('receipts_status_idx').on(t.status, t.createdAt), index('receipts_ref_idx').on(t.refId)],
);

export const feedEvents = pgTable(
  'feed_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    kind: text('kind').notNull(),
    refId: text('ref_id').notNull(),
    createdAt: ts('created_at').notNull(),
    payload: jsonb('payload').notNull(),
  },
  (t) => [index('feed_created_idx').on(t.createdAt)],
);

export const trendingSeen = pgTable(
  'trending_seen',
  {
    source: text('source').notNull(),
    key: text('key').notNull(),
    name: text('name'),
    symbol: text('symbol'),
    firstSeenAt: ts('first_seen_at').notNull(),
    lastSeenAt: ts('last_seen_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.source, t.key] })],
);

export const creditUsage = pgTable('credit_usage', {
  day: date('day', { mode: 'string' }).primaryKey(),
  restCalls: integer('rest_calls').notNull().default(0),
  wsMessages: integer('ws_messages').notNull().default(0),
  estimatedCredits: doublePrecision('estimated_credits').notNull().default(0),
  keySnapshot: jsonb('key_snapshot'),
});

export const heartbeats = pgTable('heartbeats', {
  worker: text('worker').primaryKey(),
  beatAt: ts('beat_at').notNull(),
  status: jsonb('status').notNull(),
});

export const kv = pgTable('kv', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: ts('updated_at').notNull(),
});
