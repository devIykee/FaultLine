import { formatDuration, formatPct } from '@faultline/core/format';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CoinSwitch } from '@/components/CoinSwitch';
import { Breadcrumb } from '@/components/Header';
import { Kept } from '@/components/Money';
import { PremiumChart } from '@/components/PremiumChart';
import { ReceiptChip } from '@/components/ReceiptChip';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { ConfidenceBadge, Icon, PremiumValue, plural, Term } from '@/components/ui';
import { VenueTable } from '@/components/VenueTable';
import { WatchButton } from '@/components/Watch';
import { CAUTION, PERSISTENT, WhyGap } from '@/components/WhyGap';
import { coinSymbol, currency, flag } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { getDb } from '@/server/db';
import { RANGES, type Range, riftPage } from '@/server/queries';
import { verdicts } from '@/server/verify';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ fiat: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const rangeParam = (v: unknown): Range => (v === '7d' || v === '30d' ? v : '24h');

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { fiat } = await params;
  const coin = coinParam((await searchParams).coin);
  const p = await riftPage(await getDb(), fiat, coin).catch(() => null);
  if (!p) return {};
  const og = `/api/og/rift/${p.fiat.toLowerCase()}${coin === 'tether' ? '' : `?coin=${coin}`}`;
  return {
    title: `${currency(p.fiat).country} ${coinSymbol(coin)} ${formatPct(p.rawPremium, { sign: true, digits: 1 })}`,
    description: `What ${coinSymbol(coin)} costs in ${currency(p.fiat).plural} against the global price.`,
    openGraph: { images: [{ url: og, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', images: [og] },
  };
}

export default async function CountryPage({ params, searchParams }: Props) {
  const { fiat } = await params;
  const sp = await searchParams;
  const coin = coinParam(sp.coin);
  const range = rangeParam(sp.range);
  const now = Date.now();
  const db = await getDb();
  const p = await riftPage(db, fiat, coin, range);
  if (!p) notFound();
  const c = currency(p.fiat);
  const sym = coinSymbol(coin);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  const lower = p.fiat.toLowerCase();
  const best = p.venues[0] ?? null;
  const open = p.rift && !p.rift.closedAt ? p.rift : null;
  const vd = p.rift?.receipt ? await verdicts(db, [p.rift.receipt.id]) : new Map();
  const exBase = `/street-rate/${lower}/exchange/`;
  const exHref = best ? `${exBase}${best.exchangeId}${q}` : null;
  const routable = coin !== 'bitcoin' && p.rawPremium > 0;
  const costPct = best ? best.costs.total / best.costs.size : null;
  const R = RANGES[range];
  const rangeHref = (r: Range) =>
    `/street-rate/${lower}?${new URLSearchParams({ ...(coin !== 'tether' ? { coin } : {}), ...(r !== '24h' ? { range: r } : {}) }).toString()}`;
  const status = open
    ? open.persistent
      ? 'Lasting rift'
      : 'Rift open'
    : p.rift?.closedAt
      ? 'Rift closed'
      : p.rawPremium >= 0
        ? 'No rift open'
        : 'Discount';
  const summary = `${sym} premium in ${c.country} at the best usable exchange over the last ${R.label}, from ${formatPct(Math.min(...p.series.map((s) => s.premium), 0), { sign: true, digits: 1 })} to ${formatPct(Math.max(...p.series.map((s) => s.premium), 0), { sign: true, digits: 1 })}; ${formatPct(p.rawPremium, { sign: true, digits: 1 })} now${costPct != null ? `, against costs of ${formatPct(costPct, { sign: false, digits: 1 })}` : ''}.`;

  return (
    <Shell>
      <Breadcrumb items={[{ label: 'Street Rate', href: `/street-rate${q}` }, { label: c.country }]} />
      <div className="grid grid-cols-1 items-start gap-4 min-[1024px]:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 min-[1024px]:col-span-8">
          <section className="card card-pad" aria-labelledby="t">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 id="t" className="page-title flex items-center gap-3">
                <span aria-hidden="true">{flag(p.fiat)}</span>
                {c.country}
              </h1>
              <CoinSwitch coin={coin} base={`/street-rate/${lower}`} />
            </div>
            <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-4">
              <div>
                <p className="t-label text-ink-3">
                  <Term k="premium">Premium</Term> at {best?.name ?? 'the best exchange'}
                </p>
                <PremiumValue p={p.rawPremium} className="t-display block" />
              </div>
              {routable && best && (
                <div>
                  <p className="t-label text-ink-3">
                    <Term k="kept">Kept</Term> before cash-out
                  </p>
                  <Kept
                    costs={best.costs}
                    depthUsd={best.depthDownUsd}
                    estimated={best.estimated}
                    className="block text-[32px] leading-[40px] font-medium"
                  />
                </div>
              )}
            </div>
            <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 t-label">
              <div className="flex items-center gap-2">
                <dt className="sr-only">Confidence</dt>
                <dd>
                  <ConfidenceBadge c={p.confidence} showReason />
                </dd>
              </div>
              <div className="flex items-center gap-1.5 text-ink-2">
                <dt className="text-ink-3">Status</dt>
                <dd>
                  {status}
                  {open && (
                    <>
                      {' '}
                      for {formatDuration(now - open.openedAt)}, since{' '}
                      <Time ms={open.openedAt} mode="clock" />
                    </>
                  )}
                  {!open && p.rift?.closedAt && (
                    <>
                      {' '}
                      <Time ms={p.rift.closedAt} mode="ago" />
                    </>
                  )}
                </dd>
              </div>
              {p.venues.length > 1 && (
                <div className="flex items-center gap-1.5 text-ink-2">
                  <dt className="text-ink-3">Median of {p.venues.length}</dt>
                  <dd>{formatPct(p.medianPremium, { sign: true, digits: 1 })}</dd>
                </div>
              )}
            </dl>
            <p className="mt-4 t-caption text-ink-3">
              {plural(p.venues.length, 'usable exchange')}
              {p.excluded.length ? `, ${p.excluded.length} excluded` : ''}. Reference rate 1 USD ={' '}
              {p.fxRef
                ? `${p.fxRef.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${p.fiat}`
                : 'not reported'}{' '}
              from CoinGecko. Prices <Time ms={p.takenAt} mode="ago" />.
            </p>
            {open?.persistent && (
              <p className="note mt-4">
                <Icon name="info" size={14} />
                {PERSISTENT}
              </p>
            )}
          </section>

          <section className="card card-pad" aria-labelledby="ch">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="ch" className="h2">
                  Premium,{' '}
                  {p.collectingSince ? (
                    <>
                      since <Time ms={p.collectingSince} mode={range === '24h' ? 'clock' : 'datetime'} />
                    </>
                  ) : (
                    `last ${R.label}`
                  )}
                </h2>
                <p className="sub">At the best usable exchange, with its cost line.</p>
              </div>
              <nav className="seg" aria-label="Chart range">
                {(['24h', '7d', '30d'] as Range[]).map((r) => (
                  <Link
                    key={r}
                    href={rangeHref(r)}
                    scroll={false}
                    aria-current={r === range ? 'page' : undefined}
                  >
                    {RANGES[r].label}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="mt-4">
              <PremiumChart
                points={p.series.map((s) => ({ t: s.t, v: s.premium, costPct: s.costPct }))}
                start={p.takenAt - R.ms}
                end={p.takenAt}
                costPct={costPct}
                costLabel="Costs at the best exchange"
                normal={p.normal}
                collectingSince={p.collectingSince}
                summary={summary}
                longSpan={range !== '24h'}
              />
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="ex">
            <h2 id="ex" className="h2">
              Exchanges quoting {p.fiat}
            </h2>
            <p className="sub mb-3">
              {best
                ? `Best of ${plural(p.venues.length, 'usable exchange')}: ${best.name}.`
                : 'No exchange passes the quote checks right now.'}{' '}
              Quotes with a spread over 2%, under $5,000 of <Term k="depth">depth</Term> or a last trade over
              15 minutes old are excluded.
            </p>
            <VenueTable venues={p.venues} excluded={p.excluded} fiat={p.fiat} base={exBase} query={q} />
            <p className="source">Exchange prices from CoinGecko tickers.</p>
          </section>

          <details className="reveal card card-pad">
            <summary className="flex min-h-[44px] items-center gap-2 h2">
              <svg className="chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M3.5 2 6.5 5l-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              Why this gap exists
            </summary>
            <div className="mt-3">
              <WhyGap />
            </div>
          </details>
        </div>

        <aside
          className="flex flex-col gap-4 max-[1023px]:order-first max-[1023px]:hidden min-[1024px]:sticky min-[1024px]:top-[104px] min-[1024px]:col-span-4"
          aria-label="Best route"
        >
          {routePanel()}
        </aside>
        <div className="min-[1024px]:hidden max-[1023px]:order-[1]">{routePanel()}</div>
      </div>
    </Shell>
  );

  function routePanel() {
    return (
      <div className="panel">
        <p className="t-label text-ink-3">Best route</p>
        {best && exHref ? (
          <>
            <p className="mt-1 t-h3">
              {best.name}
              {routable && (
                <>
                  , keeps{' '}
                  <Kept
                    costs={best.costs}
                    depthUsd={best.depthDownUsd}
                    estimated={best.estimated}
                    sign={false}
                  />
                </>
              )}
            </p>
            <p className="mt-1 t-label text-ink-3">
              {routable
                ? 'Before cash-out, on your amount.'
                : coin === 'bitcoin'
                  ? 'BTC has no route over Solana.'
                  : 'This is a discount. Faultline routes premiums only.'}
            </p>
            <Link className="btn btn-primary mt-4 w-full" href={exHref}>
              See the route
            </Link>
          </>
        ) : (
          <p className="mt-1 t-small text-ink-2">No exchange passes the quote checks right now.</p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <WatchButton
            item={{
              key: `rift:${coin}:${p!.fiat}`,
              label: `${c.country} ${sym}`,
              href: `/street-rate/${lower}${q}`,
            }}
            className="btn btn-outline"
          />
          <Link
            className="btn btn-outline"
            href={exHref ? `${exHref}${exHref.includes('?') ? '&' : '?'}tab=alert#act` : '/alerts'}
          >
            <Icon name="bell" />
            Alert
          </Link>
        </div>
        <p className="note mt-4">
          <Icon name="info" size={14} />
          {CAUTION}
        </p>
        {p!.rift?.receipt && (
          <div className="mt-4">
            <ReceiptChip
              id={p!.rift.receipt.id}
              verdict={vd.get(p!.rift.receipt.id)}
              cluster={p!.rift.receipt.cluster}
            />
          </div>
        )}
      </div>
    );
  }
}
