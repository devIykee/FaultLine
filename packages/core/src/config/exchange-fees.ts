/**
 * Taker trading fees by CoinGecko exchange id, as a fraction (0.001 = 0.10%).
 * Left empty on purpose: fill it in from each exchange's own fee page, with the date checked.
 * Exchanges not listed use the default of 0.35% from packages/core/src/config.ts.
 */
export const exchangeFees: Record<string, number> = {};
