// pnpm worker:smoke: runs the real worker against the live APIs for 10 minutes (SMOKE_MINUTES to change),
// then checks that data was written. Needs .env.local. Prints no secrets.
import { randomUUID } from 'node:crypto';
import { hashPayload, memoText } from '@faultline/core';
import { t } from '@faultline/db';
import { MINTS, verifyReceipt } from '@faultline/solana';
import { createSolanaRpc, address as toAddress, lamports } from '@solana/kit';
import { sql } from 'drizzle-orm';
import { rows, num } from './sql.js';
import { configFromEnv, createWorker } from './worker.js';

const minutes = Number(process.env.SMOKE_MINUTES ?? 10);
let cfg: ReturnType<typeof configFromEnv>;
try {
  cfg = configFromEnv();
} catch (e) {
  console.error(`worker:smoke: ${(e as Error).message}. Fill in .env.local first (pnpm env:check).`);
  process.exit(1);
}
const results: { check: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => {
  results.push({ check: name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
};

process.env.SMOKE_IN_MEMORY ??= '1';
const w = await createWorker(cfg);
const keyBefore = await w.ctx.cg.key().catch(() => null);
console.log(
  `worker:smoke: running for ${minutes} min against the live APIs (database: ${cfg.databaseUrl ? 'DATABASE_URL' : 'in-memory PGlite'})`,
);
await w.start();
// Street Rate needs a universe first: run one discovery now rather than waiting for the daily job.
const discovered = await w.street.discover().catch((e: Error) => {
  console.log(`discovery failed: ${e.message}`);
  return 0;
});
const snap = await w.street.snapshot().catch((e: Error) => ({ tickers: 0, premiums: 0, error: e.message }));
const t0 = Date.now();
while (Date.now() - t0 < minutes * 60_000) {
  await new Promise((r) => setTimeout(r, 30_000));
  const s = await w.status();
  console.log(
    `  ${Math.round((Date.now() - t0) / 60_000)} min: socket ${s.socket}, G4 messages ${s.g4Messages}, launches ${s.counters.launches}, graduations ${s.counters.graduations}, credits today ~${s.credits.estimated.toFixed(1)}`,
  );
}
const db = w.ctx.db;
const count = async (table: string) =>
  num((await rows<{ c: unknown }>(db, sql.raw(`select count(*) as c from ${table}`)))[0]?.c);
check(
  'G4 messages arrive and launches are written',
  (await count('launches')) > 0,
  `${w.stream.messages} messages, ${await count('launches')} launches`,
);
check('Bins fill', (await count('launch_bins')) > 0, `${await count('launch_bins')} 10-second bins`);
check(
  'One Street Rate snapshot round completes',
  (await count('premium_snapshots')) > 0,
  `universe ${discovered}, tickers ${snap.tickers}, premiums ${snap.premiums}`,
);
await w.ctx.db.execute(sql`select 1`);
const { checkKey } = await import('./credits.js');
const k = await checkKey(w.ctx, cfg.dailyCreditCap);
const used =
  keyBefore?.current_remaining_monthly_calls != null && k.remaining != null
    ? keyBefore.current_remaining_monthly_calls - k.remaining
    : null;
check(
  'Credit meter records usage and reads /key',
  (await count('credit_usage')) > 0 && k.remaining != null,
  `estimated ${w.ctx.cg.meter.credits.toFixed(1)} credits; /key says ${used ?? 'unknown'} used during the run, ${k.remaining ?? 'unknown'} left`,
);
if (used != null && w.stream.messages > 0) {
  const restCalls = w.ctx.cg.meter.usage.restCalls;
  console.log(
    `  G4 cost estimate: (${used} − ${restCalls} REST calls) / ${w.stream.messages} messages = ${((used - restCalls) / w.stream.messages).toFixed(3)} credits a message`,
  );
}
// Jupiter quote for 0.01 SOL to USDC without a taker. Through the web route when it runs, else directly.
const webUrl = process.env.SMOKE_WEB_URL;
if (webUrl) {
  const r = await fetch(`${webUrl}/api/swap/order`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ outputMint: MINTS.USDC, amountSol: 0.01 }),
  });
  const j = (await r.json().catch(() => ({}))) as { outAmount?: string };
  check(
    'Jupiter quote through /api/swap/order',
    r.ok && Boolean(j.outAmount),
    `HTTP ${r.status}, outAmount ${j.outAmount ?? 'none'}`,
  );
} else {
  const q = await w.ctx
    .jup!.order({ inputMint: MINTS.SOL, outputMint: MINTS.USDC, amount: String(1e7) })
    .catch((e: Error) => ({ error: e.message, status: 0 }));
  check(
    'Jupiter quote for 0.01 SOL to USDC (direct; set SMOKE_WEB_URL to go through the web route)',
    'outAmount' in q,
    'outAmount' in q ? `outAmount ${q.outAmount}` : `error ${'error' in q ? q.error : ''}`,
  );
}
// Devnet receipt, if the attestor key is set.
if (w.receipts.enabled && cfg.receiptsCluster === 'devnet') {
  const rpc = createSolanaRpc(cfg.devnetRpc);
  const addr = toAddress(w.receipts.address!);
  let bal = (await rpc.getBalance(addr).send()).value;
  if (bal < 10_000n) {
    await rpc
      .requestAirdrop(addr, lamports(1_000_000_000n))
      .send()
      .catch(() => {});
    await new Promise((r) => setTimeout(r, 15_000));
    bal = (await rpc.getBalance(addr).send()).value;
  }
  if (bal < 10_000n) {
    check(
      'Devnet receipt sent and verified',
      false,
      `the attestor ${w.receipts.address} has no devnet SOL and the airdrop failed; listed for Iyke`,
    );
  } else {
    const id = randomUUID();
    const payload = { kind: 'burst', id, smoke: true, at: new Date().toISOString() };
    const hash = hashPayload(payload);
    await db
      .insert(t.receipts)
      .values({
        id,
        kind: 'burst',
        refId: id,
        memo: memoText('burst', id, hash),
        hash,
        cluster: 'devnet',
        status: 'queued',
        createdAt: new Date(),
      });
    let r = await w.receipts.step();
    for (let i = 0; i < 5 && r !== 'sent'; i++) r = await w.receipts.step();
    const [row] = await db.select().from(t.receipts).where(sql`id = ${id}`);
    const v = row?.signature ? await verifyReceipt(cfg.devnetRpc, row.signature, payload) : null;
    check(
      'Devnet receipt sent and verified',
      v?.status === 'match',
      v ? `signature ${row!.signature}, ${v.status}` : `not sent: ${w.receipts.lastError}`,
    );
  }
} else {
  check(
    'Devnet receipt sent and verified',
    false,
    'ATTESTOR_SECRET_KEY not set (run pnpm attestor:new); listed for Iyke',
  );
}
await w.stop();
const failed = results.filter((r) => !r.ok && !r.detail.includes('listed for Iyke'));
console.log(
  failed.length
    ? `worker:smoke: ${failed.length} check(s) failed`
    : 'worker:smoke: all required checks passed',
);
process.exit(failed.length ? 1 : 0);
