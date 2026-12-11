import { formatPct } from '@faultline/core/format';
import Link from 'next/link';
import { currency } from '@/lib/currencies';
import anchors from '@/map/anchors.json';
import paths from '@/map/paths.json';
import type { CurrencyRow } from '@/server/queries';

const FILL: Record<string, string> = {
  thrust3: '#E5603A',
  thrust2: '#EE9070',
  thrust1: '#F6C2AE',
  normal: '#9CC0EE',
};
const A = anchors as Record<string, { x: number; y: number }>;
const P = paths as {
  width: number;
  height: number;
  top: number;
  graticule: string;
  land: string;
  countries: Record<string, string>;
};

interface Label {
  fiat: string;
  text: string;
  x: number;
  y: number;
  w: number;
  left: boolean;
}

/** Places pill labels for the top rifts: right of the dot, flipped left near the right edge, never overlapping. */
function placeLabels(rows: CurrencyRow[], max: number): Label[] {
  const out: Label[] = [];
  const boxes: [number, number, number, number][] = [];
  for (const r of rows) {
    if (out.length >= max) break;
    const id = currency(r.fiat).mapId;
    const a = id ? A[id] : undefined;
    if (!a) continue;
    const text = `${currency(r.fiat).country} ${formatPct(r.rawPremium, { sign: true, digits: 1 })}`;
    const w = 18 + text.length * 6;
    const tries: [boolean, number][] = [
      [a.x + 10 + w > P.width - 4, -11],
      [a.x + 10 + w > P.width - 4, 4],
      [!(a.x + 10 + w > P.width - 4), -11],
      [!(a.x + 10 + w > P.width - 4), 4],
    ];
    for (const [left, dy] of tries) {
      const x = left ? a.x - 10 - w : a.x + 10;
      const y = a.y + dy;
      if (x < 2 || x + w > P.width - 2) continue;
      const box: [number, number, number, number] = [x - 2, y - 2, x + w + 2, y + 22];
      if (boxes.every((b) => box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3])) {
        boxes.push(box);
        out.push({ fiat: r.fiat, text, x, y, w, left });
        break;
      }
    }
  }
  return out;
}

export function WorldMap({
  rows,
  coin,
  labels = 5,
  title,
}: {
  rows: CurrencyRow[];
  coin: string;
  labels?: number;
  title: string;
}) {
  // Only rows the generated map can draw: a currency added after `pnpm gen:map` has no anchor yet.
  const withMap = rows.filter((r) => {
    const id = currency(r.fiat).mapId;
    return id !== null && A[id] !== undefined;
  });
  const rifts = withMap.filter((r) => r.rift).sort((a, b) => b.rawPremium - a.rawPremium);
  const placed = placeLabels(rifts, labels);
  const href = (fiat: string) => `/street-rate/${fiat}?coin=${coin}`;
  return (
    <svg
      viewBox={`0 ${P.top} ${P.width} ${P.height}`}
      width="100%"
      role="img"
      aria-labelledby="map-t map-d"
      className="block"
    >
      <title id="map-t">{title}</title>
      <desc id="map-d">
        {withMap.length} currencies with a price for this coin. Coral countries cost more locally, blue cost
        less. The table lists every value with its sign.
      </desc>
      <path d={P.graticule} fill="none" stroke="#E2E2DE" strokeWidth=".5" strokeDasharray="1 3" />
      <path d={P.land} fill="#E4E4E0" stroke="#FFFFFF" strokeWidth=".6" />
      {Object.entries(P.countries).map(([id, d]) => {
        const r = withMap.find((x) => currency(x.fiat).mapId === id);
        const fill = r ? (FILL[r.state] ?? '#E4E4E0') : '#E4E4E0';
        const el = (
          <path
            key={id}
            d={d}
            fill={fill}
            stroke="#FFFFFF"
            strokeWidth=".6"
            opacity={r && FILL[r.state] ? 0.9 : 1}
          />
        );
        return r ? (
          // Mouse shortcut only: the svg is one image to assistive tech, and the table holds every link.
          <Link
            key={id}
            href={href(r.fiat)}
            tabIndex={-1}
            aria-label={`${currency(r.fiat).country}, ${formatPct(r.rawPremium, { sign: true, digits: 1 })}`}
          >
            {el}
          </Link>
        ) : (
          <g key={id}>{el}</g>
        );
      })}
      {withMap
        .filter((r) => r.state !== 'neutral')
        .map((r) => {
          const a = A[currency(r.fiat).mapId!]!;
          const c = r.rawPremium > 0 ? '#E5603A' : '#3B7DDD';
          return (
            <g key={r.fiat}>
              <circle cx={a.x} cy={a.y} r="9" fill={c} opacity=".16" />
              {r.rawPremium > 0 ? (
                <circle cx={a.x} cy={a.y} r="3.6" fill={c} stroke="#fff" strokeWidth="1.5" />
              ) : (
                <rect
                  x={a.x - 3.4}
                  y={a.y - 3.4}
                  width="6.8"
                  height="6.8"
                  rx="1.2"
                  fill={c}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
              )}
            </g>
          );
        })}
      <g className="max-[719px]:hidden">
        {placed.map((l) => (
          <Link key={l.fiat} href={href(l.fiat)} tabIndex={-1} aria-hidden="true">
            <rect x={l.x} y={l.y} width={l.w} height="20" rx="6" fill="#fff" stroke="#E9E9E6" />
            <text
              x={l.x + l.w / 2}
              y={l.y + 14}
              textAnchor="middle"
              style={{ font: "500 11px 'Satoshi', system-ui", fill: '#111111' }}
            >
              {l.text}
            </text>
          </Link>
        ))}
      </g>
    </svg>
  );
}

export function MapLegend({ riftCount, total }: { riftCount: number; total: number }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[12px] text-ink-3">
      <span className="flex items-center gap-1.5">
        <span className="dot bg-coral" />
        Costs more locally (+)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-1.5 w-1.5 rounded-[1px] bg-blue" />
        Costs less locally (−)
      </span>
      <span>
        {riftCount} rift{riftCount === 1 ? '' : 's'} open of {total} currencies
      </span>
    </div>
  );
}

/** Phone view: a ranked list of the top 5 instead of floating labels. */
export function MapTopList({ rows, coin }: { rows: CurrencyRow[]; coin: string }) {
  const top = [...rows].sort((a, b) => Math.abs(b.rawPremium) - Math.abs(a.rawPremium)).slice(0, 5);
  return (
    <ol className="mt-3 flex flex-col divide-y divide-rule min-[720px]:hidden">
      {top.map((r, i) => (
        <li key={r.fiat}>
          <Link
            href={`/street-rate/${r.fiat}?coin=${coin}`}
            className="flex items-center justify-between py-2.5"
          >
            <span>
              <span className="mr-2 text-ink-3">{i + 1}</span>
              {currency(r.fiat).country}
            </span>
            <b className={`font-medium ${r.rawPremium > 0 ? 'text-coral-ink' : 'text-blue-ink'}`}>
              {formatPct(r.rawPremium, { sign: true, digits: 1 })}
            </b>
          </Link>
        </li>
      ))}
    </ol>
  );
}
