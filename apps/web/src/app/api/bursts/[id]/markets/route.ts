import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { jsonError } from '@/server/http';
import { burstById, burstMarkets } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** "Where it trades": each member's pool, change since detection, liquidity, buyers and sellers, and the reaction summary. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(new Error('Not a burst id.'), 400);
  try {
    const db = await getDb();
    const b = await burstById(db, id.data);
    if (!b) return NextResponse.json({ error: 'No such burst.' }, { status: 404 });
    // `burst` lets alert checks (theme trends) read the same response.
    return NextResponse.json({
      burst: { id: b.id, gtTrendingAt: b.gtTrendingAt },
      ...(await burstMarkets(db, b.id)),
    });
  } catch (e) {
    return jsonError(e);
  }
}
