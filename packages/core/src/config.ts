/** Tunable thresholds. Everything the engines decide on lives here so tests and config agree. */
export const seismoConfig = {
  binMinutes: 1,
  lookbackHours: 6,
  baselineHours: 24,
  surpriseS: 3,
  gamma: 1,
  maxP1: 0.5,
  minThemeLaunches30m: 3,
  gate: { minTokens: 5, minCreators: 3, minCreatorRatio: 0.3, minMagnitude: 3 },
  creatorWaitMs: 60_000,
  maxInfoPerBurst: 60,
  endAfterQuietMinutes: 10,
  themeActiveHours: 24,
} as const;

export const safetyConfig = {
  devHoldingWarnPct: 10,
  top10WarnPct: 50,
  gtScoreWarnBelow: 20,
} as const;

export const streetRateConfig = {
  tradeSize: 1000,
  minCurrencyVolumeUsd: 50_000,
  minTickerVolumeUsd: 10_000,
  /** Quote sanity filters (UX rebuild, section 2): older, wider or thinner quotes are excluded with a reason. */
  maxTickerAgeMinutes: 15,
  /** Spreads outside 0..maxSpreadPct are bad data or no market (CoinGecko has reported 800%). */
  maxSpreadPct: 2,
  /** Dollars it takes to move the price 2% down. Under this, the book can't be trusted. */
  minDepthUsd: 5_000,
  /**
   * A venue more than this far from the currency's volume-weighted median is a bad print, not a
   * trade: within one country, gaps between exchanges stay under 1% (Makarov and Schoar). Applied
   * when at least minVenuesForOutliers venues quote the currency.
   */
  maxVenueDeviation: 0.01,
  minVenuesForOutliers: 3,
  openNet: 10,
  closeNet: 5,
  snapshotsInARow: 3,
  persistentHours: 24,
  thrustThreshold: 0.0025,
  defaults: {
    jupiterFeePct: 0.001,
    tradingFeePct: 0.0035,
    withdrawalUsd: 0.5,
    baseFeeLamports: 5000,
    typicalPriorityLamports: 10_000,
  },
  slippage: { depthShareTrigger: 0.25, coefficient: 0.02 },
  /** Confidence grades (UX rebuild, section 3). */
  confidence: {
    highVenues: 3,
    highDepthUsd: 100_000,
    mediumDepthUsd: 20_000,
    highQuoteAgeMinutes: 5,
  },
} as const;

/**
 * Currencies where CoinGecko's reference rate is known to differ from what people get on the street,
 * so a premium partly measures that difference and cashing out costs about as much as the gap.
 */
export const streetRateDiffers: Record<string, string> = {
  NGN: 'The naira reference rate can differ from the rate people get.',
  ARS: 'The peso reference rate can differ from the street ("blue") rate.',
  VES: 'The bolívar reference rate can differ from the rate people get.',
};

/** Burst confidence (UX rebuild, section 3). */
export const burstConfidenceConfig = { highTokens: 20, highCreators: 10, highMagnitude: 4 } as const;

/** A metric shows a rate only from this many scored calls (UX rebuild, section 6.7). */
export const minScoredCalls = 30;
