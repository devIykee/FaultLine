import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { jsonError } from '@/server/http';
import { health } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Worker heartbeat age, socket, last G4 message, credits, slowdown and receipt queue. 200 while the web app can reach the database. */
export async function GET() {
  try {
    const db = await getDb();
    return NextResponse.json({ web: 'ok', sample: env.fixture, worker: await health(db) });
  } catch (e) {
    return jsonError(e);
  }
}
