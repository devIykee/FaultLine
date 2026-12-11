import { formatPct } from '@faultline/core/format';
import Link from 'next/link';
import { currency } from '@/lib/currencies';
import anchors from '@/map/anchors.json';
import paths from '@/map/paths.json';
import type { CurrencyRow } from '@/server/types';

const A = anchors as Record<string, { x: number; y: number }>;
const P = paths as {
  width: number;
  height: number;
  top: number;
  graticule: string;
  land: string;
  countries: Record<string, string>;
};

/**
 * Diverging scale that is not red and green (UX rebuild, section 6.2): amber above the global price,
 * violet below, grey within ±0.25%. The sign is always printed next to any value.
 */
export function mapFill(p: number): string {
  const a = Math.abs(p);
  if (a < 0.0025) return 'var(--map-neutral)';
  const step = a >= 0.03 ? 3 : a >= 0.01 ? 2 : 1;
  return `var(--map-${p > 0 ? 'up' : 'down'}-${step})`;
}

const anchorOf = (fiat: string) => {
  const ids = currency(fiat).mapIds;
  // The euro area's dot sits on Germany.
  const id = fiat === 'EUR' ? '276' : ids[0];
  return id ? A[id] : undefined;
};

interface Label {
  fiat: string;
  text: string;
  x: number;
  y: number;
  w: number;
}

/** Labels for the top 3 premiums and the deepest discount: beside the dot, never overlapping. */
function placeLabels(rows: CurrencyRow[]): Label[] {
  const up = rows
    .filter((r) => r.rawPremium >= 0.0025)
    .sort((a, b) => b.rawPremium - a.rawPremium)
    .slice(0, 3);
  const down = rows
    .filter((r) => r.rawPremium <= -0.0025)
    .sort((a, b) => a.rawPremium - b.rawPremium)
    .slice(0, 1);
  const out: Label[] = [];
  const boxes: [number, number, number, number][] = [];
  for (const r of [...up, ...down]) {
    const a = anchorOf(r.fiat);
    if (!a) continue;
    const text = `${currency(r.fiat).country} ${formatPct(r.rawPremium, { sign: true, digits: 1 })}`;
    const w = 16 + text.length * 5.6;
    const right = a.x + 10 + w <= P.width - 4;
    for (const [left, dy] of [
      [!right, -10],
      [!right, 3],
      [right, -10],
      [right, 3],
    ] as [boolean, number][]) {
      const x = left ? a.x - 10 - w : a.x + 10;
      const y = a.y + dy;
      if (x < 2 || x + w > P.width - 2) continue;
      const box: [number, number, number, number] = [x - 2, y - 2, x + w + 2, y + 20];
      if (boxes.every((b) => box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3])) {
        boxes.push(box);
        out.push({ fiat: r.fiat, text, x, y, w });
        break;
      }
    }
  }
  return out;
}

export function WorldMap({
  rows,
  coin,
  title,
  height,
}: {
  rows: CurrencyRow[];
  coin: string;
  title: string;
  /** Fixed height in px: the map is cropped to a strip, not scaled down. */
  height?: number;
}) {
  const byShape = new Map<string, CurrencyRow>();
  for (const r of rows) for (const id of currency(r.fiat).mapIds) byShape.set(id, r);
  const onMap = rows.filter((r) => anchorOf(r.fiat));
  const placed = placeLabels(onMap);
  const q = coin === 'tether' ? '' : `?coin=${coin}`;
  const href = (fiat: string) => `/street-rate/${fiat.toLowerCase()}${q}`;
  return (
    <svg
      viewBox={`0 ${P.top} ${P.width} ${P.height}`}
      width="100%"
      height={height}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-labelledby="map-t map-d"
      className="block"
    >
      <title id="map-t">{title}</title>
      <desc id="map-d">
        {onMap.length} currencies on the map. Amber countries trade above the global price, violet below. The
        table lists every value with its sign.
      </desc>
      <path d={P.graticule} fill="none" stroke="var(--map-grid)" strokeWidth=".5" strokeDasharray="1 3" />
      <path d={P.land} fill="var(--map-land)" stroke="var(--map-border)" strokeWidth=".6" />
      {Object.entries(P.countries).map(([id, d]) => {
        const r = byShape.get(id);
        const el = (
          <path
            key={id}
            d={d}
            fill={r ? mapFill(r.rawPremium) : 'var(--map-land)'}
            stroke="var(--map-border)"
            strokeWidth=".6"
          />
        );
        return r ? (
          // Mouse shortcut only: the svg is one image to assistive tech, and the table holds every link.
          <Link
            key={id}
            href={href(r.fiat)}
            tabIndex={-1}
            aria-label={`${r.country}, ${formatPct(r.rawPremium, { sign: true, digits: 1 })}`}
          >
            <title>{`${r.country} ${formatPct(r.rawPremium, { sign: true, digits: 1 })}`}</title>
            {el}
          </Link>
        ) : (
          <g key={id}>{el}</g>
        );
      })}
      {onMap
        .filter(
          (r) => Math.abs(r.rawPremium) >= 0.0025 || !currency(r.fiat).mapIds.some((id) => P.countries[id]),
        )
        .map((r) => {
          const a = anchorOf(r.fiat)!;
          const c = mapFill(r.rawPremium);
          return (
            <Link key={r.fiat} href={href(r.fiat)} tabIndex={-1} aria-hidden="true">
              <circle cx={a.x} cy={a.y} r="3.4" fill={c} stroke="var(--surface)" strokeWidth="1.4" />
            </Link>
          );
        })}
      <g className="max-[639px]:hidden">
        {placed.map((l) => (
          <Link key={l.fiat} href={href(l.fiat)} tabIndex={-1} aria-hidden="true">
            <rect
              x={l.x}
              y={l.y}
              width={l.w}
              height="18"
              rx="4"
              fill="var(--surface)"
              stroke="var(--border)"
            />
            <text
              x={l.x + l.w / 2}
              y={l.y + 12.5}
              textAnchor="middle"
              style={{ font: '500 10px var(--font-sans)', fill: 'var(--text-1)' }}
            >
              {l.text}
            </text>
          </Link>
        ))}
      </g>
    </svg>
  );
}

export function MapLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-3">
      <span className="flex items-center gap-1.5">
        <span className="swatch" style={{ background: 'var(--map-up-3)' }} />
        Above global price (+)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="swatch" style={{ background: 'var(--map-down-3)' }} />
        Below global price (−)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="swatch" style={{ background: 'var(--map-neutral)' }} />
        Within 0.25%
      </span>
    </div>
  );
}
