import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { streetRateGone } from '@/server/features';
import { jsonError } from '@/server/http';
import { streetRate } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { coinQuery } from '@/server/schemas';

/** Latest premiums per currency, with map state and rift status. */
export async function GET(req: Request) {
  const gone = await streetRateGone();
  if (gone) return gone;
  const p = coinQuery.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return jsonError(new Error('coin must be tether, usd-coin, bitcoin or solana.'), 400);
  try {
    return NextResponse.json(await streetRate(await getDb(), p.data.coin));
  } catch (e) {
    return jsonError(e);
  }
}
