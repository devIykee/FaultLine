import { formatCompactUsd, formatDuration, formatPct, formatPrice } from '@faultline/core/format';
import { riftScoring } from '@faultline/core/receipt';
import { ROUTE_MINT } from '@faultline/solana/mints';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ActDock } from '@/components/ActDock';
import { ActPanel, type Tab } from '@/components/ActPanel';
import { Breadcrumb } from '@/components/Header';
import { CostLadder, Kept } from '@/components/Money';
import { PremiumChart } from '@/components/PremiumChart';
import { ReceiptChip } from '@/components/ReceiptChip';
import { RouteTab } from '@/components/RouteTab';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { ConfidenceBadge, Icon, PremiumValue, plural, Term } from '@/components/ui';
import { CAUTION } from '@/components/WhyGap';
import { coinSymbol, currency, flag } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { getDb } from '@/server/db';
import { exchangePage } from '@/server/queries';
import { verdicts } from '@/server/verify';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ fiat: string; exchangeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { fiat, exchangeId } = await params;
  const p = await exchangePage(await getDb(), fiat, exchangeId, coinParam((await searchParams).coin)).catch(
    () => null,
  );
  return p ? { title: `${p.venue.name}, ${currency(p.fiat).country}` } : {};
}

export default async function ExchangePage({ params, searchParams }: Props) {
  const { fiat, exchangeId } = await params;
  const sp = await searchParams;
  const coin = coinParam(sp.coin);
  const initial: Tab = sp.tab === 'alert' ? 'alert' : sp.tab === 'watch' ? 'watch' : 'first';
  const now = Date.now();
  const db = await getDb();
  const p = await exchangePage(db, fiat, exchangeId, coin, now);
  if (!p) notFound();
  const v = p.venue;
  const c = currency(p.fiat);
  const sym = coinSymbol(coin);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  const lower = p.fiat.toLowerCase();
  const riftHref = `/street-rate/${lower}${q}`;
  const href = `/street-rate/${lower}/exchange/${v.exchangeId}${q}`;
  const k = v.costs;
  const mint = ROUTE_MINT[coin] ?? null;
  const open = p.rift && !p.rift.closedAt ? p.rift : null;
  const usable = !v.excluded;
  const blocked = !mint
    ? 'BTC has no route over Solana. Faultline shows the gap without one.'
    : v.rawPremium <= 0
      ? 'This is a discount, so selling here leaves less than the global price. Faultline routes premiums only.'
      : !usable
        ? `${v.name} is excluded right now (${v.excluded!.replace(/^Excluded: /, '').toLowerCase()}), so Faultline doesn't route to it.`
        : null;
  const why = !usable
    ? `Excluded from the premium: ${v.excluded!.toLowerCase()}.`
    : p.rank === 1
      ? `Keeps the most after costs of the ${plural(p.venueCount, 'usable exchange')} quoting ${p.fiat}.`
      : `Number ${p.rank} of ${p.venueCount} usable exchanges quoting ${p.fiat}, by what your amount keeps after costs.`;
  const steps = [
    {
      title: coin === 'solana' ? 'Start with SOL in your wallet' : `Buy ${sym} with SOL on Jupiter`,
      note:
        coin === 'solana' ? 'Nothing to swap for this coin.' : 'Faultline does this step with your wallet.',
    },
    {
      title: `Send ${sym} to ${v.name} over Solana`,
      note: `Check that ${v.name} accepts ${sym} deposits on the Solana network.`,
    },
    { title: `Sell ${sym} for ${c.plural}`, note: `At the local price on ${v.name}.` },
    { title: `Turn ${c.plural} back into dollars`, note: "Faultline can't do this step for you." },
  ];
  const gapPts = p.series.map((s) => ({ t: s.t, v: s.gap }));
  const costPct = k.total / k.size;
  const vd = p.rift?.receipt ? await verdicts(db, [p.rift.receipt.id]) : new Map();
  const spreadNote =
    v.spreadPct == null
      ? 'Not reported, counted as 0'
      : `${formatPct(v.spreadPct / 100, { sign: false, digits: 2 })}, the full spread`;
  const name = `${v.name} ${p.fiat}`;

  return (
    <Shell>
      <Breadcrumb
        items={[
          { label: 'Street Rate', href: `/street-rate${q}` },
          { label: c.country, href: riftHref },
          { label: v.name },
        ]}
      />
      <div className="grid grid-cols-1 items-start gap-4 min-[1024px]:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 min-[1024px]:col-span-8">
          <section className="card card-pad" aria-labelledby="t">
            <p className="t-label text-ink-3">
              <span aria-hidden="true">{flag(p.fiat)}</span> {sym} for {c.plural}
            </p>
            <h1 id="t" className="page-title mt-1">
              {v.name}
            </h1>
            <p className="mt-2 max-w-[560px] t-body text-ink-2">{why}</p>
            <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-4">
              <div>
                <p className="t-label text-ink-3">
                  <Term k="kept">Kept</Term> before cash-out
                </p>
                <Kept
                  costs={k}
                  depthUsd={v.depthDownUsd}
                  estimated={v.estimated}
                  className="t-display block"
                />
              </div>
              <div>
                <p className="t-label text-ink-3">
                  <Term k="premium">Gap</Term> here
                </p>
                <PremiumValue p={v.rawPremium} className="block text-[32px] leading-[40px] font-medium" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 t-label text-ink-2">
              <ConfidenceBadge c={p.confidence} showReason />
              <span>
                {open ? (
                  <>
                    Rift open for {formatDuration(now - open.openedAt)}, since{' '}
                    <Time ms={open.openedAt} mode="clock" />
                  </>
                ) : p.rift?.closedAt ? (
                  <>
                    Rift closed <Time ms={p.rift.closedAt} mode="ago" />
                  </>
                ) : (
                  'No rift open'
                )}
              </span>
            </div>
            <dl className="stats mt-5">
              <div>
                <dt>Price in {p.fiat}</dt>
                <dd>{v.last.toLocaleString('en-US', { maximumFractionDigits: 2 })}</dd>
              </div>
              <div>
                <dt>Local price in USD</dt>
                <dd>{formatPrice(v.lastUsd)}</dd>
              </div>
              <div>
                <dt>
                  <Term k="spread">Spread</Term>
                </dt>
                <dd>
                  {v.spreadPct == null
                    ? 'Not reported'
                    : formatPct(v.spreadPct / 100, { sign: false, digits: 2 })}
                </dd>
              </div>
              <div>
                <dt>
                  <Term k="depth">Depth to move price 2%</Term>
                </dt>
                <dd>{v.depthDownUsd == null ? 'Not reported' : formatCompactUsd(v.depthDownUsd)}</dd>
              </div>
              <div>
                <dt>Volume, 24 h</dt>
                <dd>{formatCompactUsd(v.volumeUsd)}</dd>
              </div>
            </dl>
          </section>

          <section className="card card-pad" aria-labelledby="costs">
            <h2 id="costs" className="h2">
              What your amount keeps
            </h2>
            <p className="sub mb-2">
              Every cost from start to finish. Change your amount in the bar at the top.
            </p>
            <CostLadder
              costs={k}
              depthUsd={v.depthDownUsd}
              premium={v.rawPremium}
              fiat={p.fiat}
              coinSymbol={sym}
              spreadNote={spreadNote}
              tradingEstimated={v.estimated}
              estimated={v.estimated}
              swapLabel={coin === 'solana' ? 'No swap needed for SOL' : `SOL to ${sym}, about 0.1%`}
            />
          </section>

          <section className="card card-pad" aria-labelledby="ch">
            <h2 id="ch" className="h2">
              Gap on {v.name},{' '}
              {p.collectingSince ? (
                <>
                  since <Time ms={p.collectingSince} mode="clock" />
                </>
              ) : (
                'last 24 h'
              )}
            </h2>
            <p className="sub mb-3">
              The local price in dollars against the global price, with the cost line.
            </p>
            <PremiumChart
              points={gapPts.map((x) => ({ t: x.t, v: x.v }))}
              start={p.takenAt - 24 * 3_600_000}
              end={p.takenAt}
              costPct={costPct}
              costLabel="Costs"
              normal={null}
              collectingSince={p.collectingSince}
              summary={`Gap on ${v.name} over the last 24 hours, ${formatPct(v.rawPremium, { sign: true, digits: 1 })} now, against costs of ${formatPct(costPct, { sign: false, digits: 1 })}.`}
            />
            <p className="source">
              Exchange prices from CoinGecko tickers, <Time ms={p.takenAt} mode="ago" />
              {p.fxRef
                ? `. Reference rate 1 USD = ${p.fxRef.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${p.fiat}.`
                : '.'}
            </p>
          </section>

          <details className="reveal card card-pad">
            <summary className="flex min-h-[44px] items-center gap-2 h2">
              <svg className="chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M3.5 2 6.5 5l-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              How this rift is scored
            </summary>
            <div className="mt-3 t-small text-ink-2">
              <p>
                A rift closes after {riftScoring.closesWhen.snapshotsInARow} five-minute snapshots in a row
                under ${riftScoring.closesWhen.netUnder} kept on $
                {riftScoring.closesWhen.onSize.toLocaleString('en-US')}. The rules are written into the rift's
                Solana receipt when it opens, so they can't change after the fact.
              </p>
              {p.rift && (
                <dl className="stats mt-4">
                  <div>
                    <dt>Status</dt>
                    <dd>{p.check?.status === 'closed' ? 'Closed' : 'Open'}</dd>
                  </div>
                  <div>
                    <dt>Open for</dt>
                    <dd>{formatDuration(p.check?.durationMs ?? 0)}</dd>
                  </div>
                  <div>
                    <dt>Peak kept on $1,000</dt>
                    <dd>${p.rift.peakNet.toFixed(0)}</dd>
                  </div>
                </dl>
              )}
            </div>
          </details>
        </div>

        <div className="min-[1024px]:col-span-4">
          <ActDock
            cta="Route, watch, alert"
            summary={
              <>
                <span className="block t-caption text-ink-3">Kept before cash-out</span>
                <Kept costs={k} depthUsd={v.depthDownUsd} estimated={v.estimated} className="t-h3" />
              </>
            }
          >
            <ActPanel
              initial={initial}
              firstLabel="Route"
              first={
                <RouteTab
                  steps={steps}
                  solPriceUsd={p.solPriceUsd}
                  outputMint={coin === 'solana' ? null : mint}
                  outputSymbol={sym}
                  storageKey={`${coin}:${p.fiat}:${v.exchangeId}`}
                  blocked={blocked ?? (coin === 'solana' ? 'You already hold SOL: start with step 2.' : null)}
                />
              }
              watch={{
                key: `exchange:${coin}:${p.fiat}:${v.exchangeId}`,
                label: `${v.name}, ${p.fiat}`,
                href,
              }}
              alerts={{
                name,
                href,
                choices: [
                  {
                    kind: 'gap_above',
                    label: 'The gap passes',
                    unit: 'pct',
                    start: Math.max(0.01, Math.round((v.rawPremium + 0.01) * 1000) / 1000),
                  },
                  {
                    kind: 'net_above',
                    label: 'Kept passes',
                    unit: 'usd',
                    start: Math.max(10, Math.ceil((k.net + 10) / 5) * 5),
                  },
                  { kind: 'rift_closes', label: 'The rift closes' },
                ],
                source: `/api/street-rate/${lower}/exchanges/${v.exchangeId}?coin=${coin}`,
                base: v.rawPremium,
              }}
              footer={
                <>
                  <p className="note">
                    <Icon name="info" size={14} />
                    {CAUTION}
                  </p>
                  {p.rift?.receipt && (
                    <div className="mt-3">
                      <ReceiptChip
                        id={p.rift.receipt.id}
                        verdict={vd.get(p.rift.receipt.id)}
                        cluster={p.rift.receipt.cluster}
                      />
                    </div>
                  )}
                </>
              }
            />
          </ActDock>
        </div>
      </div>
    </Shell>
  );
}
