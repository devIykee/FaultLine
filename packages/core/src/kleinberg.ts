/**
 * Kleinberg's two-state batched burst model (Data Mining and Knowledge Discovery 7:373–397, 2003).
 * Each bin t has d_t launches in total and r_t in the theme. State 0 expects share p0, state 1 expects p1.
 */

export interface KleinbergOptions {
  s?: number;
  gamma?: number;
  maxP1?: number;
}

export interface KleinbergResult {
  states: (0 | 1)[];
  /** The most recent run in state 1, as inclusive bin indexes, or null. */
  burst: { start: number; end: number } | null;
  inBurstNow: boolean;
  p0: number;
  p1: number;
}

/** ln C(n, k) via lgamma. */
export function lnChoose(n: number, k: number): number {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
}

// Lanczos approximation, good to ~15 digits for the positive reals we need.
const G = 7;
const C = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
export function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const z = x - 1;
  let a = C[0]!;
  const t = z + G + 0.5;
  for (let i = 1; i < G + 2; i++) a += C[i]! / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

export function binCost(d: number, r: number, p: number): number {
  if (d === 0) return 0;
  const rr = Math.min(r, d);
  return -(lnChoose(d, rr) + rr * Math.log(p) + (d - rr) * Math.log1p(-p));
}

/** Baseline share from the previous day: (theme launches + 1) / (all launches + 1). */
export function baselineShare(themePrev: number, allPrev: number): number {
  return (themePrev + 1) / (allPrev + 1);
}

export function detectBursts(
  d: number[],
  r: number[],
  p0: number,
  opts: KleinbergOptions = {},
): KleinbergResult {
  const s = opts.s ?? 3;
  const gamma = opts.gamma ?? 1;
  const p1 = Math.min(s * p0, opts.maxP1 ?? 0.5);
  const n = d.length;
  if (n === 0) return { states: [], burst: null, inBurstNow: false, p0, p1 };
  const up = gamma * Math.log(Math.max(n, 2));
  const ps = [p0, p1];
  // Viterbi over two states, starting in state 0.
  let cost: number[] = [binCost(d[0]!, r[0]!, p0), up + binCost(d[0]!, r[0]!, p1)];
  const back: number[][] = [[0, 0]];
  for (let t = 1; t < n; t++) {
    const next: number[] = [0, 0];
    const bt: number[] = [0, 0];
    for (let j = 0; j < 2; j++) {
      let best = Number.POSITIVE_INFINITY;
      let arg = 0;
      for (let i = 0; i < 2; i++) {
        const trans = j > i ? up : 0;
        const c = cost[i]! + trans;
        if (c < best) {
          best = c;
          arg = i;
        }
      }
      next[j] = best + binCost(d[t]!, r[t]!, ps[j]!);
      bt[j] = arg;
    }
    cost = next;
    back.push(bt);
  }
  const states: (0 | 1)[] = new Array(n);
  let st = cost[1]! < cost[0]! ? 1 : 0;
  for (let t = n - 1; t >= 0; t--) {
    states[t] = st as 0 | 1;
    st = back[t]![st]!;
  }
  let burst: { start: number; end: number } | null = null;
  for (let t = n - 1; t >= 0; t--) {
    if (states[t] === 1) {
      let start = t;
      while (start > 0 && states[start - 1] === 1) start--;
      burst = { start, end: t };
      break;
    }
  }
  return { states, burst, inBurstNow: states[n - 1] === 1, p0, p1 };
}
