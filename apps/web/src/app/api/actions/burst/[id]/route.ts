import { formatInt } from '@faultline/core/format';
import { compileBuild, MINTS } from '@faultline/solana';
import { z } from 'zod';
import { actionError, actionJson, actionOptions } from '@/server/actions';
import { jupiter } from '@/server/clients';
import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { rateLimited } from '@/server/http';
import { burstById, launch, tokenSafety } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const base58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const amountQuery = z.coerce.number().positive().max(5);

/** The burst and its original, if Faultline will route a swap to it. */
async function load(id: string) {
  const db = await getDb();
  const burst = await burstById(db, id);
  if (!burst) return { ok: false, message: 'No burst with this id.' } as const;
  const safety = tokenSafety(await launch(db, burst.originalAddress));
  const warnings = safety.checks
    .filter((c) => c.level === 'block')
    .map((c) => c.text.charAt(0).toLowerCase() + c.text.replace(/\.$/, '').slice(1));
  return { ok: true, burst, blocked: safety.blocked, warnings } as const;
}

/** B10 "Blinks for bursts": metadata with three amounts and a custom one. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const r = await load(id);
    if (!r.ok) return actionError(r.message, 404);
    const { burst } = r;
    const sym = burst.originalSymbol ?? 'the original';
    const href = (amount: string) => `/api/actions/burst/${burst.id}?amount=${amount}`;
    return actionJson({
      type: 'action',
      icon: `${env.publicUrl}/api/og/burst/${burst.id}?square=1`,
      title: `${burst.label} M${burst.magnitude.toFixed(1)}`,
      description: `${formatInt(burst.tokenCount)} tokens from ${burst.creatorsKnown < burst.tokenCount ? 'at least ' : ''}${formatInt(burst.distinctCreators)} creators. Buy ${sym}, the first token in the burst, through Jupiter. Most Pump.fun tokens stop trading on launch day. Faultline shows data, not advice.`,
      label: `Buy ${sym}`,
      disabled: r.blocked,
      ...(r.blocked
        ? { error: { message: `Faultline won't route a swap to this token: ${r.warnings.join('; ')}.` } }
        : {}),
      links: {
        actions: [
          { type: 'transaction', label: 'Buy with 0.1 SOL', href: href('0.1') },
          { type: 'transaction', label: 'Buy with 0.5 SOL', href: href('0.5') },
          { type: 'transaction', label: 'Buy with 1 SOL', href: href('1') },
          {
            type: 'transaction',
            label: 'Buy',
            href: href('{amount}'),
            parameters: [
              {
                type: 'number',
                name: 'amount',
                label: 'SOL to spend, up to 5',
                required: true,
                min: 0.001,
                max: 5,
              },
            ],
          },
        ],
      },
    });
  } catch {
    return actionError('Faultline could not load this burst. Try again in a minute.', 500);
  }
}

export const OPTIONS = actionOptions;

/** Builds an unsigned version-0 swap with Jupiter /build for the account in the body. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (rateLimited(req, 'action', 20)) return actionError('Too many requests. Try again in a minute.', 429);
  const { id } = await params;
  const amount = amountQuery.safeParse(new URL(req.url).searchParams.get('amount'));
  if (!amount.success) return actionError('Send an amount of SOL between 0.001 and 5.');
  const body = (await req.json().catch(() => null)) as { account?: unknown } | null;
  const account = typeof body?.account === 'string' ? body.account : '';
  if (!base58.test(account)) return actionError('Send the account that will sign, as a base58 address.');
  try {
    const r = await load(id);
    if (!r.ok) return actionError(r.message, 404);
    if (r.blocked) return actionError("Faultline won't route a swap to this token.", 422);
    const lamports = Math.round(amount.data * 1e9);
    if (lamports < 1_000_000) return actionError('Send at least 0.001 SOL.');
    const b = await jupiter().build({
      inputMint: MINTS.SOL,
      outputMint: r.burst.originalAddress,
      amount: String(lamports),
      taker: account,
    });
    if ('error' in b)
      return actionError(
        b.status === 429 ? 'Jupiter is busy. Try again in a minute.' : 'Jupiter found no route right now.',
        b.status === 429 ? 503 : 422,
      );
    return actionJson({
      type: 'transaction',
      transaction: compileBuild(b, account),
      message: `Swap ${amount.data} SOL for ${r.burst.originalSymbol ?? 'the original'} through Jupiter. Check the amounts in your wallet before you sign.`,
    });
  } catch (e) {
    if ((e as Error).name === 'BusyError') return actionError('Jupiter is busy. Try again in a minute.', 503);
    return actionError('Faultline could not build this swap. Try again in a minute.', 500);
  }
}
