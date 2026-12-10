/** The receipt queue: one memo at a time, retried with backoff (B10). */
import { type KeyPairSigner, loadAttestor, sendMemo } from '@faultline/solana';
import { t } from '@faultline/db';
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
  }

  get enabled(): boolean {
    return this.signer != null;
  }

  async pending(): Promise<number> {
    const r = await this.ctx.db.select({ id: t.receipts.id }).from(t.receipts).where(inArray(t.receipts.status, ['queued', 'failed']));
    return r.length;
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
        .where(or(eq(t.receipts.status, 'queued'), and(eq(t.receipts.status, 'failed'), lt(t.receipts.attempts, 8))))
        .orderBy(asc(t.receipts.createdAt))
        .limit(10);
      const r = due.find((x) => x.status === 'queued' || now - x.createdAt.getTime() > 30_000 * 2 ** x.attempts);
      if (!r) return 'idle';
      await this.ctx.db.update(t.receipts).set({ status: 'sent', attempts: r.attempts + 1 }).where(eq(t.receipts.id, r.id));
      try {
        const res = await sendMemo(this.ctx.receipts.rpcUrl, this.signer, r.memo);
        await this.ctx.db
          .update(t.receipts)
          .set({ status: 'confirmed', signature: res.signature, slot: res.slot, confirmedAt: new Date(this.ctx.now()), error: null })
          .where(eq(t.receipts.id, r.id));
        await emit(this.ctx, 'receipt_confirmed', r.id, { kind: r.kind, refId: r.refId, signature: res.signature, cluster: r.cluster });
        this.lastError = null;
        return 'sent';
      } catch (e) {
        this.lastError = (e as Error).message;
        await this.ctx.db.update(t.receipts).set({ status: 'failed', error: this.lastError.slice(0, 500) }).where(eq(t.receipts.id, r.id));
        this.ctx.log.warn({ receipt: r.id, err: this.lastError }, 'receipt send failed');
        return 'error';
      }
    } finally {
      this.busy = false;
    }
  }
}
