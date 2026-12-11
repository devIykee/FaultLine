import { formatCompactUsd, formatDuration, formatPct, formatPrice, formatUsd } from '@faultline/core/format';
import { riftScoring } from '@faultline/core/receipt';
import { ROUTE_MINT } from '@faultline/solana/mints';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ActPanel } from '@/components/ActPanel';
import { Breadcrumb } from '@/components/Journey';
import { LineChart } from '@/components/LineChart';
import { ReceiptNote } from '@/components/ReceiptNote';
import { ScoringBox } from '@/components/ScoringBox';
import { Shell } from '@/components/Shell';
import { Swap } from '@/components/Swap';
import { Time } from '@/components/Time';
import { CAUTION } from '@/components/WhyGap';
import { coinSymbol, currency } from '@/lib/currencies';
import { coinParam } from '@/lib/params';
import { getDb } from '@/server/db';
import { exchangePage } from '@/server/queries';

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
  return p ? { title: `${p.venue.name}, ${p.fiat}` } : {};
}

export default async function ExchangePage({ params, searchParams }: Props) {
  const { fiat, exchangeId } = await params;
  const coin = coinParam((await searchParams).coin);
  const now = Date.now();
  const p = await exchangePage(await getDb(), fiat, exchangeId, coin, now);
  if (!p) notFound();
  const v = p.venue;
  const c = currency(p.fiat);
  const sym = coinSymbol(coin);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  const riftHref = `/street-rate/${p.fiat.toLowerCase()}${q}`;
  const href = `/street-rate/${p.fiat.toLowerCase()}/exchange/${v.exchangeId}${q}`;
  const k = v.costs;
  const mint = ROUTE_MINT[coin];
  const routable = mint != null && v.rawPremium > 0;
  const open = p.rift && !p.rift.closedAt ? p.rift : null;
  const why =
    p.rank === 1
      ? `It leaves the most after costs of the ${p.venueCount} exchanges quoting ${p.fiat}.`
      : `Number ${p.rank} of ${p.venueCount} exchanges quoting ${p.fiat} by what $1,000 leaves after costs.`;
  const costRows: [string, string, number][] = [
    ['Swap on Jupiter', `SOL to ${sym}`, k.swap],
    [
      'Exchange spread',
      v.spreadPct == null
        ? 'Not reported'
        : `${formatPct(v.spreadPct / 100, { sign: false, digits: 2 })}, the full spread`,
      k.spread,
    ],
    ['Trading fee', 'Default 0.35% unless listed', k.tradingFee],
    ['Withdrawal fee', 'Default', k.withdrawal],
    ['Solana network fees', 'Rounded up', k.network],
    ['Slippage', k.slippage > 0 ? 'The trade is large against this book' : 'Book is deep enough', k.slippage],
  ];
  const gapPts = p.series.map((s) => ({ t: s.t, v: s.gap }));
  const costPct = k.total / k.size;
  const vmax = Math.max(0.01, costPct, ...gapPts.map((x) => x.v));
  const vmin = Math.min(0, ...gapPts.map((x) => x.v));
  const steps = [
    {
      title: coin === 'solana' ? 'Start with SOL in your wallet' : `Buy ${sym} with SOL on Jupiter`,
      note:
        coin === 'solana' ? 'Nothing to swap for this coin.' : 'Faultline does this step with your wallet.',
    },
    {
      title: `Send ${sym} to ${v.name} over Solana`,
      note: `Check that your exchange accepts ${sym} deposits on the Solana network.`,
    },
    { title: `Sell ${sym} for ${c.plural} at the local price`, note: `On ${v.name}.` },
    { title: `Turn ${c.plural} back into dollars`, note: "Faultline can't do this step for you." },
  ];

  return (
    <Shell
      section="street-rate"
      vitals={[
        { label: 'Net on $1,000', value: formatUsd(k.net, { sign: true, digits: 2 }) },
        { label: 'Gap', value: formatPct(v.rawPremium, { sign: true, digits: 1 }) },
        { label: 'Costs', value: formatUsd(k.total, { digits: 2 }) },
        { label: 'Rift open for', value: open ? formatDuration(now - open.openedAt) : 'Not open' },
      ]}
      journey={{
        current: [4, 5],
        links: { 1: '/', 2: riftHref, 3: `${riftHref}#connect`, 4: '#evaluate', 5: '#act' },
      }}
    >
      <Breadcrumb
        items={[
          { label: 'Signals', href: `/street-rate${q}` },
          { label: `${c.country}, ${sym}`, href: riftHref },
          { label: `${v.name} market` },
        ]}
      />
      <div className="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_352px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section id="evaluate" className="card overflow-hidden px-[22px] pt-6" aria-labelledby="t">
            <p className="kind">
              <span className="pill pill-coral">
                <span className="dot bg-coral" />
                Market: {sym} for {c.long}
              </span>
            </p>
            <div className="mt-4 grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <h1 id="t" className="page-title">
                  {v.name}
                </h1>
                <p className="mt-3 max-w-[520px] text-[15px] text-ink-2">{why}</p>
              </div>
              <div>
                <b className="num big72">{formatUsd(k.net, { sign: k.net < 0, digits: 2 })}</b>
                <p className="mt-2 text-[12.5px] text-ink-3">Estimated net on $1,000, after every cost</p>
              </div>
            </div>
            <div className="statrow -mx-[22px] mt-6" style={{ ['--cols' as string]: 5 }}>
              <div>
                <span>Price in {c.plural}</span>
                <b>{v.last.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b>
              </div>
              <div>
                <span>In dollars</span>
                <b>{formatPrice(v.lastUsd)}</b>
              </div>
              <div>
                <span>Spread</span>
                <b>{v.spreadPct == null ? '—' : formatPct(v.spreadPct / 100, { sign: false, digits: 2 })}</b>
              </div>
              <div>
                <span>Moves the price 2%</span>
                <b>{v.depthDownUsd == null ? '—' : formatCompactUsd(v.depthDownUsd)}</b>
              </div>
              <div>
                <span>Volume, 24 h</span>
                <b>{formatCompactUsd(v.volumeUsd)}</b>
              </div>
            </div>
            <div className="-mx-[22px] border-t border-rule px-[22px] py-5">
              <h2 className="h2">Gap on this exchange, last 24 hours</h2>
              <p className="sub mb-3">
                {v.name}'s price in dollars against the global price, with the cost line on $1,000.
              </p>
              <LineChart
                points={gapPts}
                height={220}
                color="#E5603A"
                area="rgba(229,96,58,.08)"
                zero
                compare={{ value: costPct, label: 'Costs on $1,000' }}
                tag={`${formatPct(v.rawPremium, { sign: true, digits: 1 })} now`}
                yTicks={[
                  { v: vmin, label: formatPct(vmin, { sign: true, digits: 1 }) },
                  { v: vmax, label: formatPct(vmax, { sign: true, digits: 1 }) },
                ]}
                xLabels={
                  gapPts.length
                    ? [
                        { t: gapPts[0]!.t, label: <Time ms={gapPts[0]!.t} /> },
                        { t: gapPts.at(-1)!.t, label: 'Now' },
                      ]
                    : []
                }
                ariaLabel={`Gap on ${v.name} over the last 24 hours, with the cost line`}
              />
              <p className="source">
                Exchange prices from CoinGecko tickers, <Time ms={p.takenAt} />
                {p.fxRef
                  ? `. Compared at CoinGecko's reference rate: 1 USD = ${p.fxRef.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${p.fiat}.`
                  : '.'}
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 min-[900px]:grid-cols-2">
            <section className="card px-[22px] py-5" aria-labelledby="costs">
              <h2 id="costs" className="h2">
                Costs on $1,000
              </h2>
              <table className="tbl mt-3">
                <tbody>
                  <tr>
                    <td>Gap of {formatPct(v.rawPremium, { sign: false, digits: 1 })}</td>
                    <td className="r font-medium">{formatUsd(k.gross, { sign: true, digits: 2 })}</td>
                  </tr>
                  <tr>
                    <td>Every cost together</td>
                    <td className="r">{formatUsd(-k.total, { sign: true, digits: 2 })}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Net</td>
                    <td className="r font-medium">{formatUsd(k.net, { sign: true, digits: 2 })}</td>
                  </tr>
                </tbody>
              </table>
              <details className="reveal mt-2 border-t border-rule pt-3">
                <summary className="text-[13px] font-[560] text-ink-2 hover:text-ink">
                  <svg
                    className="chev mr-1.5 align-[-1px]"
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    aria-hidden="true"
                  >
                    <path
                      d="M3.5 2 6.5 5l-3 3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  See each cost
                </summary>
                <table className="tbl mt-2">
                  <tbody>
                    {costRows.map(([label, note, amt]) => (
                      <tr key={label}>
                        <td>
                          {label}
                          <span className="block text-[12px] text-ink-3">{note}</span>
                        </td>
                        <td className="r">{formatUsd(-amt, { sign: true, digits: 2 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </section>
            <section className="card px-[22px] py-5" aria-labelledby="route">
              <h2 id="route" className="h2">
                Route over Solana
              </h2>
              {mint ? (
                <ol className="mt-3 flex flex-col">
                  {steps.map((s, i) => (
                    <li key={s.title} className="border-b border-rule py-2.5 last:border-0">
                      <span className="num text-[12.5px] font-bold text-coral-ink">Step {i + 1}</span>
                      <p className="font-medium">{s.title}</p>
                      <p className="text-[13px] text-ink-2">{s.note}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-[13.5px] text-ink-2">
                  BTC has no route over Solana. Faultline shows the gap without one.
                </p>
              )}
            </section>
          </div>

          <ScoringBox
            intro={
              <>
                Set when the rift opened
                {open ? (
                  <>
                    {' '}
                    at <Time ms={open.openedAt} />
                  </>
                ) : (
                  ''
                )}{' '}
                and written into its Solana receipt, so the rules can't change after the fact.
              </>
            }
            head={['Rule', 'Now']}
            rows={
              p.rift
                ? [
                    [
                      `The rift closes after ${riftScoring.closesWhen.snapshotsInARow} snapshots in a row under $${riftScoring.closesWhen.netUnder} net on $${riftScoring.closesWhen.onSize.toLocaleString('en-US')}`,
                      p.check?.status === 'closed' ? (
                        <>
                          Closed at <Time ms={p.rift.closedAt!} />
                        </>
                      ) : (
                        'Open'
                      ),
                    ],
                    ['How long it stayed open', formatDuration(p.check?.durationMs ?? 0)],
                    ['Peak net on $1,000', formatUsd(p.rift.peakNet, { digits: 2 })],
                  ]
                : [['No rift is open for this currency', 'Nothing to score yet']]
            }
            foot={
              <>
                Faultline never calls a rift a sure profit. The track record shows how long past rifts lasted.
              </>
            }
          />
        </div>

        <ActPanel
          firstLabel="Route"
          first={
            routable && coin !== 'solana' ? (
              <Swap
                outputMint={mint!}
                outputSymbol={sym}
                cta="Start with step 1"
                note="Steps 3 and 4 happen on the exchange, not in Faultline."
              />
            ) : (
              <p className="text-[13.5px]">
                {!mint
                  ? 'BTC has no route over Solana.'
                  : v.rawPremium <= 0
                    ? 'This is a discount. Faultline routes premiums only for now.'
                    : 'You already hold SOL: start with step 2.'}
              </p>
            )
          }
          watch={{ key: `exchange:${coin}:${p.fiat}:${v.exchangeId}`, label: `${v.name}, ${p.fiat}`, href }}
          alerts={{
            choices: [
              { kind: 'gap_above', label: 'The gap passes 5%' },
              { kind: 'net_above', label: 'Net passes $50 on $1,000' },
              { kind: 'rift_closes', label: 'The rift closes' },
            ],
            source: `/api/street-rate/${p.fiat.toLowerCase()}/exchanges/${v.exchangeId}?coin=${coin}`,
            base: v.rawPremium,
          }}
          footer={
            <>
              <p className="callout">{CAUTION}</p>
              {p.rift && (
                <div className="mt-4">
                  <ReceiptNote receipt={p.rift.receipt} what="Rift" light />
                </div>
              )}
            </>
          }
        />
      </div>
    </Shell>
  );
}
