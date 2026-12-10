/** Price reaction since detection and the summary sentence for "Where it trades" (B8 step 8b). */
import { formatPct, formatClock } from './format.js';

export function changeSince(
  priceAt: number | null | undefined,
  priceNow: number | null | undefined,
): number | null {
  if (!priceAt || priceNow == null || priceAt <= 0) return null;
  return priceNow / priceAt - 1;
}

export interface MarketReaction {
  role: 'original' | 'copycat';
  change: number | null;
  buyersH1: number | null;
}

export function buyerShare(markets: MarketReaction[]): number | null {
  const orig = markets.find((m) => m.role === 'original');
  if (!orig || orig.buyersH1 == null) return null;
  let total = 0;
  for (const m of markets) total += m.buyersH1 ?? 0;
  if (total <= 0) return null;
  return orig.buyersH1 / total;
}

const SHARE_WORDS: [number, string][] = [
  [0.875, 'Nine in ten'],
  [0.7, 'Three in four'],
  [0.6, 'Two in three'],
  [0.45, 'About half of'],
  [0.3, 'One in three'],
  [0.2, 'One in four'],
  [0, 'Few'],
];

export function shareWords(share: number): string {
  for (const [min, w] of SHARE_WORDS) if (share >= min) return w;
  return 'Few';
}

/** Builds the reaction sentence from data only; clauses the data can't support are left out. */
export function reactionSummary(detectedAt: number, markets: MarketReaction[], tz?: string): string {
  const orig = markets.find((m) => m.role === 'original');
  const copies = markets.filter((m) => m.role === 'copycat' && m.change != null);
  const parts: string[] = [];
  const clauses: string[] = [];
  if (orig?.change != null) clauses.push(`the original is ${dir(orig.change)}`);
  if (copies.length) {
    const avg = copies.reduce((s, m) => s + (m.change ?? 0), 0) / copies.length;
    clauses.push(`the copycats are ${dir(avg)} on average`);
  }
  if (clauses.length)
    parts.push(
      `Since Faultline spotted the burst at ${formatClock(detectedAt, tz)}, ${clauses.join(' and ')}.`,
    );
  const share = buyerShare(markets);
  if (share != null && markets.length > 1) {
    parts.push(`${shareWords(share)} buyers in the last hour chose the original.`);
  }
  return parts.join(' ');
}

function dir(x: number): string {
  if (Math.abs(x) < 0.005) return 'flat';
  return `${x > 0 ? 'up' : 'down'} ${formatPct(Math.abs(x), { sign: false, digits: 0 })}`;
}
