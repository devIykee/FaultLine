/** "Why the gap exists": research lines from B3, exactly as written there, and the caution callout. */
/** B14: shown wherever a gap is shown with a route. */
export const CAUTION = 'Part of this gap may not be yours to take. Check local rules before you trade.';

export const PERSISTENT =
  "This gap has lasted over a day. Gaps that last usually mean money can't move freely here, through capital controls or limited banking access. Treat it as a sign of currency stress, not free money.";

export function WhyGap() {
  return (
    <>
      <div className="k">Why the gap exists</div>
      <ul className="mt-3 flex flex-col gap-3 text-[13.5px] opacity-95">
        <li>
          Across 40,767,585 LocalBitcoins trades in 81 currencies, the average premium was 11% for currencies
          with capital controls against 1% elsewhere.{' '}
          <a className="underline" href="https://arxiv.org/html/2410.22443v2">
            Niu
          </a>
        </li>
        <li>
          Gaps between countries lasted hours, sometimes weeks, across 34 exchanges in 19 countries, while
          gaps within a country stayed under 1%.{' '}
          <a
            className="underline"
            href="https://personal.lse.ac.uk/makarov1/index_files/CryptocurrencyMarkets.pdf"
          >
            Makarov and Schoar
          </a>
        </li>
      </ul>
    </>
  );
}
