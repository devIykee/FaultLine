import type { Metadata } from 'next';
import { CoinSwitch } from '@/components/CoinSwitch';
import { AmountInput } from '@/components/Money';
import { Shell } from '@/components/Shell';
import { StreetRateTable } from '@/components/StreetRateTable';
import { Time } from '@/components/Time';
import { EmptyState, plural } from '@/components/ui';
import { MapLegend, WorldMap } from '@/components/WorldMap';
import { coinSymbol } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { getDb } from '@/server/db';
import { streetRate } from '@/server/queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Street Rate',
  description: 'Where a dollar coin costs more or less than the global price, by currency.',
};

export default async function StreetRatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const coin = coinParam((await searchParams).coin);
  const db = await getDb();
  const now = Date.now();
  const sr = await streetRate(db, coin);
  const sym = coinSymbol(coin);
  const open = sr.rows.filter((r) => r.rift);
  const title = open.length
    ? `${plural(open.length, 'rift')} open across ${plural(new Set(open.map((r) => r.fiat)).size, 'currency', 'currencies')}`
    : `No rifts open across ${plural(sr.rows.length, 'currency', 'currencies')}`;
  return (
    <Shell>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="mt-2 max-w-[640px] t-body text-ink-2">
            What {sym} costs in each currency against the global price, and what your amount keeps after every
            cost.
            {sr.takenAt ? (
              <>
                {' '}
                Prices <Time ms={sr.takenAt} mode="ago" />.
              </>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CoinSwitch coin={coin} base="/street-rate" />
          <AmountInput compact />
        </div>
      </div>
      <section className="card card-pad" aria-label="Every currency">
        {sr.rows.length ? (
          <StreetRateTable
            rows={sr.rows}
            coin={coin}
            now={now}
            map={
              <>
                <WorldMap rows={sr.rows} coin={coin} title={`Premium for ${sym} by country`} />
                <MapLegend />
              </>
            }
          />
        ) : (
          <EmptyState
            title="No prices yet"
            line="The first snapshot lands within five minutes of the worker starting."
          />
        )}
        <p className="source">
          Premium is the best usable exchange's price against the global price, before costs. Quotes with a
          spread over 2%, under $5,000 of depth or older than 15 minutes don't count.
        </p>
      </section>
    </Shell>
  );
}
