import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { streetRateGone } from '@/server/features';
import { jsonError } from '@/server/http';
import { exchangePage } from '@/server/queries';
import { coinQuery } from '@/server/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Exchange market page: that exchange's 24-hour gap, cost breakdown and scoring status. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ fiat: string; exchangeId: string }> },
) {
  const gone = await streetRateGone();
  if (gone) return gone;
  const p = coinQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  const { fiat, exchangeId } = await params;
  if (!p.success || !/^[a-zA-Z]{3}$/.test(fiat) || !/^[a-z0-9_-]{1,64}$/.test(exchangeId))
    return jsonError(new Error('Send a currency code, an exchange id and an optional coin.'), 400);
  try {
    const r = await exchangePage(await getDb(), fiat, exchangeId, p.data.coin);
    return r
      ? NextResponse.json(r)
      : NextResponse.json({ error: 'No such exchange for this currency.' }, { status: 404 });
  } catch (e) {
    return jsonError(e);
  }
}
