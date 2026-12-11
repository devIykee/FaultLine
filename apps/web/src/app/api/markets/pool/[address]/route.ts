import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { jsonError } from '@/server/http';
import { poolMarket } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const q = z.object({ burst: z.uuid() });

/** Token market page data: pool numbers, OHLCV since launch, safety checks, bonding curve, scoring status. */
export async function GET(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const p = q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address))
    return jsonError(new Error('Send a pool address and ?burst={id}.'), 400);
  try {
    const m = await poolMarket(await getDb(), p.data.burst, address);
    return m
      ? NextResponse.json(m)
      : NextResponse.json({ error: 'No such market for this burst.' }, { status: 404 });
  } catch (e) {
    return jsonError(e);
  }
}
