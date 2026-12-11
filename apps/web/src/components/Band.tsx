'use client';
import { barHeights, placeFlags } from '@faultline/core/band';
import { useEffect, useMemo, useState } from 'react';
import type { Band as BandData } from '@/server/types';
import { useLive } from './Live';

const BIN = 10_000;
const W = 820;

function labelWidth(text: string) {
  return 30 + text.length * 6.4;
}

/**
 * The seismograph band (B12): one rounded bar per 10-second bin, height k·√launches, neutral grey,
 * green inside a published burst, a coral line at "now", and frosted pill flags at detection times.
 */
export function Band({
  data,
  height = 120,
  live = true,
  themeOnly = false,
  ariaLabel,
  startLabel,
  showList = true,
}: {
  data: BandData;
  height?: number;
  live?: boolean;
  themeOnly?: boolean;
  ariaLabel: string;
  startLabel: string;
  showList?: boolean;
}) {
  const [counts, setCounts] = useState(data.counts);
  const [range, setRange] = useState({ start: data.start, end: data.end });
  const { onBin } = useLive();

  useEffect(() => {
    setCounts(data.counts);
    setRange({ start: data.start, end: data.end });
  }, [data]);

  useEffect(() => {
    if (!live || themeOnly) return;
    return onBin((b) => {
      setRange((r) => {
        if (b.binStart <= r.end) {
          const i = Math.round((b.binStart - r.start) / BIN);
          setCounts((c) => (i >= 0 && i < c.length ? c.map((v, j) => (j === i ? b.total : v)) : c));
          return r;
        }
        // A new bin: slide the window right, keeping its length.
        const steps = Math.round((b.binStart - r.end) / BIN);
        setCounts((c) => [...c.slice(steps), ...new Array(Math.max(0, steps - 1)).fill(0), b.total]);
        return { start: r.start + steps * BIN, end: b.binStart };
      });
    });
  }, [live, themeOnly, onBin]);

  const n = counts.length;
  const step = W / n;
  const barW = Math.max(1, step * 0.62);
  const axis = 34 + (height - 52) / 2;
  const heights = useMemo(() => barHeights(counts, height - 58, 3), [counts, height]);
  const xOf = (t: number) => ((t - range.start) / (range.end - range.start || 1)) * (W - step) + step / 2;
  const inBurst = (t: number) =>
    data.bursts.some((b) => t >= b.startedAt && t <= (b.endedAt ?? range.end + BIN));

  const flags = useMemo(() => {
    const visible = data.bursts
      .filter((b) => b.detectedAt >= range.start && b.detectedAt <= range.end + BIN)
      .map((b) => ({
        ...b,
        x: ((b.detectedAt - range.start) / (range.end - range.start || 1)) * (W - step) + step / 2,
        label: `M${b.magnitude.toFixed(1)} ${b.label}`,
      }));
    const placed = placeFlags(visible, 56);
    // Labels never overlap: walk left to right, larger bursts first keep their space.
    const boxes: [number, number][] = [];
    const order = [...placed].sort((a, b) => b.magnitude - a.magnitude);
    const keep = new Set<string>();
    for (const f of order) {
      if (!f.showLabel) continue;
      const w = labelWidth(f.label);
      const x0 = Math.min(f.x - 6, W - w);
      if (boxes.every(([a, b]) => x0 + w < a || x0 > b)) {
        boxes.push([x0, x0 + w]);
        keep.add(f.id);
      }
    }
    return placed.map((f) => ({ ...f, showLabel: keep.has(f.id) }));
  }, [data.bursts, range, step]);

  const top = 34;
  const pct = (x: number) => `${((x / W) * 100).toFixed(2)}%`;
  return (
    <div>
      <div className="band-box relative" style={{ ['--h' as string]: height }}>
        <svg
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={ariaLabel}
        >
          <g className="trace-in">
            {counts.map((c, i) => {
              const t = range.start + i * BIN;
              const h = heights[i]!;
              return (
                <rect
                  key={t}
                  x={(i * step + (step - barW) / 2).toFixed(1)}
                  y={(axis - h / 2).toFixed(1)}
                  width={barW.toFixed(2)}
                  height={h.toFixed(1)}
                  rx={Math.min(1.6, barW / 2)}
                  fill={inBurst(t) && c > 0 ? '#1F9D5C' : '#D4D4CF'}
                />
              );
            })}
          </g>
          {flags.map((f) => (
            <line
              key={f.id}
              x1={f.x}
              x2={f.x}
              y1={top - 6}
              y2={height - 18}
              stroke="#1F9D5C"
              strokeWidth="1"
              strokeDasharray="2 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <line
            x1={W - step / 2}
            x2={W - step / 2}
            y1={top}
            y2={height}
            stroke="#E5603A"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {flags.map((f) => (
          <a
            key={f.id}
            href={`/seismograph/${f.id}`}
            className="absolute top-0 inline-flex h-[26px] items-center gap-1.5 rounded-md border border-[#E9E9E6] bg-white px-2.5 text-[11.5px] font-medium whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(0,0,0,.05)] backdrop-blur"
            style={{
              left: pct(f.x),
              transform: f.x > W - labelWidth(f.label) ? 'translateX(-100%)' : 'translateX(-8px)',
            }}
            aria-label={`${f.label}, see the burst`}
          >
            <span className="dot bg-green" />
            <span className={f.showLabel ? 'max-[719px]:hidden' : 'hidden'}>{f.label}</span>
            <span className={f.showLabel ? 'min-[720px]:hidden' : ''}>M{f.magnitude.toFixed(1)}</span>
          </a>
        ))}
        <span className="absolute bottom-0 left-0 text-[12px] font-medium text-ink-3">{startLabel}</span>
        <span className="absolute right-1 bottom-0 text-[12px] font-medium text-ink-3">Now</span>
      </div>
      {showList && flags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2 min-[720px]:hidden" aria-label="Bursts on the band">
          {flags.map((f) => (
            <li key={f.id}>
              <a className="pill" href={`/seismograph/${f.id}`}>
                <span className="dot bg-green" />
                {f.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
