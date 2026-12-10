/** Persists the credit meter, reads /key and sets the polling slowdown (B6). */
import { CreditMeter } from '@faultline/coingecko';
import { daysUntil, slowdownFactor } from '@faultline/core';
import { t } from '@faultline/db';
import { desc, eq } from 'drizzle-orm';
import type { Ctx } from './ctx.js';

export async function loadMeter(ctx: Ctx): Promise<void> {
  const day = CreditMeter.dayOf(ctx.now());
  const [r] = await ctx.db.select().from(t.creditUsage).where(eq(t.creditUsage.day, day));
  if (r) {
    ctx.cg.meter.usage = { day, restCalls: r.restCalls, wsMessages: r.wsMessages };
  }
}

export async function saveMeter(ctx: Ctx, keySnapshot?: unknown): Promise<void> {
  const u = ctx.cg.meter.usage;
  const row = {
    day: u.day,
    restCalls: u.restCalls,
    wsMessages: u.wsMessages,
    estimatedCredits: ctx.cg.meter.credits,
    ...(keySnapshot ? { keySnapshot } : {}),
  };
  await ctx.db.insert(t.creditUsage).values(row).onConflictDoUpdate({ target: t.creditUsage.day, set: row });
}

export async function checkKey(
  ctx: Ctx,
  dailyCap: number,
): Promise<{ remaining: number | null; factor: number }> {
  let remaining: number | null = null;
  let snap: unknown;
  try {
    const k = await ctx.cg.key();
    snap = k;
    remaining = k.current_remaining_monthly_calls ?? null;
  } catch (e) {
    ctx.log.warn({ err: (e as Error).message }, '/key failed');
  }
  await saveMeter(ctx, snap);
  const recent = await ctx.db.select().from(t.creditUsage).orderBy(desc(t.creditUsage.day)).limit(4);
  const past = recent.filter((r) => r.day !== ctx.cg.meter.usage.day);
  const dailyRate = past.length
    ? past.reduce((s, r) => s + r.estimatedCredits, 0) / past.length
    : ctx.cg.meter.credits;
  ctx.slowdown = slowdownFactor({
    creditsToday: ctx.cg.meter.credits,
    dailyCap,
    remainingMonthly: remaining,
    dailyRate,
    daysLeft: daysUntil(ctx.now()),
  });
  if (ctx.slowdown.factor > 1)
    ctx.log.warn(
      { factor: ctx.slowdown.factor, reasons: ctx.slowdown.reasons },
      'polling slowed to save credits',
    );
  return { remaining, factor: ctx.slowdown.factor };
}
