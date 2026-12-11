import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CreditMeter } from './credits.js';
import { RateLimiter } from './limiter.js';
import * as s from './schemas.js';
import { backoffDelay } from './stream.js';

const fx = (n: string) =>
  JSON.parse(readFileSync(new URL(`../../../fixtures/recorded/${n}.json`, import.meta.url), 'utf8'));

describe('zod schemas against recorded fixtures', () => {
  it('parses new pools, pools/multi and tokens/multi', () => {
    expect(s.poolList.parse(fx('new_pools')).data.length).toBeGreaterThan(0);
    const pools = s.poolList.parse(fx('pools_multi')).data.map(s.parsePool);
    expect(pools[0]!.dex).toBe('pump-fun');
    expect(pools[0]!.launchpad?.graduationPct).toBeGreaterThanOrEqual(0);
    expect(pools.every((p) => (p.launchpad?.graduationPct ?? 0) >= 0)).toBe(true);
    const tokens = s.tokenList.parse(fx('tokens_multi')).data.map(s.parseToken);
    expect(tokens[0]!.address).toBeTruthy();
  });
  it('parses token info with yes/no authorities', () => {
    const info = s.parseTokenInfo(s.tokenInfo.parse(fx('token_info')));
    expect(info.mintAuthority).toBeNull();
    expect(info.freezeAuthority).toBeNull();
    expect(info.isHoneypot).toBe('unknown');
    expect(info.developerAddress).toBeTruthy();
    expect(s.authority('yes')).toBe('yes');
  });
  it('parses OHLCV and trending pools', () => {
    expect(s.ohlcv.parse(fx('ohlcv_minute')).data.attributes.ohlcv_list[0]!.length).toBe(6);
    expect(s.poolList.parse(fx('trending_pools')).data.length).toBeGreaterThan(0);
  });
  it('keeps fiat tickers where the coin is the base', () => {
    const rates = s.fiatRates(s.exchangeRates.parse(fx('exchange_rates')));
    expect(rates.get('ARS')).toBeGreaterThan(100);
    const codes = new Set([...rates.keys(), 'VES']);
    const t = s.parseFiatTickers(s.tickers.parse(fx('tickers_tether_p1')), 'USDT', codes);
    expect(t.length).toBeGreaterThan(0);
    expect(t.every((x) => x.fiat !== 'USD' && x.coinSymbol === 'USDT')).toBe(true);
  });
  it('validates a G4 message', () => {
    expect(
      s.g4Message.safeParse({
        c: 'G4',
        ty: 'launchpad_new',
        n: 'solana',
        ta: 'x',
        tn: null,
        tsy: null,
        pa: 'p',
        fpa: null,
        t: 1,
      }).success,
    ).toBe(true);
  });
});

describe('limiter, backoff and meter', () => {
  it('lets the first N through at once', async () => {
    const l = new RateLimiter(3);
    let n = 0;
    for (let i = 0; i < 3; i++) l.acquire().then(() => n++);
    await new Promise((r) => setTimeout(r, 5));
    expect(n).toBe(3);
    l.acquire();
    expect(l.pending).toBe(1);
  });
  it('backs off from about 1 s to at most 60 s', () => {
    expect(backoffDelay(0, () => 0)).toBe(500);
    expect(backoffDelay(20, () => 1)).toBe(60_000);
  });
  it('counts WS messages at 0.1 credit', () => {
    const m = new CreditMeter();
    m.rest(5);
    m.ws(10);
    expect(m.credits).toBe(6);
  });
});
