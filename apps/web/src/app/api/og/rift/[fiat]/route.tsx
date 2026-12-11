import { formatPct, formatUsd } from '@faultline/core/format';
import { NextResponse } from 'next/server';
import { coinSymbol, currency } from '@/lib/currencies';
import { getDb } from '@/server/db';
import { streetRateGone } from '@/server/features';
import { riftPage } from '@/server/queries';
import { coinQuery } from '@/server/schemas';
import { shareImage } from '@/server/share';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Share image for a rift page: the gap, with costs beside it (B14). */
export async function GET(req: Request, { params }: { params: Promise<{ fiat: string }> }) {
  const gone = await streetRateGone();
  if (gone) return gone;
  const { fiat } = await params;
  const url = new URL(req.url);
  const q = coinQuery.safeParse(Object.fromEntries(url.searchParams));
  const coin = q.success ? q.data.coin : 'tether';
  const p = await riftPage(await getDb(), fiat, coin).catch(() => null);
  if (!p) return NextResponse.json({ error: 'No prices for this currency.' }, { status: 404 });
  const c = currency(p.fiat);
  const best = p.venues[0];
  const open = p.rift && !p.rift.closedAt;
  return shareImage({
    square: url.searchParams.get('square') === '1',
    kicker: open ? (p.rift?.persistent ? 'Lasting rift' : 'Price rift') : 'Street Rate',
    dot: p.rawPremium >= 0 ? '#e5603a' : '#3b7ddd',
    title: `${c.country}, ${coinSymbol(coin)}`,
    value: formatPct(p.rawPremium, { sign: true, digits: 1 }),
    lines: best
      ? [
          `Costs at ${best.name}: ${formatUsd(best.costs.total, { digits: 2 })} on $1,000. Net ${formatUsd(best.costs.net, { digits: 2, sign: true })}.`,
          'Part of this gap may not be yours to take.',
        ]
      : ['Part of this gap may not be yours to take.'],
  });
}
