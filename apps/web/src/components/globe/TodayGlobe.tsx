import Link from 'next/link';
import type { ReactNode } from 'react';
import { coinSymbol, flag } from '@/lib/currencies';
import type { CurrencyRow } from '@/server/queries';
import { PremiumValue, plural } from '../ui';
import { GlobeBox } from './GlobeBox';
import { toGlobeRows } from './rows';

const pct = (p: number) => `${p < 0 ? '−' : '+'}${(Math.abs(p) * 100).toFixed(1)}%`;

/**
 * Today's "Where rifts are open": the globe on desktop and tablet, a short list on a phone. Rendered
 * on the server; only the globe box is client code, and it keeps itself current while it shows.
 */
export function TodayGlobe({
  rows,
  coin,
  now,
  fallback,
}: {
  rows: CurrencyRow[];
  coin: string;
  now: number;
  fallback: ReactNode;
}) {
  const open = rows.filter((r) => r.rift).sort((a, b) => b.rawPremium - a.rawPremium);
  const big = [...rows].sort((a, b) => Math.abs(b.rawPremium) - Math.abs(a.rawPremium))[0];
  const caption = open.length
    ? `${plural(open.length, 'rift')} open. Biggest: ${open[0]!.country} ${pct(open[0]!.rawPremium)}.`
    : big
      ? `No rifts open. Largest gap: ${big.country} ${pct(big.rawPremium)}.`
      : 'No prices yet.';
  const list = (
    open.length ? open : [...rows].sort((a, b) => Math.abs(b.rawPremium) - Math.abs(a.rawPremium))
  ).slice(0, 5);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  return (
    <section className="card card-pad" aria-labelledby="where">
      <h2 id="where" className="h2">
        Where rifts are open
      </h2>
      <p className="sub">{caption}</p>
      <div className="mt-3 max-sm:hidden">
        <GlobeBox
          rows={toGlobeRows(rows)}
          coin={coin}
          now={now}
          fallback={fallback}
          live
          className="globe-sm"
          media="(min-width: 640px)"
        />
      </div>
      <ul className="mt-2 sm:hidden">
        {list.map((r) => (
          <li key={r.fiat} className="border-b border-rule last:border-0">
            <Link
              href={`/street-rate/${r.fiat.toLowerCase()}${q}`}
              className="flex min-h-[44px] items-center justify-between gap-3 t-small"
            >
              <span>
                <span aria-hidden="true">{flag(r.fiat)}</span> {r.country}{' '}
                <span className="t-caption text-ink-3">{coinSymbol(coin)}</span>
              </span>
              <PremiumValue p={r.rawPremium} />
            </Link>
          </li>
        ))}
      </ul>
      <Link className="link mt-3 inline-block t-label" href={`/street-rate${q}`}>
        See all {plural(rows.length, 'currency', 'currencies')}
      </Link>
    </section>
  );
}
