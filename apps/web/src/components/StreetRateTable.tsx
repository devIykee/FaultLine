'use client';
import { formatCompactUsd, formatDuration } from '@faultline/core/format';
import { rescaleCosts } from '@faultline/core/premium';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { useAmount } from '@/lib/amount';
import { flag } from '@/lib/currencies';
import type { CurrencyRow } from '@/server/queries';
import { GlobeBox } from './globe/GlobeBox';
import { useLiveRows } from './globe/useLiveRows';
import { usd } from './Money';
import { ConfidenceBadge, EmptyState, Icon, PremiumValue, Sparkline } from './ui';
import { WatchStar } from './Watch';

type Sort = 'kept' | 'premium' | 'volume' | 'country';
const SORTS: [Sort, string][] = [
  ['kept', 'Kept, most first'],
  ['premium', 'Premium, largest first'],
  ['volume', 'Volume, largest first'],
  ['country', 'Country, A to Z'],
];

const HIDE_KEY = 'faultline.globe.hidden.v1';

/**
 * Street Rate list (section 6.2): the globe (or the 2D map, passed in as `map`), then search, Rifts
 * only, sort; each row opens its country. Hovering a row turns the globe to it, and hovering the
 * globe lights up the row.
 */
export function StreetRateTable({
  rows: initial,
  coin,
  now,
  map,
}: {
  rows: CurrencyRow[];
  coin: string;
  now: number;
  map: ReactNode;
}) {
  const { rows, flare, said } = useLiveRows(initial, coin);
  const [focus, setFocus] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(HIDE_KEY) === '1');
    } catch {}
  }, []);
  const toggleHidden = () =>
    setHidden((h) => {
      try {
        localStorage.setItem(HIDE_KEY, h ? '0' : '1');
      } catch {}
      return !h;
    });
  const router = useRouter();
  const { amount } = useAmount();
  const uid = useId();
  const [q, setQ] = useState('');
  const [riftsOnly, setRiftsOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('kept');
  const [showMap, setShowMap] = useState(false);
  const cq = coin === 'tether' ? '' : `?coin=${coin}`;
  const withKept = useMemo(
    () => rows.map((r) => ({ r, kept: r.costs ? rescaleCosts(r.costs, amount, r.depthUsd).net : null })),
    [rows, amount],
  );
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = withKept.filter(
      ({ r }) =>
        (!riftsOnly || r.rift != null) &&
        (!s || r.country.toLowerCase().includes(s) || r.fiat.toLowerCase().includes(s)),
    );
    const by: Record<Sort, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      kept: (a, b) => (b.kept ?? Number.NEGATIVE_INFINITY) - (a.kept ?? Number.NEGATIVE_INFINITY),
      premium: (a, b) => Math.abs(b.r.rawPremium) - Math.abs(a.r.rawPremium),
      volume: (a, b) => b.r.volumeUsd - a.r.volumeUsd,
      country: (a, b) => a.r.country.localeCompare(b.r.country),
    };
    return [...list].sort(by[sort]);
  }, [withKept, q, riftsOnly, sort]);

  const status = (r: CurrencyRow) =>
    r.rift
      ? `Open for ${formatDuration(now - r.rift.openedAt)}`
      : r.closedAt
        ? `Closed ${formatDuration(now - r.closedAt)} ago`
        : 'Not open';

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${uid}-q`} className="sr-only">
          Search countries or currencies
        </label>
        <span className="relative inline-flex min-w-[200px] flex-1 items-center sm:max-w-[280px]">
          <span className="pointer-events-none absolute left-3 text-ink-3" aria-hidden="true">
            <Icon name="search" size={14} />
          </span>
          <input
            id={`${uid}-q`}
            type="search"
            className="input w-full pl-8"
            placeholder="Search country or currency"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </span>
        <button
          type="button"
          className="btn btn-outline"
          aria-pressed={riftsOnly}
          onClick={() => setRiftsOnly((v) => !v)}
        >
          {riftsOnly && <Icon name="check" size={14} />}
          Rifts only
        </button>
        <label htmlFor={`${uid}-s`} className="sr-only">
          Sort by
        </label>
        <select
          id={`${uid}-s`}
          className="input"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
        >
          {SORTS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-outline sm:hidden"
          aria-expanded={showMap}
          aria-controls={`${uid}-map`}
          onClick={() => setShowMap((v) => !v)}
        >
          <Icon name="globe" size={14} />
          Map
        </button>
        <button
          type="button"
          className="btn btn-outline max-sm:hidden"
          aria-expanded={!hidden}
          aria-controls={`${uid}-map`}
          onClick={toggleHidden}
        >
          <Icon name="globe" size={14} />
          {hidden ? 'Show globe' : 'Hide globe'}
        </button>
      </div>
      <div
        id={`${uid}-map`}
        className="map-strip mt-4"
        data-show={showMap ? '' : undefined}
        data-off={hidden ? '' : undefined}
      >
        <GlobeBox
          rows={rows}
          coin={coin}
          now={now}
          fallback={map}
          focus={focus}
          onHover={setHot}
          flare={flare}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {said || `${shown.length} of ${rows.length} currencies shown`}
      </p>
      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title={riftsOnly ? 'No rifts open right now' : 'No country matches'}
            line={
              riftsOnly
                ? 'Rifts open when a gap clears its costs for 15 minutes. Turn off Rifts only to see every currency.'
                : `Nothing matches “${q}”. Try a country name or a code such as NGN.`
            }
            action={
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setQ('');
                  setRiftsOnly(false);
                }}
              >
                Show every currency
              </button>
            }
          />
        </div>
      ) : (
        <div className="scroll-x mt-4">
          <table className="tbl">
            <caption className="sr-only">
              Premium and what your amount keeps, by currency. Select a row to open the country.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="w-[44px]">
                  <span className="sr-only">Watch</span>
                </th>
                <th scope="col">Country</th>
                <th scope="col" className="r">
                  Premium
                </th>
                <th scope="col" className="r">
                  Kept before cash-out
                </th>
                <th scope="col">Confidence</th>
                <th scope="col">Rift</th>
                <th scope="col" className="max-[767px]:hidden">
                  24 h
                </th>
                <th scope="col" className="r max-[767px]:hidden">
                  Volume, 24 h
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ r, kept }) => {
                const href = `/street-rate/${r.fiat.toLowerCase()}${cq}`;
                return (
                  <tr
                    key={r.fiat}
                    className={`rowlink ${hot === r.fiat || focus === r.fiat ? 'is-hot' : ''}`}
                    onMouseEnter={() => setFocus(r.fiat)}
                    onMouseLeave={() => setFocus((f) => (f === r.fiat ? null : f))}
                    onFocus={() => setFocus(r.fiat)}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('a,button')) return;
                      router.push(href);
                    }}
                  >
                    <td>
                      <WatchStar item={{ key: `rift:${coin}:${r.fiat}`, label: `${r.country}`, href }} />
                    </td>
                    <td>
                      <Link href={href} className="flex items-center gap-2 font-medium">
                        <span aria-hidden="true">{flag(r.fiat)}</span>
                        <span>{r.country}</span>
                        <span className="t-caption font-normal text-ink-3">{r.fiat}</span>
                      </Link>
                    </td>
                    <td className="r">
                      <PremiumValue p={r.rawPremium} />
                    </td>
                    <td className="r">
                      {kept == null ? (
                        <span className="text-ink-3">No usable exchange</span>
                      ) : (
                        <span className={`num ${kept > 0 ? 'text-gain' : kept < 0 ? 'text-loss' : ''}`}>
                          {usd(kept, r.estimated, true)}
                        </span>
                      )}
                    </td>
                    <td>
                      <ConfidenceBadge c={r.confidence} />
                    </td>
                    <td className={`whitespace-nowrap t-label ${r.rift ? 'text-ink' : 'text-ink-3'}`}>
                      {status(r)}
                    </td>
                    <td className="max-[767px]:hidden">
                      <Sparkline values={r.spark} />
                    </td>
                    <td className="r num text-ink-2 max-[767px]:hidden">{formatCompactUsd(r.volumeUsd)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
