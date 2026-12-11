import { formatDuration, formatInt, formatPct } from '@faultline/core/format';
import Link from 'next/link';
import { Band } from '@/components/Band';
import { CoinSwitch } from '@/components/CoinSwitch';
import { LineChart } from '@/components/LineChart';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { TrackRecordList } from '@/components/TrackTable';
import { WatchButton } from '@/components/Watch';
import { MapLegend, MapTopList, WorldMap } from '@/components/WorldMap';
import { WorthALook } from '@/components/WorthALook';
import { coinSymbol, currency } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { homeVitals } from '@/lib/vitals';
import { getDb } from '@/server/db';
import {
  band,
  briefing,
  reactionSeries,
  recentBursts,
  streetRate,
  trackRecord,
  worthALook,
} from '@/server/queries';

export const dynamic = 'force-dynamic';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const coin = coinParam((await searchParams).coin);
  const db = await getDb();
  const now = Date.now();
  const [brief, items, sr, b, tr, latest] = await Promise.all([
    briefing(db, now),
    worthALook(db, now, 'tether'),
    streetRate(db, coin),
    band(db, now, 60),
    trackRecord(db, now),
    recentBursts(db, { limit: 1 }),
  ]);
  const panel = latest[0] ?? null;
  const [series, themeBand] = panel
    ? await Promise.all([
        reactionSeries(db, panel.id),
        band(db, now, 30, panel.themeId, panel.startedAt - 5 * 60_000),
      ])
    : [[], null];
  const sym = coinSymbol(coin);
  const riftCount = sr.rows.filter((r) => r.rift).length;
  const lead = tr.seismo.lead.median;

  return (
    <Shell section="home" vitals={homeVitals(brief.v)} journey={{ current: [1], links: { 1: '#worth' } }}>
      <section className="mb-12">
        <h1 className="page-title max-w-[820px]">
          In the last hour, {brief.burstsHour} launch burst{brief.burstsHour === 1 ? '' : 's'} passed
          Faultline's checks{' '}
          <em className="text-ink-3 not-italic font-[500]">
            and {brief.riftsOpen} price rift{brief.riftsOpen === 1 ? ' is' : 's are'} open.
          </em>
        </h1>
        <p className="mt-3 max-w-[680px] text-[17px] leading-[1.6] text-ink-3">
          {brief.biggest
            ? `The biggest burst is ${brief.biggest.label} at M${brief.biggest.magnitude.toFixed(1)}. `
            : 'No bursts in the last hour. '}
          {brief.widest
            ? `The widest rift is ${currency(brief.widest.fiat).country} at ${formatPct(brief.widest.rawPremium, { sign: true, digits: 1 })}. `
            : ''}
          Updated <Time ms={now} />.
        </p>
      </section>

      <div className="grid grid-cols-1 items-start gap-14 min-[1024px]:grid-cols-[minmax(0,1fr)_340px] min-[1024px]:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <section id="worth" className="flex flex-col gap-4" aria-labelledby="wal">
            <h2 id="wal" className="section-rule">
              Worth a look
            </h2>
            <WorthALook
              items={items}
              emptyText={`No bursts or rifts right now. Launches are flowing at ${formatInt(brief.v.perMinute)} a minute.`}
            />
          </section>

          <section className="flex min-w-0 flex-col gap-12">
            <article className="card px-[22px] pt-5 pb-[18px]" aria-labelledby="sr">
              <div className="h2row flex-wrap">
                <div>
                  <h2 id="sr" className="h2">
                    Street Rate
                  </h2>
                  <p className="sub">
                    What a dollar of {sym} costs in local money. Select a country to see its rift.
                  </p>
                </div>
                <CoinSwitch coin={coin} base="/" />
              </div>
              <div className="mt-2">
                <WorldMap rows={sr.rows} coin={coin} title={`Street Rate map for ${sym}`} />
              </div>
              <MapTopList rows={sr.rows} coin={coin} />
              <div className="h2row mt-1.5 flex-wrap">
                <MapLegend riftCount={riftCount} total={sr.rows.length} />
                <Link className="link text-[12.5px] text-ink-3" href={`/street-rate?coin=${coin}`}>
                  See all {sr.rows.length} countries
                </Link>
              </div>
            </article>

            <article className="card overflow-hidden px-[22px] pt-5" aria-labelledby="sg">
              <div className="h2row">
                <div>
                  <h2 id="sg" className="h2">
                    Launch seismograph
                  </h2>
                  <p className="sub">Every Solana token launch, last 60 minutes. Select a burst to see it.</p>
                </div>
                <span className="pill pill-green">
                  <span className="dot bg-green" />
                  Live
                </span>
              </div>
              <div className="mt-3.5">
                <Band
                  data={b}
                  height={150}
                  ariaLabel={`Launches per 10 seconds over the last hour, with ${b.bursts.length} bursts flagged`}
                  startLabel="60 min ago"
                />
              </div>
              <div className="statrow -mx-[22px] mt-3.5">
                <div>
                  <span>Launches today</span>
                  <b>{formatInt(brief.v.launchesToday)}</b>
                </div>
                <div>
                  <span>Per minute</span>
                  <b>{formatInt(brief.v.perMinute)}</b>
                </div>
                <div>
                  <span>Bursts published</span>
                  <b>{formatInt(tr.seismo.published)}</b>
                </div>
                <div>
                  <span>Largest, last hour</span>
                  <b>{brief.v.largestHour != null ? `M${brief.v.largestHour.toFixed(1)}` : '—'}</b>
                </div>
              </div>
            </article>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-10 min-[1024px]:sticky min-[1024px]:top-[84px]">
          {panel && (
            <aside className="panel" aria-labelledby="lb">
              <div className="k">Latest burst</div>
              <h2 id="lb" className="mt-1.5 mb-1 text-[26px] font-[560] tracking-[-0.03em]">
                {panel.label}
              </h2>
              <div className="text-[13px] text-ink-3">
                Detected <Time ms={panel.detectedAt} mode="datetime" />
              </div>
              {panel.receipt?.status === 'confirmed' ? (
                <Link
                  href={`/receipts/${panel.id}`}
                  className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-[560] text-ink-2"
                >
                  <span className="dot bg-green" />
                  Recorded on Solana
                </Link>
              ) : (
                <span className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-[560] text-ink-2">
                  Recording on Solana
                </span>
              )}
              <div className="my-5 grid grid-cols-2 gap-3 border-y border-rule py-[18px]">
                <div>
                  <b className="num text-[40px]">{panel.magnitude.toFixed(1)}</b>
                  <sup className="relative top-1 ml-0.5 align-top text-[14px] text-ink-3">M</sup>
                  <small className="mt-1.5 block text-[12px] text-ink-3">Magnitude</small>
                </div>
                <div>
                  <b className="num text-[40px]">{panel.distinctCreators}</b>
                  <sup className="relative top-1 ml-1 align-top text-[14px] text-ink-3">
                    of {panel.tokenCount}
                  </sup>
                  <small className="mt-1.5 block text-[12px] text-ink-3">Distinct creators</small>
                </div>
              </div>
              <div className="mb-1.5 flex justify-between text-[13px] font-medium">
                Original against copycats
                <span className="font-normal text-ink-3">
                  Since <Time ms={panel.detectedAt} />
                </span>
              </div>
              {series.filter((p) => p.original != null).length > 1 ? (
                <LineChart
                  height={150}
                  color="#242424"
                  area="rgba(17,17,17,.05)"
                  zero
                  points={series.filter((p) => p.original != null).map((p) => ({ t: p.t, v: p.original! }))}
                  compare={{
                    points: series.filter((p) => p.copycats != null).map((p) => ({ t: p.t, v: p.copycats! })),
                    label: `Copycats ${formatPct(series.filter((p) => p.copycats != null).at(-1)?.copycats ?? 0, { sign: true, digits: 0 })}`,
                  }}
                  tag={`${formatPct(series.filter((p) => p.original != null).at(-1)!.original!, { sign: true, digits: 0 })} now`}
                  xLabels={[
                    { t: panel.detectedAt, label: <Time ms={panel.detectedAt} /> },
                    { t: series.at(-1)!.t, label: <Time ms={series.at(-1)!.t} /> },
                  ]}
                  ariaLabel="Price change of the original against the copycats' average since detection"
                />
              ) : (
                <p className="text-[13px] text-ink-3">
                  Prices since detection appear after the first pool snapshot.
                </p>
              )}
              <div className="mt-[18px] mb-5 flex gap-2.5">
                <Link className="btn btn-green h-12 flex-1" href={`/seismograph/${panel.id}`}>
                  See the burst
                </Link>
                <WatchButton
                  icon
                  item={{ key: `burst:${panel.id}`, label: panel.label, href: `/seismograph/${panel.id}` }}
                  label="Watch this burst"
                  className="icon-btn !h-12 !w-12"
                />
              </div>
              {themeBand && (
                <div className="hr pt-4">
                  <div className="mb-1.5 flex justify-between text-[13px] font-medium">
                    Launches in this theme
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-[560] text-coral-ink">
                      <span className="dot bg-coral" />
                      Burst window
                    </span>
                  </div>
                  <ThemeBars counts={themeBand.counts} />
                  <div className="mt-2 flex justify-between text-[13px] text-ink-3">
                    <Time ms={themeBand.start} />
                    <Time ms={themeBand.end} />
                  </div>
                </div>
              )}
            </aside>
          )}
          <TrackRecordList
            rows={[
              {
                call: 'Burst trended on GeckoTerminal within 6 h',
                r: tr.seismo.trended,
                compared:
                  lead != null
                    ? `Median lead ${formatDuration(lead * 60_000)}`
                    : 'Lead time not measured yet',
              },
              {
                call: 'Original graduated within 24 h',
                r: tr.seismo.graduated,
                digits: 1,
                compared:
                  tr.seismo.baseRate.p != null
                    ? `${(tr.seismo.baseRate.p * 100).toFixed(1)}% of all launches`
                    : 'Base rate not measured yet',
              },
              {
                call: 'Rift still above $10 net after 1 h',
                r: tr.street.aboveAfterHour,
                compared:
                  tr.street.medianDuration.median != null
                    ? `Median open ${formatDuration(tr.street.medianDuration.median * 60_000)}`
                    : `${tr.street.opened} rifts opened`,
              },
            ]}
          />
        </div>
      </div>
    </Shell>
  );
}

/** Small bar chart of a theme's launches, 1-minute groups, for the latest-burst panel. */
function ThemeBars({ counts }: { counts: number[] }) {
  const groups: number[] = [];
  for (let i = 0; i < counts.length; i += 6) groups.push(counts.slice(i, i + 6).reduce((s, c) => s + c, 0));
  const max = Math.max(1, ...groups);
  const w = 308 / Math.max(1, groups.length);
  return (
    <svg viewBox="0 0 308 92" width="100%" aria-hidden="true">
      {groups.map((g, i) => {
        const h = 4 + (g / max) * 80;
        return (
          <rect
            key={i}
            x={i * w + w * 0.2}
            y={90 - h}
            width={Math.max(2, w * 0.6)}
            height={h}
            rx="2"
            fill={g > 0 ? '#E5603A' : '#DADADA'}
          />
        );
      })}
    </svg>
  );
}
