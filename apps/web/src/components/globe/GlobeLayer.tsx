'use client';
/**
 * Everything the 3D globe needs beyond the box: data mapping, tooltip, stale rule, live polling.
 * Lives in the lazy globe chunk with Globe3D, so routes pay nothing for it up front.
 */
import { formatDuration } from '@faultline/core/format';
import { rescaleCosts } from '@faultline/core/premium';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useAmount } from '@/lib/amount';
import { coinSymbol, currency, flag } from '@/lib/currencies';
import { usd } from '../Money';
import { ConfidenceBadge, PremiumValue } from '../ui';
import Globe3D, { type GlobeCountry } from './Globe3D';
import type { GlobeRow as CurrencyRow } from './rows';
import { useLiveRows } from './useLiveRows';

export interface GlobeLayerProps {
  rows: CurrencyRow[];
  coin: string;
  now: number;
  focus: string | null;
  onHover?: (fiat: string | null) => void;
  flare: { fiat: string; n: number } | null;
  /** Poll for new rows here (Today). Street Rate's table polls and passes rows and flares in. */
  live: boolean;
  onReady: () => void;
  onLost: () => void;
}

/** The euro area's ring and label sit on Germany. */
const anchorOf = (fiat: string) => (fiat === 'EUR' ? '276' : (currency(fiat).mapIds[0] ?? ''));
const pct = (p: number) => `${p < 0 ? '−' : '+'}${(Math.abs(p) * 100).toFixed(1)}%`;
const said = (p: number) => `${p < 0 ? 'minus' : 'plus'} ${(Math.abs(p) * 100).toFixed(1)}%`;

/** "Globe showing 5 open rifts. Biggest: Nigeria USDT, plus 9.3%." */
export function globeSummary(rows: CurrencyRow[], coin: string) {
  const open = rows.filter((r) => r.rift);
  const sym = coinSymbol(coin);
  if (!open.length) {
    const big = [...rows].sort((a, b) => Math.abs(b.rawPremium) - Math.abs(a.rawPremium))[0];
    return `Globe showing no open rifts across ${rows.length} currencies.${big ? ` Largest gap: ${big.country} ${sym}, ${said(big.rawPremium)}.` : ''}`;
  }
  const big = [...open].sort((a, b) => b.rawPremium - a.rawPremium)[0]!;
  return `Globe showing ${open.length} open rift${open.length === 1 ? '' : 's'}. Biggest: ${big.country} ${sym}, ${said(big.rawPremium)}.`;
}

export default function GlobeLayer(p: GlobeLayerProps) {
  const router = useRouter();
  const { amount } = useAmount();
  const live = useLiveRows(p.rows, p.coin, p.live);
  const rows = p.live ? live.rows : p.rows;
  const flare = p.live ? live.flare : p.flare;
  const [tip, setTip] = useState<{ fiat: string; x: number; y: number } | null>(null);
  const [clock, setClock] = useState(p.now);
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const countries: GlobeCountry[] = useMemo(
    () =>
      rows.map((r) => ({
        fiat: r.fiat,
        ids: currency(r.fiat).mapIds,
        anchor: anchorOf(r.fiat),
        premium: r.rawPremium,
        kept: r.costs ? rescaleCosts(r.costs, amount, r.depthUsd).net : null,
        rift: r.rift ? (r.confidence.grade === 'low' ? 'dot' : 'pulse') : null,
        label: `${flag(r.fiat)} ${r.country} ${pct(r.rawPremium)}`,
      })),
    [rows, amount],
  );
  // The camera aims once, at the best High or Medium open rift; later data never moves it.
  const [initial] = useState<string | null>(() => {
    const score = (r: CurrencyRow) => (r.confidence.grade === 'low' ? -1e6 : 0) + (r.netOn1000 ?? 0);
    const best = rows.filter((r) => r.rift && r.costs).sort((a, b) => score(b) - score(a))[0];
    return best ? anchorOf(best.fiat) : null;
  });
  const takenAt = Math.max(0, ...rows.map((r) => r.takenAt));
  // Same rule as the status strip: data over 10 minutes old is stale.
  const stale = takenAt > 0 && clock - takenAt > 10 * 60_000;
  const q = p.coin === 'tether' ? '' : `?coin=${p.coin}`;
  const row = tip ? rows.find((r) => r.fiat === tip.fiat) : null;
  return (
    <div className="globe-fill" role="img" aria-label={globeSummary(rows, p.coin)}>
      <Globe3D
        countries={countries}
        focus={p.focus}
        initial={initial}
        stale={stale}
        flare={flare}
        onReady={p.onReady}
        onLost={p.onLost}
        onHover={(f, x, y) => {
          setTip(f ? { fiat: f, x, y } : null);
          p.onHover?.(f);
        }}
        onSelect={(f) => router.push(`/street-rate/${f.toLowerCase()}${q}`)}
      />
      {row && tip && <GlobeTip row={row} coin={p.coin} amount={amount} now={clock} x={tip.x} y={tip.y} />}
      {p.live && (
        <p className="sr-only" aria-live="polite">
          {live.said}
        </p>
      )}
    </div>
  );
}

/** The table row's facts at the pointer: flag, country, coin, premium, kept, confidence, open for. */
function GlobeTip({
  row: r,
  coin,
  amount,
  now,
  x,
  y,
}: {
  row: CurrencyRow;
  coin: string;
  amount: number;
  now: number;
  x: number;
  y: number;
}) {
  const kept = r.costs ? rescaleCosts(r.costs, amount, r.depthUsd).net : null;
  return (
    <div
      className="globe-tip"
      style={{ left: `min(${x + 14}px, calc(100% - 268px))`, top: `min(${y + 14}px, calc(100% - 156px))` }}
    >
      <p className="t-small font-medium">
        <span aria-hidden="true">{flag(r.fiat)}</span> {r.country}{' '}
        <span className="t-caption font-normal text-ink-3">
          {r.fiat}, {coinSymbol(coin)}
        </span>
      </p>
      <dl className="mt-1.5 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 t-label">
        <dt className="text-ink-3">Premium</dt>
        <dd className="text-right">
          <PremiumValue p={r.rawPremium} />
        </dd>
        <dt className="text-ink-3">Kept</dt>
        <dd
          className={`num text-right ${kept != null && kept > 0 ? 'text-gain' : kept != null && kept < 0 ? 'text-loss' : ''}`}
        >
          {kept == null ? 'No usable exchange' : usd(kept, r.estimated, true)}
        </dd>
        <dt className="text-ink-3">Rift</dt>
        <dd className="text-right">
          {r.rift ? `Open for ${formatDuration(now - r.rift.openedAt)}` : r.closedAt ? 'Closed' : 'Not open'}
        </dd>
      </dl>
      <div className="mt-1.5">
        <ConfidenceBadge c={r.confidence} />
      </div>
    </div>
  );
}
