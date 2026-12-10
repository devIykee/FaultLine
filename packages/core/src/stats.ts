/** Intervals and summaries for the track record (B3, B13). */
export interface Interval {
  p: number;
  low: number;
  high: number;
  margin: number;
  method: 'normal' | 'wilson';
  n: number;
}

const Z = 1.96;

export function normalInterval(k: number, n: number): Interval {
  const p = n ? k / n : 0;
  const margin = n ? Z * Math.sqrt((p * (1 - p)) / n) : 1;
  return { p, low: Math.max(0, p - margin), high: Math.min(1, p + margin), margin, method: 'normal', n };
}

export function wilsonInterval(k: number, n: number): Interval {
  if (!n) return { p: 0, low: 0, high: 1, margin: 0.5, method: 'wilson', n };
  const p = k / n;
  const den = 1 + (Z * Z) / n;
  const centre = (p + (Z * Z) / (2 * n)) / den;
  const half = (Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n))) / den;
  return {
    p,
    low: Math.max(0, centre - half),
    high: Math.min(1, centre + half),
    margin: half,
    method: 'wilson',
    n,
  };
}

/** Normal approximation unless n < 100 or p sits near 0 or 1, then Wilson. */
export function proportionInterval(k: number, n: number): Interval {
  const p = n ? k / n : 0;
  if (n < 100 || n * p < 10 || n * (1 - p) < 10) return wilsonInterval(k, n);
  return normalInterval(k, n);
}

export function quantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function medianIqr(values: number[]): {
  median: number | null;
  q1: number | null;
  q3: number | null;
  n: number;
} {
  const s = [...values].sort((a, b) => a - b);
  return { median: quantile(s, 0.5), q1: quantile(s, 0.25), q3: quantile(s, 0.75), n: s.length };
}
