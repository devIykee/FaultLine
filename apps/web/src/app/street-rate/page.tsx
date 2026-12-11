import type { Metadata } from 'next';
import { CoinSwitch } from '@/components/CoinSwitch';
import { RateTable } from '@/components/RateTable';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { MapLegend, WorldMap } from '@/components/WorldMap';
import { coinSymbol } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { homeVitals } from '@/lib/vitals';
import { getDb } from '@/server/db';
import { streetRate, vitals } from '@/server/queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Street Rate',
  description: 'Where a dollar coin costs more or less than the global price, by currency.',
};

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export default async function StreetRatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const coin = coinParam((await searchParams).coin);
  const db = await getDb();
  const now = Date.now();
  const [sr, v] = await Promise.all([streetRate(db, coin), vitals(db, now)]);
  const sym = coinSymbol(coin);
  const rifts = sr.rows.filter((r) => r.rift).length;
  const count = rifts <= 10 ? WORDS[rifts]! : String(rifts);
  return (
    <Shell section="street-rate" vitals={homeVitals(v)}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">
            {count} {rifts === 1 ? 'rift is' : 'rifts are'} open.
          </h1>
          <p className="mt-2 max-w-[640px] text-[15px] text-ink-2">
            What {sym} costs in each currency against the global price, across {sr.rows.length} currencies
            with enough trading.
            {sr.takenAt ? (
              <>
                {' '}
                Updated <Time ms={sr.takenAt} />.
              </>
            ) : null}
          </p>
        </div>
        <CoinSwitch coin={coin} base="/street-rate" />
      </div>
      <section className="card px-[22px] py-5" aria-labelledby="map">
        <h2 id="map" className="h2">
          Select a country to see its rift
        </h2>
        <div className="mx-auto mt-3 max-w-[920px]">
          <WorldMap rows={sr.rows} coin={coin} labels={8} title={`Street Rate map for ${sym}`} />
        </div>
        <MapLegend riftCount={rifts} total={sr.rows.length} />
      </section>
      <section className="card mt-5 px-[22px] py-5" aria-labelledby="all">
        <h2 id="all" className="h2">
          Every currency
        </h2>
        <p className="sub mb-3">
          Premium is the middle exchange price against the global price, before costs. Net is what $1,000
          leaves at the best exchange after every cost.
        </p>
        {sr.rows.length ? (
          <RateTable rows={sr.rows} coin={coin} now={now} />
        ) : (
          <p className="text-[13.5px] text-ink-2">
            No prices yet. The first snapshot lands within five minutes of the worker starting.
          </p>
        )}
        <p className="source">Exchange prices from CoinGecko tickers, global price from CoinGecko.</p>
      </section>
    </Shell>
  );
}
