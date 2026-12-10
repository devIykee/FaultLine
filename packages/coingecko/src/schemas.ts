/** zod schemas for the CoinGecko responses Faultline depends on, plus parsers into plain records. */
import { z } from 'zod';

const num = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v) => {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
  });
const window = <T extends z.ZodTypeAny>(v: T) =>
  z
    .object({
      m5: v.optional(),
      m15: v.optional(),
      m30: v.optional(),
      h1: v.optional(),
      h6: v.optional(),
      h24: v.optional(),
    })
    .partial()
    .nullable()
    .optional();
const txWindow = z
  .object({ buys: num, sells: num, buyers: num, sellers: num, unique_traders: num })
  .partial()
  .nullable()
  .optional();

export const launchpadDetails = z
  .object({
    graduation_percentage: num,
    completed: z.boolean().nullable().optional(),
    completed_at: z.string().nullable().optional(),
    migrated_destination_pool_address: z.string().nullable().optional(),
  })
  .nullable()
  .optional();

const rel = z
  .object({ data: z.object({ id: z.string(), type: z.string().optional() }).nullable() })
  .optional();

export const poolResource = z.object({
  id: z.string(),
  type: z.literal('pool'),
  attributes: z.object({
    address: z.string(),
    name: z.string().nullable().optional(),
    pool_created_at: z.string().nullable().optional(),
    base_token_price_usd: num,
    fdv_usd: num,
    market_cap_usd: num,
    reserve_in_usd: num,
    locked_liquidity_percentage: num,
    price_change_percentage: window(num),
    transactions: z
      .object({ m5: txWindow, m15: txWindow, m30: txWindow, h1: txWindow, h6: txWindow, h24: txWindow })
      .partial()
      .nullable()
      .optional(),
    volume_usd: window(num),
    launchpad_details: launchpadDetails,
  }),
  relationships: z.object({ base_token: rel, quote_token: rel, dex: rel }).partial().optional(),
});

export const tokenResource = z.object({
  id: z.string(),
  type: z.literal('token'),
  attributes: z.object({
    address: z.string(),
    name: z.string().nullable().optional(),
    symbol: z.string().nullable().optional(),
    price_usd: num,
    fdv_usd: num,
    total_reserve_in_usd: num,
    volume_usd: z.object({ h24: num }).partial().nullable().optional(),
    launchpad_details: launchpadDetails,
    last_trade_timestamp: num,
  }),
  relationships: z
    .object({ top_pools: z.object({ data: z.array(z.object({ id: z.string() })) }).optional() })
    .partial()
    .optional(),
});

const included = z
  .array(z.object({ id: z.string(), type: z.string(), attributes: z.record(z.string(), z.unknown()) }))
  .optional();

export const poolList = z.object({ data: z.array(poolResource), included });
export const tokenList = z.object({ data: z.array(tokenResource), included });

export const tokenInfo = z.object({
  data: z.object({
    attributes: z.object({
      address: z.string(),
      name: z.string().nullable().optional(),
      symbol: z.string().nullable().optional(),
      developer_address: z.string().nullable().optional(),
      developer_holding_percentage: num,
      mint_authority: z.string().nullable().optional(),
      freeze_authority: z.string().nullable().optional(),
      is_honeypot: z.union([z.boolean(), z.string()]).nullable().optional(),
      is_nsfw: z.boolean().nullable().optional(),
      gt_score: num,
      gt_verified: z.boolean().nullable().optional(),
      holders: z
        .object({
          count: num,
          distribution_percentage: z
            .record(z.string(), z.union([z.number(), z.string()]))
            .nullable()
            .optional(),
        })
        .nullable()
        .optional(),
      launchpad_details: launchpadDetails,
    }),
  }),
});

export const ohlcv = z.object({
  data: z.object({ attributes: z.object({ ohlcv_list: z.array(z.array(z.number())) }) }),
});

export const ticker = z.object({
  base: z.string(),
  target: z.string(),
  market: z.object({ name: z.string(), identifier: z.string() }),
  last: num,
  volume: num,
  cost_to_move_up_usd: num,
  cost_to_move_down_usd: num,
  converted_last: z.object({ usd: num }).partial(),
  converted_volume: z.object({ usd: num }).partial(),
  bid_ask_spread_percentage: num,
  last_traded_at: z.string().nullable().optional(),
  is_stale: z.boolean().nullable().optional(),
  is_anomaly: z.boolean().nullable().optional(),
  trade_url: z.string().nullable().optional(),
});
export const tickers = z.object({ name: z.string().optional(), tickers: z.array(ticker) });

