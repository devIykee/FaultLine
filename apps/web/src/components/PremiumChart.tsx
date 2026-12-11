'use client';
import { formatPct } from '@faultline/core/format';
import { useId, useMemo, useRef, useState } from 'react';
import { useAmount } from '@/lib/amount';

export interface SeriesPoint {
  t: number;
  v: number;
  /** Cost share of the amount at that time, for the tooltip's "kept". */
  costPct?: number | null;
}

const W = 800;
const PAD_L = 48;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 24;

/** Nice tick step for a span: 1, 2 or 5 times a power of ten. */
function ticks(lo: number, hi: number, count = 4): number[] {
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw || 1e-4));
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12; v += step) out.push(Math.round(v / step) * step);
  return out.slice(0, 5);
}

const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayClock = (t: number) =>
  `${new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${clock(t)}`;

/**
 * Premium over time (UX rebuild, 6.3 and bug 6): y domain padded so labels never collide, 3 to 4 ticks,
 * a shaded normal range, the cost line labelled at its right end, the range with no data greyed as
 * "Collecting", a hover tooltip, and a "Show data" table for screen readers and checking.
 */
export function PremiumChart({
  points,
  start,
  end,
  costPct,
  costLabel = 'Costs',
  normal,
  collectingSince,
  height = 240,
  summary,
  valueLabel = 'Premium',
  longSpan = false,
}: {
  points: SeriesPoint[];
  start: number;
  end: number;
  costPct: number | null;
  costLabel?: string;
  normal?: { low: number; high: number } | null;
  collectingSince?: number | null;
  height?: number;
  summary: string;
  valueLabel?: string;
  longSpan?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { amount } = useAmount();
  const id = useId();
  const { lo, hi, x, y, yt } = useMemo(() => {
    const vals = points.map((p) => p.v);
    if (costPct != null) vals.push(costPct);
    if (normal) vals.push(normal.low, normal.high);
    vals.push(0);
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    // Pad: at least 0 to max + 20%, so a flat line never sits on a label.
    const span = Math.max(hi - lo, Math.abs(hi) * 0.5, 0.005);
    hi += span * 0.2;
    lo -= lo < 0 ? span * 0.2 : 0;
    const plotH = height - PAD_T - PAD_B;
    const x = (t: number) => PAD_L + ((t - start) / (end - start || 1)) * (W - PAD_L - PAD_R);
    const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo || 1)) * plotH;
    return { lo, hi, x, y, yt: ticks(lo, hi) };
  }, [points, costPct, normal, start, end, height]);
  if (points.length < 2)
    return (
      <div className="grid place-items-center rounded-[8px] bg-fill t-label text-ink-3" style={{ height }}>
        Collecting data. The chart appears after two snapshots.
      </div>
    );
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const last = points[points.length - 1]!;
  const area = `${d}L${x(last.t).toFixed(1)} ${y(Math.max(lo, 0))}L${x(points[0]!.t).toFixed(1)} ${y(Math.max(lo, 0))}Z`;
  const firstT = points[0]!.t;
  const gapEnd = collectingSince ?? (firstT - start > (end - start) * 0.04 ? firstT : null);
  const pct = (px: number) => `${((px / W) * 100).toFixed(2)}%`;
  const ypct = (py: number) => `${((py / height) * 100).toFixed(2)}%`;
  const hp = hover != null ? points[hover] : null;
  const fmtT = longSpan ? dayClock : clock;
  // Approximate: costs taken as a share of the amount at that time (fixed fees not split out).
  const keptAt = (p: SeriesPoint) => (p.costPct == null ? null : (p.v - p.costPct) * amount);
  const xTicks = [start, start + (end - start) / 2, end];
  return (
    <figure>
      <figcaption className="sr-only" id={`${id}-s`}>
        {summary}
      </figcaption>
      <div
        ref={box}
        className="chart-box relative select-none"
        style={{ ['--h' as string]: height }}
        onPointerMove={(e) => {
          const r = box.current!.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          let bd = Infinity;
          points.forEach((p, i) => {
            const dd = Math.abs(x(p.t) - px);
            if (dd < bd) [best, bd] = [i, dd];
          });
          setHover(best);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-labelledby={`${id}-s`}
        >
          {yt.map((v) => (
            <line
              key={v}
              x1={PAD_L}
              x2={W - PAD_R}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--border)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              strokeDasharray={v === 0 ? undefined : '2 4'}
            />
          ))}
          {gapEnd != null && gapEnd > start && (
            <rect
              x={PAD_L}
              y={PAD_T}
              width={Math.max(0, x(gapEnd) - PAD_L)}
              height={height - PAD_T - PAD_B}
              fill="var(--surface-2)"
            />
          )}
          {normal && (
            <rect
              x={PAD_L}
              width={W - PAD_L - PAD_R}
              y={y(normal.high)}
              height={Math.max(1, y(normal.low) - y(normal.high))}
              fill="var(--down)"
              opacity=".08"
            />
          )}
          <path d={area} fill={last.v >= 0 ? 'var(--up)' : 'var(--down)'} opacity=".08" />
          {costPct != null && (
            <line
              x1={PAD_L}
              x2={W - PAD_R}
              y1={y(costPct)}
              y2={y(costPct)}
              stroke="var(--text-3)"
              strokeWidth="1.25"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path
            d={d}
            fill="none"
            stroke={last.v >= 0 ? 'var(--up)' : 'var(--down)'}
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {hp && (
            <line
              x1={x(hp.t)}
              x2={x(hp.t)}
              y1={PAD_T}
              y2={height - PAD_B}
              stroke="var(--text-3)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {yt.map((v) => (
          <span
            key={v}
            className="absolute left-0 w-[44px] -translate-y-1/2 text-right t-caption text-ink-3"
            style={{ top: ypct(y(v)) }}
            aria-hidden="true"
          >
            {formatPct(v, { sign: true, digits: Math.abs(hi - lo) < 0.02 ? 1 : 0 })}
          </span>
        ))}
        {costPct != null && (
          <span
            className="absolute right-3 -translate-y-[calc(100%+2px)] rounded-[4px] bg-surface px-1 t-caption text-ink-2"
            style={{ top: ypct(y(costPct)) }}
            aria-hidden="true"
          >
            {costLabel} {formatPct(costPct, { sign: false, digits: 1 })}
          </span>
        )}
        {normal && (
          <span
            className="absolute left-[52px] t-caption text-down-text"
            style={{ top: ypct(y(normal.high)), transform: 'translateY(2px)' }}
            aria-hidden="true"
          >
            Normal range, 30 d
          </span>
        )}
        {gapEnd != null && gapEnd > start && x(gapEnd) - PAD_L > 90 && (
          <span
            className="absolute top-3 t-caption text-ink-3"
            style={{ left: pct(PAD_L + 8) }}
            aria-hidden="true"
          >
            Collecting since {fmtT(gapEnd)}
          </span>
        )}
        {hp && (
          <span
            className="pointer-events-none absolute top-0 z-10 rounded-[6px] border border-rule bg-surface px-2.5 py-1.5 t-caption shadow-[var(--shadow)]"
            style={{
              left: pct(x(hp.t)),
              transform: x(hp.t) > W * 0.6 ? 'translateX(calc(-100% - 8px))' : 'translateX(8px)',
            }}
            aria-hidden="true"
          >
            <span className="block text-ink-3">{dayClock(hp.t)}</span>
            <span className="block">
              {valueLabel} <b className="num font-medium">{formatPct(hp.v, { sign: true, digits: 2 })}</b>
            </span>
            {keptAt(hp) != null && (
              <span className="block">
                Kept on ${amount.toLocaleString('en-US')}{' '}
                <b className="num font-medium">
                  {keptAt(hp)! < 0 ? '−' : '+'}${Math.abs(keptAt(hp)!).toFixed(0)}
                </b>
                <span className="text-ink-3"> (approx.)</span>
              </span>
            )}
          </span>
        )}
        {xTicks.map((t, i) => (
          <span
            key={t}
            className="absolute bottom-0 t-caption whitespace-nowrap text-ink-3"
            style={{
              left: pct(x(t)),
              transform:
                i === 0 ? 'none' : i === xTicks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
            }}
            aria-hidden="true"
          >
            {i === xTicks.length - 1 ? 'Now' : fmtT(t)}
          </span>
        ))}
      </div>
      <button
        type="button"
        className="mt-2 inline-flex min-h-[32px] items-center t-caption text-ink-3 underline underline-offset-2 hover:text-ink"
        aria-expanded={table}
        onClick={() => setTable((s) => !s)}
      >
        {table ? 'Hide data' : 'Show data'}
      </button>
      {table && (
        <div className="scroll-x mt-2 max-h-[240px] overflow-y-auto">
          <table className="tbl">
            <caption className="sr-only">{summary}</caption>
            <thead>
              <tr>
                <th>Time</th>
                <th className="r">{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.t}>
                  <td>{dayClock(p.t)}</td>
                  <td className="r num">{formatPct(p.v, { sign: true, digits: 2 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}
