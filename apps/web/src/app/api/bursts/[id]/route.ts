import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { jsonError } from '@/server/http';
import { band, burstById, burstOutcomes, launch } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Burst detail: numbers, where it started, band data, outcomes and receipt. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return jsonError(new Error('Not a burst id.'), 400);
  try {
    const db = await getDb();
    const b = await burstById(db, id.data);
    if (!b) return NextResponse.json({ error: 'No such burst.' }, { status: 404 });
    const now = Date.now();
    const [original, zoom, outcomes] = await Promise.all([
      launch(db, b.originalAddress),
      band(db, now, 60, b.themeId, Math.max(b.startedAt - 5 * 60_000, now - 60 * 60_000)),
      burstOutcomes(db, b.id),
    ]);
    return NextResponse.json({ burst: b, original, band: zoom, outcomes });
  } catch (e) {
    return jsonError(e);
  }
}
