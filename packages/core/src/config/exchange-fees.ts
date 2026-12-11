/**
 * Taker trading fees by CoinGecko exchange id, as a fraction (0.001 = 0.10%).
 * Left empty on purpose: fill it in from each exchange's own fee page, with the date checked.
 * Exchanges not listed use the default of 0.35% from packages/core/src/config.ts.
 */
export const exchangeFees: Record<string, number> = {};

/**
 * Withdrawal fees in USD by CoinGecko exchange id. Empty for the same reason: until a fee is listed
 * here, the default ($0.50) is used and every total that includes it is marked "Estimated".
 */
export const withdrawalFees: Record<string, number> = {};

/** True when any fee in an exchange's breakdown is a default rather than the exchange's own. */
export const feesEstimated = (exchangeId: string | null): boolean =>
  !exchangeId || exchangeFees[exchangeId] == null || withdrawalFees[exchangeId] == null;
