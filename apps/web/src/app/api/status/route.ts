import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { jsonError } from '@/server/http';
import { dataAge } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Freshness for the status strip: when Faultline last received data, from any source. */
export async function GET() {
  try {
    const a = await dataAge(await getDb());
    return NextResponse.json(
      { ...a, sample: env.fixture, now: Date.now() },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return jsonError(e);
  }
}
