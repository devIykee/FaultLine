/** Confidence grades for every signal (UX rebuild, section 3). Pure, so the worker, web and tests agree. */
import { burstConfidenceConfig, streetRateConfig, streetRateDiffers } from './config.js';

export type Grade = 'high' | 'medium' | 'low';

export interface Confidence {
  grade: Grade;
  /** One line a person can read: "Based on 1 exchange". */
  reason: string;
}

export interface RiftConfidenceInput {
  fiat: string;
  /** Exchanges that passed the quote filters. */
  venues: number;
  /** Dollars that move the best exchange's price 2% down. */
  depthUsd: number | null;
  /** Age of the best exchange's last trade when the snapshot was taken, in ms. */
  quoteAgeMs: number | null;
}

const k = (usd: number) =>
  `$${usd >= 1_000_000 ? `${(usd / 1e6).toFixed(1)}M` : `${Math.round(usd / 1000)}K`}`;

export function riftConfidence(i: RiftConfidenceInput, cfg = streetRateConfig): Confidence {
  const c = cfg.confidence;
  const differs = streetRateDiffers[i.fiat.toUpperCase()];
  if (i.venues <= 1) return { grade: 'low', reason: 'Based on 1 exchange' };
  if (i.depthUsd == null) return { grade: 'low', reason: 'Order book depth not reported' };
  if (i.depthUsd < c.mediumDepthUsd)
    return { grade: 'low', reason: `Thin book: ${k(i.depthUsd)} moves the price 2%` };
  if (differs) return { grade: 'low', reason: differs };
  const fresh = i.quoteAgeMs != null && i.quoteAgeMs <= c.highQuoteAgeMinutes * 60_000;
  if (i.venues >= c.highVenues && i.depthUsd > c.highDepthUsd && fresh)
    return { grade: 'high', reason: `${i.venues} exchanges, ${k(i.depthUsd)} to move the price 2%` };
  if (i.venues < c.highVenues) return { grade: 'medium', reason: `Based on ${i.venues} exchanges` };
  if (i.depthUsd <= c.highDepthUsd) return { grade: 'medium', reason: `${k(i.depthUsd)} moves the price 2%` };
  return {
    grade: 'medium',
    reason:
      i.quoteAgeMs == null
        ? 'Last trade time not reported'
        : `Last trade ${Math.round(i.quoteAgeMs / 60_000)} min before the snapshot`,
  };
}

export interface BurstConfidenceInput {
  tokens: number;
  creators: number;
  magnitude: number;
  /** Whether the burst passed the publishing gate. A theme still forming has not. */
  published: boolean;
}

export function burstConfidence(i: BurstConfidenceInput, cfg = burstConfidenceConfig): Confidence {
  if (!i.published) return { grade: 'low', reason: 'Near the threshold, not published' };
  if (i.tokens >= cfg.highTokens && i.creators >= cfg.highCreators && i.magnitude >= cfg.highMagnitude)
    return {
      grade: 'high',
      reason: `${i.tokens} tokens from ${i.creators} creators at M${i.magnitude.toFixed(1)}`,
    };
  return { grade: 'medium', reason: 'Passed the checks, below the high bar' };
}

export const GRADE_LABEL: Record<Grade, string> = { high: 'High', medium: 'Medium', low: 'Low' };