export const exchangeRates = z.object({
  rates: z.record(
    z.string(),
    z.object({ name: z.string(), unit: z.string(), value: z.number(), type: z.string() }),
  ),
});

export const simplePrice = z.record(
  z.string(),
  z.object({ usd: z.number(), last_updated_at: z.number().optional() }),
);

export const searchTrending = z.object({
  coins: z.array(
    z.object({
      item: z
        .object({
          id: z.string(),
          name: z.string(),
          symbol: z.string(),
          data: z.object({}).passthrough().optional(),
          platforms: z.record(z.string(), z.string()).optional(),
        })
        .passthrough(),
    }),
  ),
});

export const newsList = z.union([
  z.array(z.object({}).passthrough()),
  z.object({ data: z.array(z.object({}).passthrough()) }).passthrough(),
]);

export const keyInfo = z
  .object({
    plan: z.string().optional(),
    rate_limit_request_per_minute: z.number().optional(),
    monthly_call_credit: z.number().optional(),
    current_total_monthly_calls: z.number().optional(),
    current_remaining_monthly_calls: z.number().optional(),
  })
  .passthrough();

export const g4Message = z.object({
  c: z.string().optional(),
  ty: z.enum(['launchpad_new', 'launchpad_graduated', 'dex_new']),
  n: z.string(),
  ta: z.string(),
  tn: z.string().nullable().optional(),
  tsy: z.string().nullable().optional(),
  pa: z.string().nullable().optional(),
  fpa: z.string().nullable().optional(),
  t: z.number(),
});
export type G4Message = z.infer<typeof g4Message>;

// ---------- parsed records ----------

export interface PoolRecord {
  address: string;
  name: string | null;
  createdAt: number | null;
  baseTokenAddress: string | null;
  dex: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  reserveUsd: number | null;
  lockedLiquidityPct: number | null;
  priceChange: Record<string, number | null>;
  transactions: Record<
    string,
    { buys: number | null; sells: number | null; buyers: number | null; sellers: number | null }
  >;
  volumeUsd: Record<string, number | null>;
  launchpad: LaunchpadRecord | null;
}

export interface LaunchpadRecord {
  graduationPct: number | null;
  completed: boolean;
  completedAt: number | null;
  destinationPool: string | null;
}

const stripNet = (id: string | undefined | null) => (id ? id.replace(/^[a-z0-9-]+_/, '') : null);

export function parseLaunchpad(l: z.infer<typeof launchpadDetails>): LaunchpadRecord | null {
  if (!l) return null;
  const g = l.graduation_percentage;
  return {
    graduationPct: g == null ? null : Math.max(0, Math.min(100, g)),
    completed: Boolean(l.completed),
    completedAt: l.completed_at ? Date.parse(l.completed_at) : null,
    destinationPool: l.migrated_destination_pool_address ?? null,
  };
}

export function parsePool(p: z.infer<typeof poolResource>): PoolRecord {
  const a = p.attributes;
  const tx: PoolRecord['transactions'] = {};
  for (const [k, v] of Object.entries(a.transactions ?? {}))
    if (v)
      tx[k] = {
        buys: v.buys ?? null,
        sells: v.sells ?? null,
        buyers: v.buyers ?? null,
        sellers: v.sellers ?? null,
      };
  const pc: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(a.price_change_percentage ?? {})) pc[k] = v ?? null;
  const vol: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(a.volume_usd ?? {})) vol[k] = v ?? null;
  return {
    address: a.address,
    name: a.name ?? null,
    createdAt: a.pool_created_at ? Date.parse(a.pool_created_at) : null,
    baseTokenAddress: stripNet(p.relationships?.base_token?.data?.id),
    dex: p.relationships?.dex?.data?.id ?? null,
    priceUsd: a.base_token_price_usd ?? null,
    fdvUsd: a.fdv_usd ?? null,
    reserveUsd: a.reserve_in_usd ?? null,
    lockedLiquidityPct: a.locked_liquidity_percentage ?? null,
    priceChange: pc,
    transactions: tx,
    volumeUsd: vol,
    launchpad: parseLaunchpad(a.launchpad_details),
  };
}

