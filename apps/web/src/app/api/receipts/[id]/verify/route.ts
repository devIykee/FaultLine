import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { jsonError, rateLimited } from '@/server/http';
import { receiptPage } from '@/server/queries';
import { verify } from '@/server/verify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Reads the memo from chain and checks it against the hash of the stored payload. The Track record
 * reads the same verifier, so both always agree. `?force=1` skips the short cache ("Try again").
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(new Error('Not a receipt id.'), 400);
  const force = new URL(req.url).searchParams.get('force') === '1';
  if (rateLimited(req, 'verify', 20))
    return NextResponse.json({ error: 'Too many checks. Try again in a minute.' }, { status: 429 });
  try {
    const r = await receiptPage(await getDb(), id.data);
    if (!r) return NextResponse.json({ error: 'No such receipt.' }, { status: 404 });
    const o = await verify(r, { force });
    return NextResponse.json({
      state: o.state,
      reason: o.reason,
      checkedAt: o.checkedAt,
      cluster: r.cluster,
      // Kept for API callers of the first version.
      status: o.detail?.status ?? (o.state === 'sample' ? 'sample' : 'not_sent'),
      ...(o.detail ?? {}),
    });
  } catch (e) {
    return jsonError(e);
  }
}
