import { formatDuration, formatInt } from '@faultline/core/format';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Band } from '@/components/Band';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { homeVitals } from '@/lib/vitals';
import { getDb } from '@/server/db';
import { band, recentBursts, vitals } from '@/server/queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Seismograph',
  description: 'Launch bursts on Solana: many tokens named after the same joke, well above normal.',
};

const FILTERS = [3, 4, 5] as const;

export default async function SeismographPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = Number((await searchParams).min);
  const min = FILTERS.includes(raw as 3) ? raw : 3;
  const db = await getDb();
  const now = Date.now();
  const [list, b, v] = await Promise.all([
    recentBursts(db, { sinceMs: now - 7 * 86_400_000, minMagnitude: min, limit: 100 }),
    band(db, now, 60),
    vitals(db, now),
  ]);
  return (
    <Shell section="seismograph" vitals={homeVitals(v)}>
      <h1 className="page-title">Launch seismograph</h1>
      <p className="mt-2 max-w-[660px] text-[15px] text-ink-2">
        Every Pump.fun launch on Solana, in 10-second bins. A burst is many tokens named after the same joke,
        from different creators, well above that theme's normal rate.
      </p>
      <section className="card mt-6 px-[22px] py-5" aria-labelledby="band">
        <div className="h2row">
          <div>
            <h2 id="band" className="h2">
              Last 60 minutes
            </h2>
            <p className="sub">Select a burst to see it. {formatInt(v.launchesToday)} launches today.</p>
          </div>
        </div>
        <div className="mt-3">
          <Band
            data={b}
            height={180}
            ariaLabel="Launches per 10 seconds over the last hour, with bursts flagged"
            startLabel="60 min ago"
          />
        </div>
      </section>
      <section className="card mt-5 px-[22px] py-5" aria-labelledby="list">
        <div className="h2row flex-wrap gap-3">
          <div>
            <h2 id="list" className="h2">
              Bursts, last 7 days
            </h2>
            <p className="sub">
              {formatInt(list.length)} at M{min} or above.
            </p>
          </div>
          <nav className="seg" aria-label="Minimum magnitude">
            {FILTERS.map((f) => (
              <Link
                key={f}
                href={f === 3 ? '/seismograph' : `/seismograph?min=${f}`}
                aria-current={f === min ? 'page' : undefined}
              >
                M{f}+
              </Link>
            ))}
          </nav>
        </div>
        <div className="scroll-x mt-3">
          <table className="tbl min-w-[640px]">
            <thead>
              <tr>
                <th>Burst</th>
                <th className="r">Magnitude</th>
                <th className="r">Tokens</th>
                <th className="r">Creators</th>
                <th>Detected</th>
                <th>Trended</th>
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td>
                    <Link className="link font-medium" href={`/seismograph/${x.id}`}>
                      {x.label}
                    </Link>
                    {!x.endedAt && <span className="pill pill-green ml-2 !h-[22px]">Live</span>}
                  </td>
                  <td className="r font-medium">M{x.magnitude.toFixed(1)}</td>
                  <td className="r">{formatInt(x.tokenCount)}</td>
                  <td className="r text-ink-2">
                    {x.creatorsKnown < x.tokenCount ? 'at least ' : ''}
                    {formatInt(x.distinctCreators)}
                  </td>
                  <td className="text-ink-2">
                    <Time ms={x.detectedAt} mode={now - x.detectedAt > 86_400_000 ? 'datetime' : 'clock'} />
                  </td>
                  <td className="text-ink-2">
                    {x.gtTrendingAt ? `${formatDuration(x.gtTrendingAt - x.detectedAt)} later` : 'Not yet'}
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-ink-3">
                    No bursts at M{min} or above in the last 7 days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="source">Launches from CoinGecko's on-chain new-pools stream.</p>
      </section>
    </Shell>
  );
}
