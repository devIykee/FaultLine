import type { ReactNode } from 'react';

export interface Pt {
  t: number;
  v: number;
}

const W = 800;

/**
 * Hand-drawn line chart (direction B): 2px line with a 16% area, optional dashed comparison line,
 * optional volume bars, a marker line and a value tag on the last point. Text sits in HTML over the SVG,
 * so the chart can keep its height on phones without stretching the type.
 */
export function LineChart({
  points,
  height = 220,
  color = '#111111',
  area = 'rgba(17,17,17,.05)',
  grid = '#E9E9E6',
  compare,
  volume,
  marker,
  tag,
  yTicks,
  xLabels,
  ariaLabel,
  dark = false,
  zero = false,
  textColor,
}: {
  points: Pt[];
  height?: number;
  color?: string;
  area?: string;
  grid?: string;
  compare?:
    | { points: Pt[]; label?: string; color?: string }
    | { value: number; label: string; color?: string };
  volume?: Pt[];
  marker?: { t: number; label: ReactNode };
  tag?: string;
  yTicks?: { v: number; label: string }[];
  xLabels: { t: number; label: ReactNode }[];
  ariaLabel: string;
  dark?: boolean;
  zero?: boolean;
  textColor?: string;
}) {
  if (points.length < 2) return <p className="sub">Not enough data yet to draw this chart.</p>;
  const t0 = Math.min(points[0]!.t, xLabels[0]?.t ?? Infinity);
  const t1 = Math.max(points[points.length - 1]!.t, xLabels[xLabels.length - 1]?.t ?? -Infinity);
  const vals = points.map((p) => p.v);
  if (compare && 'value' in compare) vals.push(compare.value);
  if (compare && 'points' in compare) vals.push(...compare.points.map((p) => p.v));
  if (yTicks) vals.push(...yTicks.map((y) => y.v));
  if (zero) vals.push(0);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
  lo -= pad;
  hi += pad;
  const volH = volume ? height * 0.22 : 0;
  const top = 26;
  const plotH = height - top - 24 - volH;
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo || 1)) * plotH;
  const line = (ps: Pt[]) =>
    ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const d = line(points);
  const last = points[points.length - 1]!;
  const areaD = `${d}L${x(last.t).toFixed(1)} ${top + plotH}L${x(points[0]!.t).toFixed(1)} ${top + plotH}Z`;
  const vmax = volume ? Math.max(1, ...volume.map((p) => p.v)) : 1;
  const pct = (px: number) => `${((px / W) * 100).toFixed(2)}%`;
  const ypct = (py: number) => `${((py / height) * 100).toFixed(2)}%`;
  const txt = textColor ?? (dark ? 'rgba(255,255,255,.75)' : '#6E6E6A');
  const cmpColor = compare?.color ?? (dark ? 'rgba(255,255,255,.6)' : '#6E6E6A');
  const children: ReactNode[] = [];
  return (
    <div className="chart-box relative" style={{ ['--w' as string]: W, ['--h' as string]: height }}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        role="img"
        aria-label={ariaLabel}
      >
        {(yTicks ?? []).map((tk) => (
          <line
            key={tk.v}
            x1="0"
            x2={W}
            y1={y(tk.v)}
            y2={y(tk.v)}
            stroke={grid}
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {zero && (
          <line
            x1="0"
            x2={W}
            y1={y(0)}
            y2={y(0)}
            stroke={grid}
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <path d={areaD} fill={area} />
        {compare && 'value' in compare && (
          <line
            x1="0"
            x2={W}
            y1={y(compare.value)}
            y2={y(compare.value)}
            stroke={cmpColor}
            strokeWidth="1.5"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {compare && 'points' in compare && compare.points.length > 1 && (
          <path
            d={line(compare.points)}
            fill="none"
            stroke={cmpColor}
            strokeWidth="1.5"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        {volume?.map((p) => (
          <rect
            key={p.t}
            x={x(p.t) - 1}
            y={height - 20 - (p.v / vmax) * volH}
            width="2.4"
            height={(p.v / vmax) * volH}
            fill={dark ? 'rgba(255,255,255,.45)' : '#D4D4CF'}
          />
        ))}
        {marker && (
          <line
            x1={x(marker.t)}
            x2={x(marker.t)}
            y1={top - 8}
            y2={height - 20}
            stroke="#1F9D5C"
            strokeWidth="1.2"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {children}
      {(yTicks ?? []).map((tk) => (
        <span
          key={tk.v}
          className="absolute left-0 -translate-y-full text-[11px]"
          style={{ top: ypct(y(tk.v)), color: txt }}
        >
          {tk.label}
        </span>
      ))}
      {compare?.label && (
        <span
          className={`absolute left-1 -translate-y-[calc(100%+3px)] rounded-md px-1.5 py-px text-[11.5px] ${dark ? '' : 'bg-white/85'}`}
          style={{
            top: ypct(
              'value' in compare ? y(compare.value) : y(compare.points[compare.points.length - 1]?.v ?? 0),
            ),
            color: txt,
          }}
        >
          {compare.label}
        </span>
      )}
      {marker && (
        <span
          className="absolute top-0 rounded-md border border-rule bg-white px-2 py-0.5 text-[11px] font-medium text-ink-2"
          style={{
            left: pct(x(marker.t)),
            transform: x(marker.t) > W * 0.75 ? 'translateX(-100%)' : 'translateX(-10%)',
          }}
        >
          {marker.label}
        </span>
      )}
      {tag && (
        <span
          className={`absolute rounded-md px-2 py-1 text-[11.5px] font-medium whitespace-nowrap ${dark ? 'bg-ink text-white' : 'bg-ink text-white'}`}
          style={{ right: 0, top: ypct(y(last.v)), transform: 'translateY(-130%)' }}
        >
          {tag}
        </span>
      )}
      <span
        className="absolute h-2 w-2 rounded-full"
        style={{ right: '-3px', top: ypct(y(last.v)), transform: 'translateY(-50%)', background: color }}
        aria-hidden="true"
      />
      {xLabels.map((l, i) => (
        <span
          key={l.t}
          className="absolute bottom-0 text-[11px] whitespace-nowrap"
          style={{
            left: pct(x(l.t)),
            color: txt,
            transform: i === 0 ? 'none' : i === xLabels.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
          }}
        >
          {l.label}
        </span>
      ))}
    </div>
  );
}