export interface TokenRecord {
  address: string;
  name: string | null;
  symbol: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  reserveUsd: number | null;
  volumeH24: number | null;
  launchpad: LaunchpadRecord | null;
  topPools: string[];
}

export function parseToken(t: z.infer<typeof tokenResource>): TokenRecord {
  const a = t.attributes;
  return {
    address: a.address,
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    priceUsd: a.price_usd ?? null,
    fdvUsd: a.fdv_usd ?? null,
    reserveUsd: a.total_reserve_in_usd ?? null,
    volumeH24: a.volume_usd?.h24 ?? null,
    launchpad: parseLaunchpad(a.launchpad_details),
    topPools: (t.relationships?.top_pools?.data ?? []).map((d) => stripNet(d.id)!).filter(Boolean),
  };
}

export interface TokenInfoRecord {
  address: string;
  developerAddress: string | null;
  devHoldingPct: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isHoneypot: boolean | 'unknown' | null;
  isNsfw: boolean | null;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
}

/** "no", null and "" mean none; "yes" or an address mean the authority is still held. */
export function authority(v: string | null | undefined): string | null {
  if (v == null) return null;
  const s = v.trim().toLowerCase();
  if (s === '' || s === 'no' || s === 'none' || s === 'null' || s === 'false') return null;
  return v;
}

export function parseTokenInfo(r: z.infer<typeof tokenInfo>): TokenInfoRecord {
  const a = r.data.attributes;
  const hp = a.is_honeypot;
  const dist = a.holders?.distribution_percentage ?? null;
  const top10 = dist?.top_10 != null ? Number(dist.top_10) : null;
  return {
    address: a.address,
    developerAddress: a.developer_address ?? null,
    devHoldingPct: a.developer_holding_percentage ?? null,
    mintAuthority: authority(a.mint_authority),
    freezeAuthority: authority(a.freeze_authority),
    isHoneypot:
      hp === true || hp === 'yes' || hp === 'true'
        ? true
        : hp === false || hp === 'no' || hp === 'false'
          ? false
          : hp == null
            ? null
            : 'unknown',
    isNsfw: a.is_nsfw ?? null,
    gtScore: a.gt_score ?? null,
    holdersCount: a.holders?.count ?? null,
    top10Pct: Number.isFinite(top10) ? top10 : null,
  };
}

export interface FiatTicker {
  coinSymbol: string;
  fiat: string;
  exchangeId: string;
  exchangeName: string;
  last: number;
  convertedLastUsd: number | null;
  volumeUsd: number;
  spreadPct: number | null;
  depthUpUsd: number | null;
  depthDownUsd: number | null;
  isStale: boolean;
  isAnomaly: boolean;
  lastTradedAt: number | null;
  tradeUrl: string | null;
}

export function parseFiatTickers(
  r: z.infer<typeof tickers>,
  coinSymbol: string,
  fiatCodes: Set<string>,
): FiatTicker[] {
  const out: FiatTicker[] = [];
  for (const t of r.tickers) {
    if (t.base.toUpperCase() !== coinSymbol.toUpperCase()) continue;
    const fiat = t.target.toUpperCase();
    if (!fiatCodes.has(fiat) || fiat === 'USD') continue;
    if (t.last == null) continue;
    out.push({
      coinSymbol,
      fiat,
      exchangeId: t.market.identifier,
      exchangeName: t.market.name,
      last: t.last,
      convertedLastUsd: t.converted_last.usd ?? null,
      volumeUsd: t.converted_volume.usd ?? 0,
      spreadPct: t.bid_ask_spread_percentage ?? null,
      depthUpUsd: t.cost_to_move_up_usd ?? null,
      depthDownUsd: t.cost_to_move_down_usd ?? null,
      isStale: Boolean(t.is_stale),
      isAnomaly: Boolean(t.is_anomaly),
      lastTradedAt: t.last_traded_at ? Date.parse(t.last_traded_at) : null,
      tradeUrl: t.trade_url ?? null,
    });
  }
  return out;
}

/** Fiat codes and units-per-USD from /exchange_rates (rates are per BTC). */
export function fiatRates(r: z.infer<typeof exchangeRates>): Map<string, number> {
  const usd = r.rates.usd?.value;
  const out = new Map<string, number>();
  if (!usd) return out;
  for (const [code, v] of Object.entries(r.rates))
    if (v.type === 'fiat') out.set(code.toUpperCase(), v.value / usd);
  return out;
}
