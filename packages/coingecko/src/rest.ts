/** Typed CoinGecko Pro REST client. Server-side only: it holds the API key. */
import type { z } from 'zod';
import { CreditMeter } from './credits.js';
import { RateLimiter } from './limiter.js';
import * as s from './schemas.js';

export const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';

export type Transport = (
  path: string,
  query: Record<string, string | number | boolean | undefined>,
) => Promise<unknown>;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function liveTransport(apiKey: string, base = PRO_BASE, timeoutMs = 20_000): Transport {
  return async (path, query) => {
    const u = new URL(base + path);
    for (const [k, v] of Object.entries(query)) if (v !== undefined) u.searchParams.set(k, String(v));
    const res = await fetch(u, {
      headers: { 'x-cg-pro-api-key': apiKey, accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new HttpError(res.status, `CoinGecko ${res.status} on ${path}`);
    return res.json();
  };
}

export interface RestOptions {
  transport: Transport;
  perMinute?: number;
  meter?: CreditMeter;
  onCall?: (path: string) => void;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class CoinGecko {
  readonly limiter: RateLimiter;
  readonly meter: CreditMeter;
  constructor(private readonly o: RestOptions) {
    this.limiter = new RateLimiter(o.perMinute ?? 400);
    this.meter = o.meter ?? new CreditMeter();
  }

  async get<T extends z.ZodTypeAny>(
    path: string,
    query: Record<string, string | number | boolean | undefined>,
    schema: T,
  ): Promise<z.infer<T>> {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 4; attempt++) {
      await this.limiter.acquire();
      this.meter.rest();
      this.o.onCall?.(path);
      try {
        const raw = await this.o.transport(path, query);
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          this.o.log?.('coingecko schema mismatch', { path, issues: parsed.error.issues.slice(0, 3) });
          throw new Error(`Unexpected response shape from ${path}`);
        }
        return parsed.data;
      } catch (e) {
        lastErr = e;
        const status = e instanceof HttpError ? e.status : 0;
        if (status && status < 500 && status !== 429) throw e;
        await sleep(Math.min(30_000, 1000 * 2 ** attempt + Math.random() * 500));
      }
    }
    throw lastErr;
  }

  newPools(page: number) {
    return this.get('/onchain/networks/solana/new_pools', { include: 'base_token', page }, s.poolList);
  }
  async tokensMulti(addresses: string[], includeTopPools = false) {
    if (!addresses.length) return [];
    const r = await this.get(
      `/onchain/networks/solana/tokens/multi/${addresses.slice(0, 50).join(',')}`,
      { include: includeTopPools ? 'top_pools' : undefined },
      s.tokenList,
    );
    return r.data.map(s.parseToken);
  }
  async tokenInfo(address: string) {
    return s.parseTokenInfo(
      await this.get(`/onchain/networks/solana/tokens/${address}/info`, {}, s.tokenInfo),
    );
  }
  async tokenPools(address: string) {
    const r = await this.get(
      `/onchain/networks/solana/tokens/${address}/pools`,
      { include: 'dex' },
      s.poolList,
    );
    return r.data.map(s.parsePool);
  }
  async poolsMulti(addresses: string[]) {
    if (!addresses.length) return [];
    const r = await this.get(
      `/onchain/networks/solana/pools/multi/${addresses.slice(0, 50).join(',')}`,
      { include: 'base_token,dex' },
      s.poolList,
    );
    return r.data.map(s.parsePool);
  }
  async trendingPools(page: number, duration: '5m' | '1h' | '6h' | '24h' = '5m') {
    const r = await this.get(
      '/onchain/networks/solana/trending_pools',
      { duration, include: 'base_token', page },
      s.poolList,
    );
    const tokens = new Map<string, { name: string | null; symbol: string | null }>();
    for (const inc of r.included ?? [])
      if (inc.type === 'token')
        tokens.set(String(inc.attributes.address ?? ''), {
          name: (inc.attributes.name as string) ?? null,
          symbol: (inc.attributes.symbol as string) ?? null,
        });
    return r.data.map((p) => {
      const pool = s.parsePool(p);
      return { pool, token: pool.baseTokenAddress ? (tokens.get(pool.baseTokenAddress) ?? null) : null };
    });
  }
  async ohlcv(
    pool: string,
    timeframe: 'second' | 'minute' | 'hour' | 'day',
    aggregate: number,
    limit = 300,
    beforeTimestamp?: number,
  ) {
    const r = await this.get(
      `/onchain/networks/solana/pools/${pool}/ohlcv/${timeframe}`,
      { aggregate, limit, currency: 'usd', include_empty_intervals: true, before_timestamp: beforeTimestamp },
      s.ohlcv,
    );
    return r.data.attributes.ohlcv_list
      .map(([t, o, h, l, c, v]) => ({ t: t! * 1000, o: o!, h: h!, l: l!, c: c!, v: v ?? 0 }))
      .sort((a, b) => a.t - b.t);
  }
  searchTrending() {
    return this.get('/search/trending', {}, s.searchTrending);
  }
  news(page = 1) {
    return this.get('/news', { per_page: 20, page }, s.newsList);
  }
  tickers(coinId: string, page: number, exchangeIds?: string[]) {
    return this.get(
      `/coins/${coinId}/tickers`,
      {
        order: 'volume_desc',
        depth: true,
        page,
        exchange_ids: exchangeIds?.length ? exchangeIds.join(',') : undefined,
      },
      s.tickers,
    );
  }
  async simplePrice(ids: string[]) {
    return this.get(
      '/simple/price',
      { ids: ids.join(','), vs_currencies: 'usd', include_last_updated_at: true },
      s.simplePrice,
    );
  }
  async exchangeRates() {
    return this.get('/exchange_rates', {}, s.exchangeRates);
  }
  key() {
    return this.get('/key', {}, s.keyInfo);
  }
}
