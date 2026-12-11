import { explorerTx } from '@faultline/solana';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jupiter } from '@/server/clients';
import { jsonError, rateLimited } from '@/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const body = z.object({
  signedTransaction: z
    .string()
    .min(100)
    .max(4000)
    .regex(/^[A-Za-z0-9+/=]+$/),
  requestId: z.string().min(8).max(200),
});

/** B10 step 5: Jupiter /execute, called once (see API-NOTES question 5); it waits for Success or Failed itself. */
export async function POST(req: Request) {
  if (rateLimited(req, 'swap-execute', 10))
    return NextResponse.json({ error: 'Too many swap requests. Try again in a minute.' }, { status: 429 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success)
    return NextResponse.json({ error: 'Send signedTransaction (base64) and requestId.' }, { status: 400 });
  try {
    const r = await jupiter().execute(p.data);
    return NextResponse.json({
      status: r.status,
      signature: r.signature ?? null,
      explorer: r.signature ? explorerTx(r.signature, 'mainnet-beta') : null,
      outputAmount: r.outputAmountResult ?? r.totalOutputAmount ?? null,
      error: r.status === 'Failed' ? (r.error ?? `Swap failed (code ${r.code ?? 'unknown'})`) : null,
    });
  } catch (e) {
    if ((e as Error).name === 'TimeoutError')
      return NextResponse.json(
        {
          status: 'Unknown',
          error: 'Jupiter did not answer in 60 seconds. Check your wallet history before trying again.',
        },
        { status: 504 },
      );
    return jsonError(e);
  }
}
