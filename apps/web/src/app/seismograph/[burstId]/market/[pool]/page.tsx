import { formatCompactUsd, formatInt, formatPct, formatPrice, formatUsd } from '@faultline/core/format';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActPanel } from '@/components/ActPanel';
import { Breadcrumb } from '@/components/Journey';
import { LineChart } from '@/components/LineChart';
import { ReceiptNote } from '@/components/ReceiptNote';
import { ScoringBox } from '@/components/ScoringBox';
import { Shell } from '@/components/Shell';
import { Swap } from '@/components/Swap';
import { Time } from '@/components/Time';
import { dexName } from '@/lib/names';
import { getDb } from '@/server/db';
import { poolMarket } from '@/server/queries';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ burstId: string; pool: string }>;
}): Promise<Metadata> {
  const { burstId, pool } = await params;
  const m = await poolMarket(await getDb(), burstId, pool).catch(() => null);
  return m ? { title: `${m.market.symbol ?? 'Token'} market` } : {};
}

const ICON = { ok: '✓', warn: '!', block: '✕', unknown: '?' } as const;

export default async function MarketPage({ params }: { params: Promise<{ burstId: string; pool: string }> }) {
  const { burstId, pool } = await params;
  const now = Date.now();
  const m = await poolMarket(await getDb(), burstId, pool, now);
  if (!m) notFound();
  const { burst, market, token, safety } = m;
  const sym = market.symbol ?? 'Token';
  const isOrig = market.role === 'original';
  const warnings = safety.checks
    .filter((c) => c.level === 'warn' || c.level === 'block')
    .map((c) => c.text.charAt(0).toLowerCase() + c.text.slice(1));
  const price = market.priceUsd;
  const pts = m.candles.map((c) => ({ t: c.t, v: c.c }));
  const vmax = pts.length ? Math.max(...pts.map((p) => p.v)) : 0;
  const launchAt = token?.createdAt ?? burst.startedAt;
  const href = `/seismograph/${burst.id}/market/${pool}`;
  const where = market.isBondingCurve
    ? `Trading on the ${dexName(market.dex)} bonding curve.`
    : `Trading on ${dexName(market.dex)}.`;
  return (
    <Shell
      section="seismograph"
      vitals={[
        {
          label: 'Since spotted',
          value: market.change == null ? '—' : formatPct(market.change, { sign: true, digits: 0 }),
        },
        { label: 'Price', value: price == null ? '—' : formatPrice(price) },
        { label: 'Liquidity', value: market.reserveUsd == null ? '—' : formatCompactUsd(market.reserveUsd) },
        { label: 'Holders', value: token?.holders == null ? '—' : formatInt(token.holders) },
      ]}
      journey={{
        current: [4, 5],
        links: {
          1: '/',
          2: `/seismograph/${burst.id}`,
          3: `/seismograph/${burst.id}#connect`,
          4: '#evaluate',
          5: '#act',
        },
      }}
    >
      <Breadcrumb
        items={[
          { label: 'Signals', href: '/seismograph' },
          { label: burst.label, href: `/seismograph/${burst.id}` },
          { label: `${sym} market` },
        ]}
      />
      <div className="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_352px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section id="evaluate" className="card overflow-hidden px-[22px] pt-6" aria-labelledby="t">
            <p className="kind">
              <span className="pill pill-green">
                <span className="dot bg-green" />
                {isOrig ? "Market for the burst's original token" : 'Market for a copycat token'}
              </span>
            </p>
            <div className="mt-4 grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <h1 id="t" className="page-title">
                  {sym}
                </h1>
                <p className="mt-3 max-w-[520px] text-[15px] text-ink-2">
                  {where} {isOrig ? 'The first token' : 'A copycat'} in the {burst.label} burst, launched at{' '}
                  <Time ms={launchAt} />.
                </p>
              </div>
              <div>
                <b className="num big72">
                  {market.change == null ? '—' : formatPct(market.change, { sign: true, digits: 0 })}
                </b>
                <p className="mt-2 text-[12.5px] text-ink-3">
                  Price since Faultline spotted the burst at <Time ms={burst.detectedAt} />
                </p>
              </div>
            </div>
            <div className="statrow -mx-[22px] mt-6" style={{ ['--cols' as string]: 5 }}>
              <div>
                <span>Price</span>
                <b>{price == null ? '—' : formatPrice(price)}</b>
              </div>
              <div>
                <span>Liquidity</span>
                <b>{market.reserveUsd == null ? '—' : formatUsd(market.reserveUsd, { digits: 0 })}</b>
              </div>
              <div>
                <span>Volume since launch</span>
                <b>{m.volumeSinceLaunch == null ? '—' : formatCompactUsd(m.volumeSinceLaunch)}</b>
              </div>
              <div>
                <span>Buyers / sellers, 1 h</span>
                <b>
                  {market.buyersH1 == null
                    ? '—'
                    : `${formatInt(market.buyersH1)} / ${formatInt(market.sellersH1 ?? 0)}`}
                </b>
              </div>
              <div>
                <span>Holders</span>
                <b>{token?.holders == null ? '—' : formatInt(token.holders)}</b>
              </div>
            </div>
            <div className="-mx-[22px] border-t border-rule px-[22px] py-5">
              <h2 className="h2">Price since launch</h2>
              <p className="sub mb-3">In 15-second steps, with trading volume underneath.</p>
              <LineChart
                points={pts}
                volume={m.candles.map((c) => ({ t: c.t, v: c.v }))}
                height={260}
                color="#111111"
                area="rgba(17,17,17,.05)"
                marker={{
                  t: burst.detectedAt,
                  label: (
                    <>
                      Spotted <Time ms={burst.detectedAt} mode="seconds" />
                    </>
                  ),
                }}
                tag={price != null ? `${formatPrice(price)} now` : undefined}
                yTicks={
                  vmax
                    ? [
                        { v: vmax / 2, label: formatPrice(vmax / 2) },
                        { v: vmax, label: formatPrice(vmax) },
                      ]
                    : []
                }
                xLabels={
                  pts.length
                    ? [
                        {
                          t: pts[0]!.t,
                          label: (
                            <>
                              Launch <Time ms={launchAt} />
                            </>
                          ),
                        },
                        { t: pts.at(-1)!.t, label: 'Now' },
                      ]
                    : []
                }
                ariaLabel={`${sym} price since launch, with volume`}
              />
              <p className="source">
                Prices and trades from CoinGecko's on-chain pool data
                {market.takenAt ? (
                  <>
                    , <Time ms={market.takenAt} />.
                  </>
                ) : (
                  '.'
                )}
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 min-[900px]:grid-cols-2">
            <section className="card px-[22px] py-5" aria-labelledby="safe">
              <h2 id="safe" className="h2">
                Safety checks
              </h2>
              <ul className="mt-3 flex flex-col gap-2.5 text-[13.5px]">
                {safety.checks.map((c) => (
                  <li key={c.id} className="flex gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full text-[11px] font-bold ${c.level === 'ok' ? 'bg-green-tint text-green-ink' : c.level === 'unknown' ? 'bg-fill text-ink-3' : 'bg-coral-tint text-coral-ink'}`}
                    >
                      {ICON[c.level]}
                    </span>
                    <span>
                      {c.level === 'warn' || c.level === 'block' ? (
                        <>
                          <span className="sr-only">{c.level === 'block' ? 'Danger: ' : 'Warning: '}</span>
                          {c.text}.
                        </>
                      ) : (
                        `${c.text}.`
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="source">
                From CoinGecko token data
                {token?.infoFetchedAt ? (
                  <>
                    , <Time ms={token.infoFetchedAt} />.
                  </>
                ) : (
                  '.'
                )}
              </p>
            </section>
            <section className="card px-[22px] py-5" aria-labelledby="curve">
              <h2 id="curve" className="h2">
                Bonding curve
              </h2>
              {market.isBondingCurve && !token?.graduatedAt ? (
                <>
                  <p className="mt-3">
                    <b className="num text-[52px]">
                      {market.graduationPct == null ? '—' : `${Math.round(market.graduationPct)}%`}
                    </b>{' '}
                    <span className="text-ink-3">filled</span>
                  </p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-fill" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-green"
                      style={{ width: `${Math.min(100, market.graduationPct ?? 0)}%` }}
                    />
                  </div>
                  <p className="mt-3 text-[13px] text-ink-2">
                    At 100% the token moves to PumpSwap. Faultline counts that as graduating.
                  </p>
                </>
              ) : (
                <p className="mt-3 text-[13.5px] text-ink-2">
                  {token?.graduatedAt ? (
                    <>
                      Graduated at <Time ms={token.graduatedAt} mode="datetime" />.
                    </>
                  ) : (
                    'This pool is not a bonding curve.'
                  )}
                </p>
              )}
            </section>
          </div>

          <ScoringBox
            intro={
              <>
                Set when the burst was detected at <Time ms={burst.detectedAt} mode="seconds" /> and written
                into its Solana receipt, so the rules can't change after the fact.
              </>
            }
            head={['Check', 'Deadline', 'Now']}
            rows={m.checks.map((c) => [
              c.id === 'original_graduates'
                ? `${burst.originalSymbol ?? 'The original'} graduates from its bonding curve`
                : c.label,
              <>
                {c.id === 'original_graduates' ? '24 h' : '6 h'}, by{' '}
                <Time ms={c.deadline} mode={c.id === 'original_graduates' ? 'datetime' : 'clock'} />
              </>,
              c.detail,
            ])}
            foot={
              <>
                {m.baseRate != null
                  ? `For comparison, ${(m.baseRate * 100).toFixed(1)}% of Pump.fun launches from the same hours graduated within a day. `
                  : 'The base rate for comparison appears once 24 hours of launches are scored. '}
                {burst.receipt && (
                  <Link className="link" href={`/receipts/${burst.receipt.id}`}>
                    View receipt
                  </Link>
                )}
              </>
            }
          />
        </div>

        <ActPanel
          firstLabel="Trade"
          first={
            !isOrig ? (
              <div className="text-[13.5px]">
                <p>
                  Faultline routes swaps only to the burst's original. In the Pump.fun study, originals
                  graduated 9.20% of the time against 0.86% for copycats.
                </p>
                <Link className="link mt-3 inline-block" href={`/seismograph/${burst.id}#connect`}>
                  See where the original trades
                </Link>
              </div>
            ) : safety.blocked ? (
              <p className="text-[13.5px]">
                Faultline won't route a swap to this token: {warnings.join('; ')}.
              </p>
            ) : (
              <Swap
                outputMint={market.tokenAddress}
                outputSymbol={sym}
                warnings={warnings}
                note="Routed by Jupiter. You review the amounts before anything is signed."
              />
            )
          }
          watch={{ key: `market:${pool}`, label: `${sym} market`, href }}
          alerts={{
            choices: [
              { kind: 'price_move', label: 'The price moves 20% either way' },
              { kind: 'graduates', label: 'The token graduates' },
              { kind: 'theme_trends', label: 'The theme trends on GeckoTerminal' },
            ],
            source: `/api/markets/pool/${pool}?burst=${burst.id}`,
            base: price,
          }}
          footer={<ReceiptNote receipt={burst.receipt} what="Burst" light />}
        />
      </div>
    </Shell>
  );
}
