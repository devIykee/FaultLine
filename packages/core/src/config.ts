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
  maxTickerAgeMinutes: 30,
  /** Spreads outside 0..maxSpreadPct are bad data (CoinGecko has reported -800%). */
  maxSpreadPct: 5,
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
} as const;
