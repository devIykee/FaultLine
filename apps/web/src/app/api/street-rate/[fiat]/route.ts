import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { streetRateGone } from '@/server/features';
import { jsonError } from '@/server/http';
import { riftPage } from '@/server/queries';
import { coinQuery } from '@/server/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Rift page: 24-hour series, exchanges with net on $1,000, the rift, reference rate. */
export async function GET(req: Request, { params }: { params: Promise<{ fiat: string }> }) {
  const gone = await streetRateGone();
  if (gone) return gone;
  const p = coinQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  const { fiat } = await params;
  if (!p.success || !/^[a-zA-Z]{3}$/.test(fiat))
    return jsonError(new Error('Send a three-letter currency code and an optional coin.'), 400);
  try {
    const r = await riftPage(await getDb(), fiat, p.data.coin);
    return r
      ? NextResponse.json(r)
      : NextResponse.json({ error: 'No prices for this currency.' }, { status: 404 });
  } catch (e) {
    return jsonError(e);
  }
}
