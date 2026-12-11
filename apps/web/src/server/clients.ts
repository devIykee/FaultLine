import 'server-only';
import { join } from 'node:path';
import { CoinGecko, fixtureTransport, liveTransport } from '@faultline/coingecko';
import { Jupiter } from '@faultline/solana';
import { env } from './env';

const g = globalThis as unknown as { __cg?: CoinGecko; __jup?: Jupiter };

/** Server-only CoinGecko client. The key stays on the server; the browser never calls CoinGecko. */
export function coingecko(): CoinGecko | null {
  if (g.__cg) return g.__cg;
  if (env.fixture && !env.coingeckoKey)
    g.__cg = new CoinGecko({
      transport: fixtureTransport(join(process.cwd(), '../../fixtures/recorded')),
      perMinute: 1000,
    });
  else if (env.coingeckoKey)
    g.__cg = new CoinGecko({ transport: liveTransport(env.coingeckoKey), perMinute: 60 });
  return g.__cg ?? null;
}

/** Server-only Jupiter client (keyless works at a low rate). */
export function jupiter(): Jupiter {
  g.__jup ??= new Jupiter({ apiKey: env.jupiterKey });
  return g.__jup;
}
