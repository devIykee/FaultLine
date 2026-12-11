'use client';

import { formatCompactUsd, formatDuration, formatPct, formatUsd } from '@faultline/core/format';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { CurrencyRow } from '@/server/types';

type Key = 'country' | 'rawPremium' | 'netOn1000' | 'open' | 'volumeUsd';
const COLS: { key: Key; label: string; right?: boolean }[] = [
  { key: 'country', label: 'Country' },
  { key: 'rawPremium', label: 'Premium', right: true },
  { key: 'netOn1000', label: 'Net on $1,000', right: true },
  { key: 'open', label: 'Open for', right: true },
  { key: 'volumeUsd', label: 'Volume, 24 h', right: true },
];

/** The sortable currency table on /street-rate. Times come from the server render so the order is stable. */
export function RateTable({ rows, coin, now }: { rows: CurrencyRow[]; coin: string; now: number }) {
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: 'rawPremium', desc: true });
  const sorted = useMemo(() => {
    const v = (r: CurrencyRow): number | string => {
      switch (sort.key) {
        case 'country':
          return r.country;
        case 'open':
          return r.rift ? now - r.rift.openedAt : -1;
        case 'netOn1000':
          return r.netOn1000 ?? -Infinity;
        default:
          return r[sort.key];
      }
    };
    return [...rows].sort((a, b) => {
      const x = v(a);
      const y = v(b);
      const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number);
      return sort.desc ? -c : c;
    });
  }, [rows, sort, now]);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  return (
    <div className="scroll-x">
      <table className="tbl min-w-[640px]">
        <caption className="sr-only">
          Currencies, sorted by {COLS.find((c) => c.key === sort.key)!.label.toLowerCase()}
        </caption>
        <thead>
          <tr>
            {COLS.map((c) => (
              <th
                key={c.key}
                className={c.right ? 'r' : ''}
                aria-sort={sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
              >
                <button
                  type="button"
                  className="font-[inherit] text-[inherit] hover:text-ink"
                  onClick={() =>
                    setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : c.key !== 'country' }))
                  }
                >
                  {c.label}
                  {sort.key === c.key ? <span aria-hidden="true">{sort.desc ? ' ▾' : ' ▴'}</span> : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.fiat}>
              <td>
                <Link className="link font-medium" href={`/street-rate/${r.fiat.toLowerCase()}${q}`}>
                  {r.country}
                </Link>{' '}
                <span className="text-ink-3">{r.fiat}</span>
              </td>
              <td
                className={`r font-medium ${r.state.startsWith('thrust') ? 'text-coral-ink' : r.state === 'normal' ? 'text-blue-ink' : 'text-ink-2'}`}
              >
                {formatPct(r.rawPremium, { sign: true, digits: 1 })}
              </td>
              <td className="r">
                {r.netOn1000 == null ? '—' : formatUsd(r.netOn1000, { sign: true, digits: 2 })}
              </td>
              <td className="r text-ink-2">{r.rift ? formatDuration(now - r.rift.openedAt) : '—'}</td>
              <td className="r text-ink-2">{formatCompactUsd(r.volumeUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
