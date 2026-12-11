/** The receipt queue: one memo at a time, retried with backoff (B10). */

import { t } from '@faultline/db';
import { type KeyPairSigner, loadAttestor, sendMemo, signatureStatus } from '@faultline/solana';
import { and, asc, eq, inArray, lt, or } from 'drizzle-orm';

import type { Ctx } from './ctx.js';
import { emit } from './feed.js';

export class ReceiptQueue {
  private signer: KeyPairSigner | null = null;
  private busy = false;
  address: string | null = null;
  lastError: string | null = null;

  constructor(private readonly ctx: Ctx) {}

  async init(): Promise<void> {
    if (!this.ctx.receipts.secret) return;
    this.signer = await loadAttestor(this.ctx.receipts.secret);
    this.address = this.signer.address;
    // A receipt left mid-send by a crash goes back to the retry path, which checks its stored signature first.
    await this.ctx.db.update(t.receipts).set({ status: 'failed' }).where(eq(t.receipts.status, 'sent'));
  }

  get enabled(): boolean {
    return this.signer != null;
  }

  async pending(): Promise<number> {
    const r = await this.ctx.db
      .select({ id: t.receipts.id })
      .from(t.receipts)
      .where(inArray(t.receipts.status, ['queued', 'failed']));
    return r.length;
  }

  private async confirm(r: typeof t.receipts.$inferSelect, signature: string, slot: number) {
    await this.ctx.db
      .update(t.receipts)
      .set({ status: 'confirmed', signature, slot, confirmedAt: new Date(this.ctx.now()), error: null })
      .where(eq(t.receipts.id, r.id));
    await emit(this.ctx, 'receipt_confirmed', r.id, {
      kind: r.kind,
      refId: r.refId,
      signature,
      cluster: r.cluster,
    });
    this.lastError = null;
  }

  /** Sends the oldest due receipt. Failed ones retry after 30 s × 2^attempts, up to 8 attempts. */
  async step(): Promise<'sent' | 'idle' | 'disabled' | 'error'> {
    if (!this.signer) return 'disabled';
    if (this.busy) return 'idle';
    this.busy = true;
    try {
      const now = this.ctx.now();
      const due = await this.ctx.db
        .select()
        .from(t.receipts)
        .where(
          or(
            eq(t.receipts.status, 'queued'),
            and(eq(t.receipts.status, 'failed'), lt(t.receipts.attempts, 8)),
          ),
        )
        .orderBy(asc(t.receipts.createdAt))
        .limit(10);
      const r = due.find(
        (x) => x.status === 'queued' || now - x.createdAt.getTime() > 30_000 * 2 ** x.attempts,
      );
      if (!r) return 'idle';
      await this.ctx.db
        .update(t.receipts)
        .set({ status: 'sent', attempts: r.attempts + 1 })
        .where(eq(t.receipts.id, r.id));
      try {
        // An earlier attempt may have landed after we stopped waiting: confirm it instead of sending again.
        if (r.signature) {
          const st = await signatureStatus(this.ctx.receipts.rpcUrl, r.signature);
          if (st.state === 'confirmed') {
            await this.confirm(r, r.signature, st.slot);
            return 'sent';
          }
        }
        const res = await sendMemo(
          this.ctx.receipts.rpcUrl,
          this.signer,
          r.memo,
          90_000,
          async (signature) => {
            await this.ctx.db.update(t.receipts).set({ signature }).where(eq(t.receipts.id, r.id));
          },
        );
        await this.confirm(r, res.signature, res.slot);
        return 'sent';
      } catch (e) {
        // Keep URLs (which can carry an RPC key) out of stored errors and the health status.
        this.lastError = (e as Error).message.replace(/https?:\/\/\S+/g, '[rpc]');
        await this.ctx.db
          .update(t.receipts)
          .set({ status: 'failed', error: this.lastError.slice(0, 500) })
          .where(eq(t.receipts.id, r.id));
        this.ctx.log.warn({ receipt: r.id, err: this.lastError }, 'receipt send failed');
        return 'error';
      }
    } finally {
      this.busy = false;
    }
  }
}
