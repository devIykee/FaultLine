import { explorerTx } from '@faultline/solana/mints';
import { verifyReceipt } from '@faultline/solana/receipts';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { jsonError, rateLimited } from '@/server/http';
import { receiptPage } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Reads the memo from chain and checks it against the hash of the stored payload. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (rateLimited(req, 'verify', 20))
    return NextResponse.json({ error: 'Too many checks. Try again in a minute.' }, { status: 429 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(new Error('Not a receipt id.'), 400);
  try {
    const r = await receiptPage(await getDb(), id.data);
    if (!r) return NextResponse.json({ error: 'No such receipt.' }, { status: 404 });
    if (r.cluster === 'sample' || !r.signature)
      return NextResponse.json({
        status: r.cluster === 'sample' ? 'sample' : 'not_sent',
        receipt: r.status,
        cluster: r.cluster,
      });
    const rpc = r.cluster === 'devnet' ? env.devnetRpc : env.mainnetRpc;
    if (!rpc) return NextResponse.json({ error: 'No RPC is set for this cluster.' }, { status: 503 });
    const v = await verifyReceipt(rpc, r.signature, r.payload, {
      kind: r.kind,
      id: r.refId,
      signer: env.attestorAddress,
    });
    return NextResponse.json({
      ...v,
      signature: r.signature,
      cluster: r.cluster,
      explorer: explorerTx(r.signature, r.cluster),
    });
  } catch (e) {
    return jsonError(e);
  }
}
