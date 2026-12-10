import { t } from '@faultline/db';
import type { Ctx } from './ctx.js';

export type FeedKind =
  | 'burst_detected'
  | 'burst_updated'
  | 'burst_ended'
  | 'rift_opened'
  | 'rift_updated'
  | 'rift_closed'
  | 'trending_seen'
  | 'receipt_confirmed';

export async function emit(
  ctx: Ctx,
  kind: FeedKind,
  refId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await ctx.db.insert(t.feedEvents).values({ kind, refId, createdAt: new Date(ctx.now()), payload });
}
