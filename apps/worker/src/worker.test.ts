import { readFileSync } from 'node:fs';
import type { Transport } from '@faultline/coingecko';
import { hashPayload } from '@faultline/core';
import { connectPglite, connectPostgres, t } from '@faultline/db';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { binStart } from './ingest.js';
import { createWorker } from './worker.js';

const fx = (n: string) =>
  JSON.parse(readFileSync(new URL(`../../../fixtures/recorded/${n}.json`, import.meta.url), 'utf8'));
const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);
let clock = T0;

const transport: Transport = async (path) => {
  if (path.includes('/tokens/') && path.endsWith('/info')) {
    const addr = path.split('/tokens/')[1]!.replace('/info', '');
    const n = Number(addr.replace(/\D/g, '')) || 0;
    const base = fx('token_info');
    base.data.attributes = {
      ...base.data.attributes,
      address: addr,
      developer_address: `dev${n % 21}`,
      mint_authority: 'no',
      freeze_authority: 'no',
    };
    return base;
  }
  if (path.includes('/tokens/multi/')) return { data: [] };
  if (path.includes('/pools/multi/')) return { data: [] };
  if (path.endsWith('/simple/price'))
    return { tether: { usd: 1 }, 'usd-coin': { usd: 1 }, bitcoin: { usd: 90000 }, solana: { usd: 150 } };
  if (path.endsWith('/exchange_rates')) return fx('exchange_rates');
  if (path.includes('/coins/tether/tickers')) {
    const r = fx('tickers_tether_p1');
    // Make the BRL tickers fresh and give Binance a 4% premium so a rift can open.
    for (const tk of r.tickers) {
      tk.last_traded_at = new Date(clock - 60_000).toISOString();
      if (tk.target === 'BRL') tk.last = tk.last * 1.04;
    }
    return r;
  }
  if (path.includes('/tickers')) return { tickers: [] };
  throw new Error(`no fake for ${path}`);
};

let w: Awaited<ReturnType<typeof createWorker>>;
beforeAll(async () => {
  // TEST_DATABASE_URL (an empty database) runs this against a real Postgres, which PGlite does not
  // fully match: for example postgres-js and raw sql`` Date parameters.
  const url = process.env.TEST_DATABASE_URL;
  const { db } = url ? await connectPostgres(url) : await connectPglite();
  w = await createWorker(
    {
      coingeckoKey: 'test',
      receiptsCluster: 'devnet',
      devnetRpc: 'http://127.0.0.1:1',
      dailyCreditCap: 22000,
      transport,
      disableStream: true,
    },
    { db, now: () => clock },
  );
  w.ctx.jup = null;
  // Background: 28 launches a minute for the last 6 hours, in 10-second bins.
  await db.execute(sql`insert into launch_bins (bin_start, total, launchpad_new)
    select g, case when extract(second from g)::int % 20 = 0 then 5 else 4 end, 4
    from generate_series(${new Date(T0 - 6 * 3600_000)}::timestamptz, ${new Date(T0 + 30 * 60_000)}::timestamptz, interval '10 seconds') g`);
}, 60_000);
afterAll(async () => w?.stop());

