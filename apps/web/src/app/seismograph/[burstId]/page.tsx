import { formatDuration, formatInt, formatPct, formatUsd } from '@faultline/core/format';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Band } from '@/components/Band';
import { Breadcrumb } from '@/components/Journey';
import { ReceiptNote } from '@/components/ReceiptNote';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { WatchButton } from '@/components/Watch';
import { dexName, short } from '@/lib/names';
import { getDb } from '@/server/db';
import { band, burstById, burstMarkets, launch } from '@/server/queries';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ burstId: string }>;
}): Promise<Metadata> {
  const b = await burstById(await getDb(), (await params).burstId);
  return b
    ? {
        title: `${b.label} M${b.magnitude.toFixed(1)}`,
        description: `Launch burst: ${b.tokenCount} tokens from ${b.distinctCreators} creators.`,
        openGraph: { images: [{ url: `/api/og/burst/${b.id}`, width: 1200, height: 630 }] },
        twitter: { card: 'summary_large_image', images: [`/api/og/burst/${b.id}`] },
      }
    : {};
}

export default async function BurstPage({ params }: { params: Promise<{ burstId: string }> }) {
  const { burstId } = await params;
  const db = await getDb();
  const now = Date.now();
  const b = await burstById(db, burstId);
  if (!b) notFound();
  const [m, orig, zoom] = await Promise.all([
    burstMarkets(db, b.id),
    launch(db, b.originalAddress),
    band(db, now, 60, b.themeId, Math.max(b.startedAt - 5 * 60_000, now - 60 * 60_000)),
  ]);
  const original = m.rows.find((r) => r.role === 'original') ?? null;
  const copies = m.rows.filter((r) => r.role === 'copycat');
  const shown = copies.slice(0, 5);
  const rest = copies.slice(5);
  const restAvg = rest.filter((r) => r.change != null);
  const symbol = b.originalSymbol ?? original?.symbol ?? 'the original';
  const window = formatDuration(Math.max(b.windowMs, 60_000));
  const detect = b.detectedAt - b.startedAt;
  const detectText =
    detect < 60_000
      ? `${Math.round(detect / 1000)} s`
      : `${Math.floor(detect / 60_000)} min ${Math.round((detect % 60_000) / 1000)} s`;
  const creators = `${b.creatorsKnown < b.tokenCount ? 'at least ' : ''}${b.distinctCreators}`;
  const trending = b.gtTrendingAt
    ? `It trended on GeckoTerminal ${formatDuration(b.gtTrendingAt - b.detectedAt)} after Faultline spotted it.`
    : 'Not on CoinGecko or GeckoTerminal trending yet.';
  const marketHref = original ? `/seismograph/${b.id}/market/${original.poolAddress}` : null;
  const row = (r: (typeof m.rows)[number]) => (
    <tr key={r.poolAddress}>
      <td>
        <Link
          className={`link ${r.role === 'original' ? 'font-medium' : ''}`}
          href={`/seismograph/${b.id}/market/${r.poolAddress}`}
        >
          {r.symbol ?? short(r.tokenAddress)}
        </Link>
        {r.role === 'original' && <span className="pill pill-green ml-2 !h-[22px]">Original</span>}
      </td>
      <td className="text-ink-2">{dexName(r.dex)}</td>
      <td
        className={`r font-medium ${r.change == null ? 'text-ink-3' : r.change >= 0 ? 'text-green-ink' : 'text-coral-ink'}`}
      >
        {r.change == null ? 'Not yet' : formatPct(r.change, { sign: true, digits: 0 })}
      </td>
      <td className="r">{r.reserveUsd == null ? '—' : formatUsd(r.reserveUsd, { digits: 0 })}</td>
      <td className="r text-ink-2">
        {r.buyersH1 == null ? '—' : `${formatInt(r.buyersH1)} / ${formatInt(r.sellersH1 ?? 0)}`}
      </td>
    </tr>
  );

  return (
    <Shell
      section="seismograph"
      vitals={[
        { label: 'Magnitude', value: `M${b.magnitude.toFixed(1)}` },
        { label: 'Tokens', value: formatInt(b.tokenCount) },
        { label: 'Distinct creators', value: creators },
        { label: 'Time to detect', value: detectText },
      ]}
      journey={{
        current: [2, 3],
        links: { 1: '/', 2: '#investigate', 3: '#connect', ...(marketHref ? { 4: marketHref } : {}) },
      }}
    >
      <Breadcrumb items={[{ label: 'Signals', href: '/seismograph' }, { label: b.label }]} />
      <div className="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_352px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section id="investigate" className="card overflow-hidden px-[22px] pt-6" aria-labelledby="t">
            <p className="kind">
              <span className="pill pill-green">
                <span className="dot bg-green" />
                Launch burst
              </span>
              detected <Time ms={b.detectedAt} mode="ago" />
              {b.endedAt ? ', now ended' : ''}
            </p>
            <div className="mt-4 grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <h1 id="t" className="page-title">
                  {b.label}
                </h1>
                <p className="mt-3 max-w-[560px] text-[15px] text-ink-2">
                  {formatInt(b.tokenCount)} tokens named after the same joke launched on Solana within{' '}
                  {window}, from {creators} different creators. {trending}
                </p>
              </div>
              <div className="max-w-[300px]">
                <b className="num big72">M{b.magnitude.toFixed(1)}</b>
                <p className="mt-2 text-[12.5px] text-ink-3">
                  Size times surprise: how many tokens launched, times how far above this theme's normal
                  share. Each step up is ten times more.
                </p>
              </div>
            </div>
            <div className="statrow -mx-[22px] mt-6">
              <div>
                <span>Tokens</span>
                <b>{formatInt(b.tokenCount)}</b>
              </div>
              <div>
                <span>Launch window</span>
                <b>{window}</b>
              </div>
              <div>
                <span>Distinct creators</span>
                <b>{creators}</b>
              </div>
              <div>
                <span>Time to detect</span>
                <b>{detectText}</b>
              </div>
            </div>
            <div className="-mx-[22px] border-t border-rule px-[22px] py-5">
              <div className="mb-3 flex flex-wrap gap-2 text-[12.5px]">
                <span className="pill">
                  First launch: {symbol}, <Time ms={b.startedAt} />
                </span>
                <span className="pill pill-green">
                  Detected <Time ms={b.detectedAt} mode="seconds" />
                </span>
              </div>
              <Band
                data={zoom}
                height={130}
                live={false}
                themeOnly
                showList={false}
                ariaLabel={`Launches in the ${b.label} theme per 10 seconds`}
                startLabel={`${Math.round((zoom.end - zoom.start) / 60_000)} min ago`}
              />
              <p className="mt-4 text-[13.5px] text-ink-2">
                <b className="font-medium text-ink">Where it started:</b> {symbol} on {dexName(orig?.dex)} at{' '}
                <Time ms={b.startedAt} />
                {orig?.developer ? `, from creator ${short(orig.developer)}` : ''}. Copycats followed from{' '}
                {Math.max(0, b.distinctCreators - 1)} other creators within {window}.
              </p>
            </div>
          </section>

          <section id="connect" className="card px-[22px] py-5" aria-labelledby="wit">
            <h2 id="wit" className="h2">
              Where it trades
            </h2>
            <p className="mt-1.5 max-w-[640px] text-[13.5px] text-ink-2">
              {m.summary ||
                'Prices appear after the first pool snapshot, within a minute or two of detection.'}
            </p>
            <div className="scroll-x mt-4">
              <table className="tbl min-w-[600px]">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Where</th>
                    <th className="r">
                      Since <Time ms={b.detectedAt} />
                    </th>
                    <th className="r">Liquidity</th>
                    <th className="r">Buyers / sellers, 1 h</th>
                  </tr>
                </thead>
                <tbody>
                  {original && row(original)}
                  {shown.map(row)}
                  {rest.length > 0 && (
                    <tr>
                      <td className="text-ink-2">{rest.length} more copycats</td>
                      <td className="text-ink-2">{dexName(rest[0]!.dex)}</td>
                      <td className="r text-ink-2">
                        {restAvg.length
                          ? `${formatPct(restAvg.reduce((s, r) => s + r.change!, 0) / restAvg.length, { sign: true, digits: 0 })} on average`
                          : '—'}
                      </td>
                      <td className="r text-ink-2" colSpan={2}>
                        Under {formatUsd(Math.max(...rest.map((r) => r.reserveUsd ?? 0)), { digits: 0 })} each
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="source">
              Prices and trades from CoinGecko's on-chain pool data{m.takenAt ? ', ' : '.'}
              {m.takenAt ? (
                <>
                  <Time ms={m.takenAt} />.
                </>
              ) : null}
            </p>
          </section>
        </div>

        <aside className="panel" aria-labelledby="next">
          <div className="k">Next</div>
          <h2 id="next" className="mt-1 text-[20px] font-[560] tracking-[-0.02em]">
            The original's market
          </h2>
          <ul className="mt-4 flex flex-col gap-3 text-[13.5px] opacity-95">
            <li>
              Originals reached a DEX 9.20% of the time, against 0.86% for copycats, in a study of 15.2M
              coins.
            </li>
            <li>
              About 69% of Pump.fun tokens stop trading on launch day, in CoinGecko's study of 18.67M tokens.
            </li>
          </ul>
          <div className="mt-6 flex gap-2.5">
            {marketHref ? (
              <Link className="btn btn-green h-12 flex-1" href={marketHref}>
                Open the {symbol} market
              </Link>
            ) : (
              <span className="btn btn-dark h-12 flex-1 opacity-60">Market not found yet</span>
            )}
          </div>
          <WatchButton
            item={{ key: `burst:${b.id}`, label: b.label, href: `/seismograph/${b.id}` }}
            label="Watch this burst"
            className="btn btn-ghost mt-2.5 h-11 w-full"
          />
          <div className="hr mt-6 pt-4">
            <ReceiptNote receipt={b.receipt} what="Burst" light />
          </div>
        </aside>
      </div>
    </Shell>
  );
}
