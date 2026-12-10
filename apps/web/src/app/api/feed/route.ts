import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/server/db';
import { jsonError } from '@/server/http';
import { feedPage } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const q = z.object({ cursor: z.coerce.number().int().positive().optional() });

export async function GET(req: Request) {
  const p = q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return jsonError(new Error('cursor must be a positive whole number'), 400);
  try {
    return NextResponse.json(await feedPage(await getDb(), p.data.cursor ?? null));
  } catch (e) {
    return jsonError(e);
  }
}
