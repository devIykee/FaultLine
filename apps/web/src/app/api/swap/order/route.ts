import { DECIMALS, impactPct, MINTS, ROUTE_MINT, routeLabel } from '@faultline/solana';
import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jupiter } from '@/server/clients';
import { getDb } from '@/server/db';
import { jsonError, rateLimited } from '@/server/http';
import { rows } from '@/server/sql';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const base58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const body = z.object({
  outputMint: base58,
  amountSol: z.number().positive().max(5),
  taker: base58.optional(),
});

/** B10 step 2: checks the input, then asks Jupiter /order. Output mints: originals of published bursts and route coins. */
export async function POST(req: Request) {
  if (rateLimited(req, 'swap', 10))
    return NextResponse.json({ error: 'Too many swap requests. Try again in a minute.' }, { status: 429 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success)
    return NextResponse.json(
      { error: 'Send outputMint, amountSol (up to 5 SOL) and optionally taker.' },
      { status: 400 },
    );
  const { outputMint, amountSol, taker } = p.data;
  try {
    const routeCoins = new Set(Object.values(ROUTE_MINT).filter(Boolean) as string[]);
    if (!routeCoins.has(outputMint) || outputMint === MINTS.SOL) {
      const db = await getDb();
      const [hit] = await rows(
        db,
        sql`select 1 as ok from bursts where original_address = ${outputMint} limit 1`,
      );
      if (!hit)
        return NextResponse.json({ error: 'This token is not one Faultline can route to.' }, { status: 400 });
    }
    const o = await jupiter().order({
      inputMint: MINTS.SOL,
      outputMint,
      amount: String(Math.round(amountSol * 1e9)),
      taker,
    });
    if ('error' in o) {
      const busy = o.status === 429 || o.status === 503;
      return NextResponse.json(
        { error: busy ? 'busy' : 'no_route', detail: o.error },
        { status: busy ? 503 : 404 },
      );
    }
    if (o.errorCode || (taker && !o.transaction) || o.outAmount === '0')
      return NextResponse.json({ error: 'no_route', detail: o.errorMessage ?? null }, { status: 404 });
    return NextResponse.json({
      transaction: o.transaction ?? null,
      requestId: o.requestId,
      inAmount: o.inAmount,
      outAmount: o.outAmount,
      minOut: o.otherAmountThreshold ?? o.outAmount,
      outDecimals: DECIMALS[outputMint] ?? 6,
      priceImpactPct: impactPct(o),
      route: routeLabel(o),
      hops: o.routePlan?.length ?? 1,
      feeBps: o.feeBps ?? null,
      slippageBps: o.slippageBps ?? null,
    });
  } catch (e) {
    if ((e as Error).name === 'BusyError' || (e as Error).message.startsWith('Busy'))
      return NextResponse.json({ error: 'busy' }, { status: 503 });
    return jsonError(e);
  }
}
