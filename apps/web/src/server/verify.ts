import 'server-only';
import { explorerTx } from '@faultline/solana/mints';
import { type VerifyResult, verifyReceipt } from '@faultline/solana/receipts';
import { env } from './env';

/**
 * One verifier for every page (UX rebuild, section 2): the receipt page, its API route and the Track
 * record all read the result from here, so a receipt can't say "Confirmed" in one place and fail in another.
 */
export type VerifyState = 'verified' | 'failed' | 'pending' | 'sample' | 'unchecked';

export interface VerifyOutcome {
  state: VerifyState;
  /** Plain reason for anything but verified. */
  reason: string | null;
  checkedAt: number;
  detail: (VerifyResult & { explorer: string; signature: string; cluster: string }) | null;
}

export interface ReceiptRef {
  id: string;
  kind: string;
  refId: string;
  cluster: string;
  signature: string | null;
  status: string;
  payload: unknown;
}

const REASON: Record<VerifyResult['status'], string | null> = {
  match: null,
  mismatch: "The memo on Solana doesn't match this call's hash.",
  not_found: 'The transaction was not found on Solana.',
  no_memo: 'The transaction was found but has no Faultline memo.',
};

const g = globalThis as unknown as { __faultlineVerify?: Map<string, VerifyOutcome> };
if (!g.__faultlineVerify) g.__faultlineVerify = new Map();
const cache = g.__faultlineVerify;

/** Verified results hold for 10 minutes, anything else for 1, so a fix or a late confirmation shows soon. */
const fresh = (o: VerifyOutcome, now: number) =>
  now - o.checkedAt < (o.state === 'verified' ? 10 : 1) * 60_000;

export function cachedVerify(id: string): VerifyOutcome | null {
  const o = cache.get(id);
  return o && fresh(o, Date.now()) ? o : null;
}

export async function verify(r: ReceiptRef, opts: { force?: boolean } = {}): Promise<VerifyOutcome> {
  const now = Date.now();
  const hit = cache.get(r.id);
  if (hit && !opts.force && fresh(hit, now)) return hit;
  let out: VerifyOutcome;
  if (r.cluster === 'sample')
    out = {
      state: 'sample',
      reason: 'Sample data. Nothing was sent to Solana.',
      checkedAt: now,
      detail: null,
    };
  else if (!r.signature)
    out = {
      state: 'pending',
      reason:
        r.status === 'failed' ? 'Sending to Solana failed. It will retry.' : 'Waiting to be sent to Solana.',
      checkedAt: now,
      detail: null,
    };
  else {
    const rpc = r.cluster === 'devnet' ? env.devnetRpc : env.mainnetRpc;
    if (!rpc)
      return {
        state: 'unchecked',
        reason: 'No Solana RPC is set for this network.',
        checkedAt: now,
        detail: null,
      };
    const v = await verifyReceipt(rpc, r.signature, r.payload, {
      kind: r.kind,
      id: r.refId,
      signer: env.attestorAddress,
    });
    out = {
      state: v.status === 'match' ? 'verified' : 'failed',
      reason: REASON[v.status],
      checkedAt: now,
      detail: {
        ...v,
        signature: r.signature,
        cluster: r.cluster,
        explorer: explorerTx(r.signature, r.cluster),
      },
    };
    // A transaction that isn't visible yet is still pending, not a failure.
    if (v.status === 'not_found' && r.status !== 'confirmed') out.state = 'pending';
  }
  cache.set(r.id, out);
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return out;
}

/** Verifies a list with a time budget; anything not done in time is "unchecked" and fills in on reload. */
export async function verifyMany(list: ReceiptRef[], budgetMs = 4000): Promise<Map<string, VerifyOutcome>> {
  const out = new Map<string, VerifyOutcome>();
  const now = Date.now();
  const todo = list.filter((r) => {
    const c = cachedVerify(r.id);
    if (c) out.set(r.id, c);
    return !c;
  });
  const timer = new Promise<void>((res) => setTimeout(res, budgetMs));
  let i = 0;
  const work = async () => {
    while (i < todo.length) {
      const r = todo[i++]!;
      try {
        out.set(r.id, await verify(r));
      } catch {
        out.set(r.id, { state: 'unchecked', reason: "Couldn't reach Solana.", checkedAt: now, detail: null });
      }
    }
  };
  await Promise.race([Promise.all([work(), work(), work(), work()]), timer]);
  for (const r of list)
    if (!out.has(r.id))
      out.set(r.id, {
        state: 'unchecked',
        reason: 'Not checked yet. Reload to check.',
        checkedAt: now,
        detail: null,
      });
  return out;
}

/** Receipts by id with what the verifier needs, then their verdicts within a time budget. */
export async function verdicts(
  db: import('@faultline/db').Db,
  ids: string[],
  budgetMs = 2500,
): Promise<Map<string, VerifyOutcome>> {
  if (!ids.length) return new Map();
  const { receiptRefs } = await import('./queries');
  return verifyMany(await receiptRefs(db, ids), budgetMs);
}