describe('worker end to end on PGlite', () => {
  it('ingests a burst, publishes it with a receipt and markets', async () => {
    const names = ['Goblin Chair', 'GoblinChair', 'Baby Goblin Chair', 'Chair Goblin', 'Goblin Chair 2.0'];
    // 37 tokens in 9 minutes.
    for (let i = 0; i < 37; i++) {
      clock = T0 + Math.floor((i * 9 * 60_000) / 37);
      const r = await import('./ingest.js').then((m) =>
        m.handleG4(
          w.ctx,
          w.themes,
          {
            ty: 'launchpad_new',
            n: 'solana',
            ta: `tok${i}`,
            tn: names[i % names.length]!,
            tsy: 'GOB',
            pa: `pool${i}`,
            fpa: null,
            t: Math.floor(clock / 1000),
          },
          'ws',
        ),
      );
      expect(r).toBe('new');
    }
    // A stray other theme.
    await import('./ingest.js').then((m) =>
      m.handleG4(
        w.ctx,
        w.themes,
        {
          ty: 'dex_new',
          n: 'solana',
          ta: 'other',
          tn: 'Moon Tax',
          tsy: 'MTAX',
          pa: 'p',
          fpa: null,
          t: Math.floor(clock / 1000),
        },
        'ws',
      ),
    );
    expect(w.themes.size).toBe(2);
    const [bin] = await w.ctx.db
      .select()
      .from(t.launchBins)
      .where(sql`bin_start = ${binStart(clock)}`);
    expect(bin!.total).toBeGreaterThan(4);

    clock = T0 + 9 * 60_000 + 5_000;
    const first = await w.seismo.tick();
    const gob = first.candidates.find((c) => c.label.toLowerCase().includes('goblin'))!;
    expect(gob.inBurst).toBe(true);
    expect(gob.magnitude).toBeGreaterThan(4.5);
    expect(await w.ctx.db.select().from(t.bursts)).toHaveLength(0); // waiting for creators
    while (w.seismo.infoQueue.length) await w.seismo.fetchInfo(20);
    await w.seismo.tick();
    const bursts = await w.ctx.db.select().from(t.bursts);
    expect(bursts).toHaveLength(1);
    const b = bursts[0]!;
    expect(b.tokenCount).toBe(37);
    expect(b.distinctCreators).toBe(21);
    expect(b.originalAddress).toBe('tok0');
    expect(b.label).toBe('Goblin Chair');
    expect(hashPayload(b.payload)).toBe(b.payloadHash);
    const [rc] = await w.ctx.db.select().from(t.receipts);
    expect(rc!.memo).toBe(`faultline/v1 burst ${b.id} ${b.payloadHash}`);
    expect(rc!.status).toBe('queued');
    const markets = await w.ctx.db.select().from(t.burstMarkets);
    expect(markets.filter((m) => m.role === 'original')).toHaveLength(1);
    expect(markets.length).toBe(37);
    const feed = await w.ctx.db.select().from(t.feedEvents);
    expect(feed.map((f) => f.kind)).toContain('burst_detected');
  }, 60_000);

  it('records graduation and ends the burst after 10 quiet minutes', async () => {
    await import('./ingest.js').then((m) =>
      m.handleG4(
        w.ctx,
        w.themes,
        {
          ty: 'launchpad_graduated',
          n: 'solana',
          ta: 'tok0',
          tn: 'Goblin Chair',
          tsy: 'GOB',
          pa: 'newpool',
          fpa: 'pool0',
          t: Math.floor(clock / 1000),
        },
        'ws',
      ),
    );
    const rows = await w.ctx.db.select().from(t.burstMarkets).where(sql`token_address = 'tok0'`);
    expect(rows.map((r) => r.poolAddress).sort()).toEqual(['newpool', 'pool0']);
    clock += 25 * 60_000;
    await w.seismo.tick();
    const [b] = await w.ctx.db.select().from(t.bursts);
    expect(b!.status).toBe('ended');
  }, 60_000);

  it('runs Street Rate discovery and snapshots, and opens a rift after three snapshots', async () => {
    const stored = await w.street.discover(1);
    expect(stored).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) {
      clock += 5 * 60_000;
      await w.street.snapshot();
    }
    const prem = await w.ctx.db.select().from(t.premiumSnapshots);
    expect(prem.some((p) => p.fiat === 'BRL' && p.rawPremium > 0.03)).toBe(true);
    const rifts = await w.ctx.db.select().from(t.rifts);
    expect(rifts.map((r) => r.fiat)).toContain('BRL');
    expect(rifts[0]!.payloadHash).toBe(hashPayload(rifts[0]!.payload));
  }, 60_000);
});
