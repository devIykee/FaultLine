import { formatDuration, formatInt } from '@faultline/core/format';
import { NextResponse } from 'next/server';
import { getDb } from '@/server/db';
import { burstById } from '@/server/queries';
import { shareImage } from '@/server/share';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Share image for a burst: link previews and the Blink icon (?square=1). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await burstById(await getDb(), id).catch(() => null);
  if (!b) return NextResponse.json({ error: 'No burst with this id.' }, { status: 404 });
  return shareImage({
    square: new URL(req.url).searchParams.get('square') === '1',
    kicker: 'Launch burst',
    dot: '#1f9d5c',
    title: b.label,
    value: `M${b.magnitude.toFixed(1)}`,
    lines: [
      `${formatInt(b.tokenCount)} tokens in ${formatDuration(Math.max(b.windowMs, 60_000)).replace(/ \d+ s$/, '')} from ${b.creatorsKnown < b.tokenCount ? 'at least ' : ''}${formatInt(b.distinctCreators)} creators.`,
      `The first was ${b.originalSymbol ?? 'unnamed'}.`,
    ],
  });
}
