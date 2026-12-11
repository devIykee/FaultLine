'use client';
import { formatCompactUsd, formatPct, formatPrice } from '@faultline/core/format';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { VenueRow } from '@/server/types';
import { Kept } from './Money';
import { Icon, PremiumValue } from './ui';

/**
 * Exchanges quoting a currency (UX rebuild, 6.3). Usable ones first, best first; quotes the sanity
 * filters excluded stay visible, greyed, with the reason. The whole row opens the exchange.
 */
export function VenueTable({
  venues,
  excluded,
  fiat,
  base,
  query = '',
}: {
  venues: VenueRow[];
  excluded: VenueRow[];
  fiat: string;
  /** Exchange pages live at base + exchange id + query. */
  base: string;
  query?: string;
}) {
  const router = useRouter();
  const all = [...venues, ...excluded];
  return (
    <div className="scroll-x">
      <table className="tbl min-w-[760px]">
        <caption className="sr-only">
          Exchanges quoting {fiat}. {venues.length} usable, {excluded.length} excluded by the quote checks.
        </caption>
        <thead>
          <tr>
            <th>Exchange</th>
            <th className="r">Price in {fiat}</th>
            <th className="r">Local price in USD</th>
            <th className="r">Gap</th>
            <th className="r">Spread</th>
            <th className="r">Depth to move price 2%</th>
            <th className="r">Kept before cash-out</th>
            <th>Usable</th>
          </tr>
        </thead>
        <tbody>
          {all.map((v, i) => {
            const href = `${base}${v.exchangeId}${query}`;
            return (
              <tr
                key={v.exchangeId}
                className={`rowlink ${v.excluded ? 'excluded' : ''}`}
                onClick={() => router.push(href)}
              >
                <td>
                  <Link className={`link ${i === 0 && !v.excluded ? 'font-medium' : ''}`} href={href}>
                    {v.name}
                  </Link>
                  {i === 0 && !v.excluded && <span className="ml-2 t-caption text-ink-3">Best</span>}
                </td>
                <td className="r num">{v.last.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                <td className="r num">{formatPrice(v.lastUsd)}</td>
                <td className="r">
                  {v.excluded ? (
                    <span className="num">{formatPct(v.rawPremium, { sign: true, digits: 1 })}</span>
                  ) : (
                    <PremiumValue p={v.rawPremium} />
                  )}
                </td>
                <td className="r num">
                  {v.spreadPct == null
                    ? '—'
                    : formatPct(Math.abs(v.spreadPct) / 100, { sign: false, digits: 2 })}
                </td>
                <td className="r num">{v.depthDownUsd == null ? '—' : formatCompactUsd(v.depthDownUsd)}</td>
                <td className="r">
                  {v.excluded ? (
                    <span className="text-ink-3">—</span>
                  ) : (
                    <Kept costs={v.costs} depthUsd={v.depthDownUsd} estimated={v.estimated} />
                  )}
                </td>
                <td>
                  {v.excluded ? (
                    <span className="inline-flex items-center gap-1 t-label text-ink-3">
                      <Icon name="x" size={12} />
                      Excluded: {v.excluded.toLowerCase()}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 t-label text-gain">
                      <Icon name="check" size={12} />
                      Yes
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
