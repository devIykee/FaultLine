// pnpm fixtures:record: re-records fixtures/recorded/*.json from the live APIs with the key in .env.local.
// Prints only file names and sizes. Responses carry no secrets; the key goes in a header and is never saved.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JUP_BASE, MINTS } from '@faultline/solana';

const key = process.env.COINGECKO_API_KEY;
const jupKey = process.env.JUPITER_API_KEY;
const cg = key ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const gt = key ? `${cg}/onchain` : 'https://api.geckoterminal.com/api/v2';
const headers: Record<string, string> = key ? { 'x-cg-pro-api-key': key } : {};
const dir = 'fixtures/recorded';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, h = headers): Promise<unknown> {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { headers: { accept: 'application/json', ...h } });
    if (r.status === 429) {
      await sleep(15_000 * (i + 1));
      continue;
    }
    return r.json();
  }
  throw new Error(`rate-limited: ${new URL(url).pathname}`);
}
function save(name: string, body: unknown) {
  const text = `${JSON.stringify(body, null, 1)}\n`;
  writeFileSync(join(dir, `${name}.json`), text);
  console.log(`${name}.json  ${(text.length / 1024).toFixed(1)} KB`);
}
const gap = key ? 300 : 4000;

const newPools = (await get(`${gt}/networks/solana/new_pools?include=base_token,dex`)) as {
  data: { id: string; relationships: { base_token: { data: { id: string } } } }[];
};
save('new_pools', newPools);
const poolIds = newPools.data.slice(0, 10).map((p) => p.id.replace(/^solana_/, ''));
const tokenIds = newPools.data
  .slice(0, 10)
  .map((p) => p.relationships.base_token.data.id.replace(/^solana_/, ''));
await sleep(gap);
save('pools_multi', await get(`${gt}/networks/solana/pools/multi/${poolIds.join(',')}`));
await sleep(gap);
save(
  'tokens_multi',
  await get(`${gt}/networks/solana/tokens/multi/${tokenIds.join(',')}?include_composition=true`),
);
await sleep(gap);
save('token_info', await get(`${gt}/networks/solana/tokens/${tokenIds[0]}/info`));
await sleep(gap);
save('token_pools', await get(`${gt}/networks/solana/tokens/${tokenIds[0]}/pools`));
await sleep(gap);
save(
  'ohlcv_minute',
  await get(`${gt}/networks/solana/pools/${poolIds[0]}/ohlcv/minute?aggregate=1&limit=60`),
);
await sleep(gap);
save(
  'ohlcv_second',
  await get(`${gt}/networks/solana/pools/${poolIds[0]}/ohlcv/second?aggregate=15&limit=60`),
);
await sleep(gap);
save('trending_pools', await get(`${gt}/networks/solana/trending_pools?duration=5m`));
await sleep(gap);
save('tickers_tether_p1', await get(`${cg}/coins/tether/tickers?page=1&depth=true&order=volume_desc`));
await sleep(gap);
save('tickers_tether_p2', await get(`${cg}/coins/tether/tickers?page=2&depth=true&order=volume_desc`));
await sleep(gap);
save('exchange_rates', await get(`${cg}/exchange_rates`));
const jh: Record<string, string> = jupKey ? { 'x-api-key': jupKey } : {};
save(
  'jup_order_quote',
  await get(`${JUP_BASE}/order?inputMint=${MINTS.SOL}&outputMint=${MINTS.USDC}&amount=10000000`, jh),
);
console.log(
  key
    ? 'Recorded with the Pro key.'
    : 'Recorded keyless (no COINGECKO_API_KEY): second-level OHLCV will be an error body.',
);
