import { burstConfidence, type Confidence, minScoredCalls } from '@faultline/core';
import { formatDuration, formatInt } from '@faultline/core/format';
import Link from 'next/link';
import { TodayGlobe } from '@/components/globe/TodayGlobe';
import { Kept } from '@/components/Money';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { ConfidenceBadge, EmptyState, Icon, PremiumValue, plural, Term } from '@/components/ui';
import { MapLegend, WorldMap } from '@/components/WorldMap';
import { coinSymbol, flag } from '@/lib/currencies';
import { getDb } from '@/server/db';
import { streetRateVisible } from '@/server/features';
import { type CurrencyRow, recentBursts, streetRate, themesNow, trackRecord, vitals } from '@/server/queries';

export const dynamic = 'force-dynamic';

const STAGE_NOTE = {
  Forming: 'Launches picking up, not a burst yet',
  Burst: 'Passed the burst checks',
  Cooling: 'Burst ended within the hour',
} as const;

export default async function Today() {
  const db = await getDb();
  const now = Date.now();
  const coin = 'tether';
  // An admin can switch Street Rate off (/admin): then Today is the Seismograph alone.
  const showStreet = await streetRateVisible();
  const [sr, bursts, day, themes, tr, v] = await Promise.all([
    showStreet ? streetRate(db, coin) : Promise.resolve({ rows: [] as CurrencyRow[], takenAt: null }),
    recentBursts(db, { sinceMs: now - 60 * 60_000, limit: 50 }),
    showStreet ? Promise.resolve([]) : recentBursts(db, { sinceMs: now - 24 * 3600_000, limit: 5 }),
    themesNow(db, now),
    trackRecord(db, now),
    vitals(db, now),
  ]);
  const sym = coinSymbol(coin);
  const open = sr.rows.filter((r) => r.rift).sort((a, b) => (b.netOn1000 ?? -1e9) - (a.netOn1000 ?? -1e9));
  const graded = bursts.map((b) => ({
    b,
    c: burstConfidence({
      tokens: b.tokenCount,
      creators: b.distinctCreators,
      magnitude: b.magnitude,
      published: true,
    }),
  }));

  // The hero is the best High or Medium signal; Low never leads.
  const rank = (c: Confidence) => (c.grade === 'high' ? 2 : c.grade === 'medium' ? 1 : 0);
  const riftPick = open.filter((r) => r.confidence.grade !== 'low' && r.rawPremium > 0)[0] ?? null;
  const burstPick =
    graded.filter((x) => x.c.grade !== 'low').sort((a, b) => b.b.magnitude - a.b.magnitude)[0] ?? null;
  const hero: { kind: 'rift'; r: CurrencyRow } | { kind: 'burst'; x: NonNullable<typeof burstPick> } | null =
    riftPick && (!burstPick || rank(riftPick.confidence) >= rank(burstPick.c))
      ? { kind: 'rift', r: riftPick }
      : burstPick
        ? { kind: 'burst', x: burstPick }
        : null;

  // Never lead with a zero.
  const rifts = plural(open.length, 'rift');
  const bh = plural(bursts.length, 'launch burst');
  const headline = !showStreet
    ? bursts.length
      ? `${bh} in the last hour.`
      : `Launches are flowing at ${formatInt(v.perMinute)} a minute. No bursts in the last hour.`
    : open.length && bursts.length
      ? `${rifts} open and ${bh} in the last hour.`
      : open.length
        ? `${rifts} open. No launch bursts in the last hour.`
        : bursts.length
          ? `${bh} in the last hour. No rifts open.`
          : `Launches are flowing at ${formatInt(v.perMinute)} a minute. No rifts or bursts right now.`;
  const scored = tr.seismo.trended.n + (showStreet ? tr.street.aboveAfterHour.n : 0);

  return (
    <Shell>
      <h1 className="page-title max-w-[820px]">{headline}</h1>
      <p className="mt-2 t-body text-ink-2">
        {showStreet
          ? `Street Rate for ${sym} and the Solana launch Seismograph.`
          : 'The Solana launch Seismograph: bursts of look-alike tokens, found as they form.'}{' '}
        Updated <Time ms={now} mode="clock" />.
      </p>

      <div className="mt-6 grid grid-cols-1 items-start gap-4 min-[1024px]:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 min-[1024px]:col-span-8">
          {hero?.kind === 'rift' && (
            <section className="card card-pad" aria-labelledby="hero">
              <p className="t-label text-ink-3">Best signal now</p>
              <h2 id="hero" className="mt-1 t-h2 flex items-center gap-2">
                <span aria-hidden="true">{flag(hero.r.fiat)}</span>
                Rift, {hero.r.country} {sym}
              </h2>
              <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-3">
                <div>
                  <p className="t-label text-ink-3">
                    <Term k="kept">Kept</Term> before cash-out at {hero.r.bestExchangeName}
                  </p>
                  <Kept
                    costs={hero.r.costs}
                    depthUsd={hero.r.depthUsd}
                    estimated={hero.r.estimated}
                    className="t-display block"
                  />
                </div>
                <div>
                  <p className="t-label text-ink-3">
                    <Term k="premium">Premium</Term>
                  </p>
                  <PremiumValue
                    p={hero.r.rawPremium}
                    className="block text-[32px] leading-[40px] font-medium"
                  />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 t-label text-ink-2">
                <ConfidenceBadge c={hero.r.confidence} showReason />
                <span>Open for {formatDuration(now - hero.r.rift!.openedAt)}</span>
              </div>
              <Link
                className="btn btn-primary mt-5"
                href={`/street-rate/${hero.r.fiat.toLowerCase()}/exchange/${hero.r.bestExchangeId}`}
              >
                See the route
              </Link>
            </section>
          )}
          {hero?.kind === 'burst' && (
            <section className="card card-pad" aria-labelledby="hero">
              <p className="t-label text-ink-3">Best signal now</p>
              <h2 id="hero" className="mt-1 t-h2">
                Burst, {hero.x.b.label}
              </h2>
              <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-3">
                <div>
                  <p className="t-label text-ink-3">
                    <Term k="magnitude">Magnitude</Term>
                  </p>
                  <span className="num t-display block">M{hero.x.b.magnitude.toFixed(1)}</span>
                </div>
                <div>
                  <p className="t-label text-ink-3">Tokens, creators</p>
                  <span className="num block text-[32px] leading-[40px] font-medium">
                    {hero.x.b.tokenCount}, {hero.x.b.distinctCreators}
                  </span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 t-label text-ink-2">
                <ConfidenceBadge c={hero.x.c} showReason />
                <span>
                  Detected <Time ms={hero.x.b.detectedAt} mode="ago" />
                </span>
              </div>
              <Link className="btn btn-primary mt-5" href={`/seismograph/${hero.x.b.id}`}>
                See the burst
              </Link>
            </section>
          )}

          {!showStreet && (
            <section className="card card-pad" aria-labelledby="recent">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="recent" className="h2">
                  Bursts in the last 24 hours
                </h2>
                <Link className="link t-label" href="/seismograph">
                  Open the Seismograph
                </Link>
              </div>
              {day.length ? (
                <ul className="mt-2">
                  {day.map((b) => (
                    <li key={b.id} className="border-b border-rule last:border-0">
                      <Link
                        href={`/seismograph/${b.id}`}
                        className="grid min-h-[52px] grid-cols-[1fr_auto] items-center gap-x-4 py-2 hover:bg-[var(--surface-2)]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate t-small font-medium">{b.label}</span>
                          <span className="block t-caption text-ink-3">
                            {plural(b.tokenCount, 'token')} from {plural(b.distinctCreators, 'creator')},
                            detected <Time ms={b.detectedAt} mode="ago" />
                          </span>
                        </span>
                        <span className="num t-small font-medium">M{b.magnitude.toFixed(1)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-3">
                  <EmptyState
                    title="No bursts in the last 24 hours"
                    line="A burst is published when a theme's launch rate jumps well above normal, from enough different creators."
                    action={
                      <Link className="btn btn-outline btn-sm" href="/seismograph">
                        Watch the Seismograph
                      </Link>
                    }
                  />
                </div>
              )}
            </section>
          )}

          {showStreet && (
            <section className="card card-pad" aria-labelledby="rifts">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="rifts" className="h2">
                  Open rifts
                </h2>
                <Link className="link t-label" href="/street-rate">
                  See all {plural(sr.rows.length, 'currency', 'currencies')}
                </Link>
              </div>
              {open.length ? (
                <ul className="mt-2">
                  {open.slice(0, 5).map((r) => (
                    <li key={r.fiat} className="border-b border-rule last:border-0">
                      <Link
                        href={`/street-rate/${r.fiat.toLowerCase()}`}
                        className="grid min-h-[52px] grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1 py-2 hover:bg-[var(--surface-2)] max-sm:grid-cols-[1fr_auto]"
                      >
                        <span className="min-w-0 t-small font-medium">
                          <span aria-hidden="true">{flag(r.fiat)}</span> {r.country}{' '}
                          <span className="t-caption font-normal text-ink-3">
                            {sym}, open for {formatDuration(now - r.rift!.openedAt)}
                          </span>
                        </span>
                        <span className="max-sm:hidden">
                          <ConfidenceBadge c={r.confidence} />
                        </span>
                        <span className="text-right">
                          <PremiumValue p={r.rawPremium} className="block t-small" />
                          <Kept
                            costs={r.costs}
                            depthUsd={r.depthUsd}
                            estimated={r.estimated}
                            className="t-caption"
                          />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-3">
                  <EmptyState
                    title="No rifts open"
                    line="A rift opens when a gap leaves at least $10 per $1,000 after every cost for 15 minutes."
                    action={
                      <Link className="btn btn-outline btn-sm" href="/street-rate">
                        See every currency
                      </Link>
                    }
                  />
                </div>
              )}
            </section>
          )}

          <section className="card card-pad" aria-labelledby="tr">
            <h2 id="tr" className="h2">
              Track record
            </h2>
            {scored < minScoredCalls ? (
              <p className="mt-1 t-small text-ink-2">
                Too early to score: {scored} of {minScoredCalls} calls needed. Every call is already recorded
                on Solana.
              </p>
            ) : (
              <p className="mt-1 t-small text-ink-2">
                {plural(scored, 'scored call')}. Bursts trended within 6 h{' '}
                {tr.seismo.trended.p != null ? `${Math.round(tr.seismo.trended.p * 100)}%` : 'not yet'} of the
                time.
              </p>
            )}
            <Link className="link mt-2 inline-block t-label" href="/track-record">
              See the track record
            </Link>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4 min-[1024px]:col-span-4">
          <section className="card card-pad" aria-labelledby="sg">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="sg" className="h2">
                Seismograph
              </h2>
              <span className="t-caption text-ink-3">{formatInt(v.perMinute)} launches a minute</span>
            </div>
            <p className="sub">Busiest themes in the last 10 minutes.</p>
            {themes.length ? (
              <ol className="mt-2">
                {themes.map((t) => {
                  const body = (
                    <>
                      <span className="min-w-0">
                        <span className="block truncate t-small font-medium">{t.label}</span>
                        <span className="block t-caption text-ink-3">{STAGE_NOTE[t.stage]}</span>
                      </span>
                      <span className="text-right">
                        <span
                          className={`badge ${t.stage === 'Burst' ? 'badge-warn' : t.stage === 'Cooling' ? 'badge-muted' : 'badge-medium'}`}
                        >
                          {t.stage}
                          {t.magnitude != null ? ` M${t.magnitude.toFixed(1)}` : ''}
                        </span>
                        <span className="block t-caption text-ink-3">
                          {plural(t.last10, 'launch', 'launches')}
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={t.themeId} className="border-b border-rule last:border-0">
                      {t.burstId ? (
                        <Link
                          href={`/seismograph/${t.burstId}`}
                          className="flex min-h-[52px] items-center justify-between gap-3 py-2"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="flex min-h-[52px] items-center justify-between gap-3 py-2">
                          {body}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="mt-2 t-small text-ink-2">
                No theme has more than one launch in the last 10 minutes.
              </p>
            )}
            <Link className="link mt-3 inline-flex items-center gap-1 t-label" href="/seismograph">
              Open the Seismograph
              <Icon name="chevron" size={12} />
            </Link>
          </section>

          {showStreet && (
            <TodayGlobe
              rows={sr.rows}
              coin={coin}
              now={now}
              fallback={
                <>
                  <WorldMap rows={sr.rows} coin={coin} title={`Premium for ${sym} by country`} />
                  <MapLegend />
                </>
              }
            />
          )}
        </div>
      </div>
    </Shell>
  );
}
