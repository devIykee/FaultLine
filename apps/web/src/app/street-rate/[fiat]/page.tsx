import { formatDuration, formatInt, formatPct, formatPrice, formatUsd } from '@faultline/core/format';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CoinSwitch } from '@/components/CoinSwitch';
import { Breadcrumb } from '@/components/Journey';
import { LineChart } from '@/components/LineChart';
import { ReceiptNote } from '@/components/ReceiptNote';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { WatchButton } from '@/components/Watch';
import { CAUTION, PERSISTENT, WhyGap } from '@/components/WhyGap';
import { coinSymbol, currency } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { getDb } from '@/server/db';
import { riftPage } from '@/server/queries';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ fiat: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { fiat } = await params;
  const coin = coinParam((await searchParams).coin);
  const p = await riftPage(await getDb(), fiat, coin).catch(() => null);
  if (!p) return {};
  const og = `/api/og/rift/${p.fiat.toLowerCase()}${coin === 'tether' ? '' : `?coin=${coin}`}`;
  return {
    title: `${currency(p.fiat).country} ${formatPct(p.rawPremium, { sign: true, digits: 1 })}`,
    description: `What ${coinSymbol(coin)} costs in ${currency(p.fiat).plural} against the global price.`,
    openGraph: { images: [{ url: og, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', images: [og] },
  };
}

export default async function RiftPage({ params, searchParams }: Props) {
  const { fiat } = await params;
  const coin = coinParam((await searchParams).coin);
  const now = Date.now();
  const p = await riftPage(await getDb(), fiat, coin);
  if (!p) notFound();
  const c = currency(p.fiat);
  const sym = coinSymbol(coin);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  const best = p.venues[0] ?? null;
  const open = p.rift && !p.rift.closedAt ? p.rift : null;
  const pct = formatPct(Math.abs(p.rawPremium), { sign: false, digits: 1 });
  const days = open ? Math.max(1, Math.floor((now - open.openedAt) / 86_400_000)) : 0;
  const summary = open?.persistent
    ? `${sym} has cost about ${pct} more in ${c.plural} for ${days} ${days === 1 ? 'day' : 'days'}. A gap that lasts usually means money can't move freely, so read it as currency stress, not a trade.`
    : p.rawPremium >= 0
      ? `${sym} costs ${pct} more in ${c.plural} than the global price.${best ? ` After costs, $1,000 nets about ${formatUsd(best.costs.net, { digits: 2 })} at the best exchange.` : ''}`
      : `${sym} costs ${pct} less in ${c.plural} than the global price. Faultline routes premiums only, so there's no route for a discount yet.`;
  const reaction =
    open && p.openPremium != null
      ? `Since the rift opened at ${'{t}'}, the gap has ${Math.abs(p.rawPremium - p.openPremium) < 0.001 ? 'held at' : p.rawPremium > p.openPremium ? `widened from ${formatPct(p.openPremium, { sign: false, digits: 1 })} to` : `narrowed from ${formatPct(p.openPremium, { sign: false, digits: 1 })} to`} ${formatPct(p.rawPremium, { sign: false, digits: 1 })}.`
      : null;
  const [rBefore, rAfter] = reaction ? reaction.split('{t}') : ['', ''];
  const costPct = best ? best.costs.total / best.costs.size : null;
  const vals = p.series.map((s) => s.premium);
  const vmax = Math.max(0.01, ...vals, costPct ?? 0);
  const vmin = Math.min(0, ...vals);
  const pts = p.series.map((s) => ({ t: s.t, v: s.premium }));
  const exHref = best ? `/street-rate/${p.fiat.toLowerCase()}/exchange/${best.exchangeId}${q}` : null;
  const routable = coin !== 'bitcoin' && p.rawPremium > 0;

  return (
    <Shell
      section="street-rate"
      vitals={[
        { label: 'Premium', value: formatPct(p.rawPremium, { sign: true, digits: 1 }) },
        { label: 'Net on $1,000', value: best ? formatUsd(best.costs.net, { sign: true, digits: 2 }) : '—' },
        { label: 'Open for', value: open ? formatDuration(now - open.openedAt) : 'Not open' },
        { label: 'Exchanges', value: formatInt(p.venues.length) },
      ]}
      journey={{
        current: [2, 3],
        links: { 1: '/', 2: '#investigate', 3: '#connect', ...(exHref ? { 4: exHref } : {}) },
      }}
    >
      <Breadcrumb
        items={[{ label: 'Signals', href: `/street-rate${q}` }, { label: `${c.country}, ${sym}` }]}
      />
      <div className="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_352px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section id="investigate" className="card overflow-hidden px-[22px] pt-6" aria-labelledby="t">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="kind">
                <span className={`pill ${p.rawPremium >= 0 ? 'pill-coral' : 'pill-blue'}`}>
                  <span className={`dot ${p.rawPremium >= 0 ? 'bg-coral' : 'bg-blue'}`} />
                  {open
                    ? open.persistent
                      ? 'Lasting rift'
                      : 'Price rift'
                    : p.rawPremium >= 0
                      ? 'Price gap'
                      : 'Discount'}
                </span>
                {open ? (
                  <>
                    open for {formatDuration(now - open.openedAt)}, since{' '}
                    <Time ms={open.openedAt} mode={now - open.openedAt > 86_400_000 ? 'datetime' : 'clock'} />
                  </>
                ) : (
                  'no rift open'
                )}
              </p>
              <CoinSwitch coin={coin} base={`/street-rate/${p.fiat.toLowerCase()}`} />
            </div>
            <div className="mt-4 grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <h1 id="t" className="page-title">
                  {c.country}
                </h1>
                <p className="mt-3 max-w-[540px] text-[15px] text-ink-2">{summary}</p>
              </div>
              <div>
                <b className="num big72">{formatPct(p.rawPremium, { sign: true, digits: 1 })}</b>
                <p className="mt-2 text-[12.5px] text-ink-3">
                  Middle of {p.venues.length} {p.venues.length === 1 ? 'exchange' : 'exchanges'}, before costs
                </p>
              </div>
            </div>
            {open?.persistent && <p className="callout mt-5">{PERSISTENT}</p>}
            <div className="statrow -mx-[22px] mt-6">
              <div>
                <span>Global price</span>
                <b>{formatPrice(p.globalUsd)}</b>
              </div>
              <div>
                <span>Price in {c.plural}, in dollars</span>
                <b>{formatPrice(p.localUsd)}</b>
              </div>
              <div>
                <span>Opened</span>
                <b>
                  {open ? (
                    <Time ms={open.openedAt} mode={now - open.openedAt > 86_400_000 ? 'date' : 'clock'} />
                  ) : (
                    '—'
                  )}
                </b>
              </div>
              <div>
                <span>Exchanges quoting {p.fiat}</span>
                <b>{formatInt(p.venues.length)}</b>
              </div>
            </div>
            <div className="-mx-[22px] border-t border-rule px-[22px] py-5">
              <h2 className="h2">Premium, last 24 hours</h2>
              <p className="sub mb-3">
                The middle exchange price against the global price, every five minutes.
              </p>
              <LineChart
                points={pts}
                height={240}
                color="#E5603A"
                area="rgba(229,96,58,.08)"
                zero
                compare={
                  costPct != null ? { value: costPct, label: 'Costs at the best exchange' } : undefined
                }
                tag={`${formatPct(p.rawPremium, { sign: true, digits: 1 })} now`}
                marker={
                  open && open.openedAt > (pts[0]?.t ?? 0)
                    ? {
                        t: open.openedAt,
                        label: (
                          <>
                            Opened <Time ms={open.openedAt} />
                          </>
                        ),
                      }
                    : undefined
                }
                yTicks={[
                  { v: vmin, label: formatPct(vmin, { sign: true, digits: 1 }) },
                  { v: vmax, label: formatPct(vmax, { sign: true, digits: 1 }) },
                ]}
                xLabels={
                  pts.length
                    ? [
                        { t: pts[0]!.t, label: <Time ms={pts[0]!.t} /> },
                        { t: pts.at(-1)!.t, label: 'Now' },
                      ]
                    : []
                }
                ariaLabel={`${sym} premium in ${c.plural} over the last 24 hours, with the cost line at the best exchange`}
              />
            </div>
          </section>

          <section id="connect" className="card px-[22px] py-5" aria-labelledby="wit">
            <h2 id="wit" className="h2">
              Where it trades
            </h2>
            <p className="mt-1.5 max-w-[640px] text-[13.5px] text-ink-2">
              {reaction ? (
                <>
                  {rBefore}
                  <Time ms={open!.openedAt} mode={now - open!.openedAt > 86_400_000 ? 'datetime' : 'clock'} />
                  {rAfter}{' '}
                </>
              ) : null}
              {best
                ? `${best.name} leaves the most after costs.`
                : 'No exchange passes the checks right now.'}
            </p>
            <div className="scroll-x mt-4">
              <table className="tbl min-w-[680px]">
                <thead>
                  <tr>
                    <th>Exchange</th>
                    <th className="r">Price in {p.fiat}</th>
                    <th className="r">In dollars</th>
                    <th className="r">Gap</th>
                    <th className="r">Spread</th>
                    <th className="r">Moves 2%</th>
                    <th className="r">Net on $1,000</th>
                  </tr>
                </thead>
                <tbody>
                  {p.venues.map((v, i) => (
                    <tr key={v.exchangeId}>
                      <td>
                        <Link
                          className={`link ${i === 0 ? 'font-medium' : ''}`}
                          href={`/street-rate/${p.fiat.toLowerCase()}/exchange/${v.exchangeId}${q}`}
                        >
                          {v.name}
                        </Link>
                        {i === 0 && <span className="pill pill-coral ml-2 !h-[22px]">Leaves the most</span>}
                      </td>
                      <td className="r">{v.last.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                      <td className="r">{formatPrice(v.lastUsd)}</td>
                      <td
                        className={`r font-medium ${v.rawPremium >= 0 ? 'text-coral-ink' : 'text-blue-ink'}`}
                      >
                        {formatPct(v.rawPremium, { sign: true, digits: 1 })}
                      </td>
                      <td className="r text-ink-2">
                        {v.spreadPct == null ? '—' : formatPct(v.spreadPct / 100, { sign: false, digits: 2 })}
                      </td>
                      <td className="r text-ink-2">
                        {v.depthDownUsd == null ? '—' : formatUsd(v.depthDownUsd, { digits: 0 })}
                      </td>
                      <td className="r font-medium">{formatUsd(v.costs.net, { sign: true, digits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="source">
              {c.plural.charAt(0).toUpperCase() + c.plural.slice(1)} converted
              {p.fxRef
                ? ` at CoinGecko's reference rate, 1 USD = ${p.fxRef.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${p.fiat}`
                : ' by CoinGecko'}
              . Exchange prices from CoinGecko tickers, <Time ms={p.takenAt} />.
            </p>
          </section>
        </div>

        <aside className="panel" aria-labelledby="next">
          <WhyGap />
          <p className="callout mt-4">{CAUTION}</p>
          <div className="hr mt-6 pt-5">
            <div className="k">Next</div>
            <h2 id="next" className="mt-1 text-[20px] font-[560] tracking-[-0.02em]">
              The exchange that leaves the most
            </h2>
            {best && exHref ? (
              <>
                <p className="mt-2 text-[13.5px] opacity-95">
                  {best.name}: a {formatPct(best.rawPremium, { sign: false, digits: 1 })} gap (
                  {formatUsd(best.costs.gross, { digits: 2 })}) minus{' '}
                  {formatUsd(best.costs.total, { digits: 2 })} of costs leaves{' '}
                  {formatUsd(best.costs.net, { digits: 2 })}.
                  {!routable
                    ? coin === 'bitcoin'
                      ? ' BTC has no route over Solana.'
                      : ' Discounts have no route yet.'
                    : ''}
                </p>
                <Link className="btn btn-green mt-5 h-12 w-full" href={exHref}>
                  Open the {best.name} market
                </Link>
              </>
            ) : (
              <p className="mt-2 text-[13.5px] opacity-95">No exchange passes the checks right now.</p>
            )}
            <WatchButton
              item={{
                key: `rift:${coin}:${p.fiat}`,
                label: `${c.country}, ${sym}`,
                href: `/street-rate/${p.fiat.toLowerCase()}${q}`,
              }}
              label={open ? 'Watch this rift' : 'Watch this currency'}
              className="btn btn-ghost mt-2.5 h-11 w-full"
            />
          </div>
          {p.rift && (
            <div className="hr mt-6 pt-4">
              <ReceiptNote receipt={p.rift.receipt} what="Rift" light />
            </div>
          )}
        </aside>
      </div>
    </Shell>
  );
}
