import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { jsonError } from '@/server/http';
import { trackRecord } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** B13 numbers with intervals. */
export async function GET() {
  try {
    return NextResponse.json(await trackRecord(await getDb()));
  } catch (e) {
    return jsonError(e);
  }
}
