/** Serves recorded responses instead of the network, for tests and fixture mode. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Transport } from './rest.js';

const ROUTES: [RegExp, string][] = [
  [/\/onchain\/networks\/solana\/new_pools$/, 'new_pools'],
  [/\/onchain\/networks\/solana\/pools\/multi\//, 'pools_multi'],
  [/\/onchain\/networks\/solana\/tokens\/multi\//, 'tokens_multi'],
  [/\/onchain\/networks\/solana\/tokens\/[^/]+\/info$/, 'token_info'],
  [/\/onchain\/networks\/solana\/tokens\/[^/]+\/pools$/, 'token_pools'],
  [/\/onchain\/networks\/solana\/pools\/[^/]+\/ohlcv\/minute$/, 'ohlcv_minute'],
  [/\/onchain\/networks\/solana\/trending_pools$/, 'trending_pools'],
  [/\/coins\/tether\/tickers$/, 'tickers_tether_p1'],
  [/\/exchange_rates$/, 'exchange_rates'],
];

export function fixtureTransport(dir: string): Transport {
  return async (path) => {
    for (const [re, name] of ROUTES)
      if (re.test(path)) return JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));
    throw new Error(`No fixture for ${path}`);
  };
}
