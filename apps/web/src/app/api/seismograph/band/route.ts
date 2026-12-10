import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { jsonError } from '@/server/http';
import { band } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const q = z.object({ minutes: z.coerce.number().int().min(5).max(360).default(60) });

export async function GET(req: Request) {
  const p = q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return jsonError(new Error('minutes must be between 5 and 360'), 400);
  try {
    return NextResponse.json(await band(await getDb(), Date.now(), p.data.minutes));
  } catch (e) {
    return jsonError(e);
  }
}
