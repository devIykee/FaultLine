/** B3 research basis: the only research numbers the UI may show, copied exactly. */
export interface Study {
  source: string;
  href: string;
  sample: string;
  finding: string;
}

export const ATTENTION: Study[] = [
  {
    source: 'Szwajcok et al., "Meme Coin Factories" (arXiv, 2026)',
    href: 'https://www.emergentmind.com/papers/2609.10246',
    sample:
      '15,245,966 Pump.fun coins, Jan 2024–Jan 2026. Transaction analysis on a random 152,171 coins with 49.97M transactions.',
    finding:
      '3.57M coins (23.5%) were created shortly after posts on X or Truth Social. Originals graduated 9.20% of the time against 0.86% for copycats. The top 1% of creator clusters made 58.57% of coins. 17–18% of trading transactions were manipulative. Strict wash trading hit 8.26% of sampled coins. Overall graduation was 1.02%.',
  },
  {
    source: 'CoinGecko research on Pump.fun token lifespans (June 2026)',
    href: 'https://cryptopotato.com/nearly-70-of-pump-fun-tokens-die-on-launch-day-coingecko/',
    sample: '18.67M tokens, 14 Jan 2024–18 Jun 2026, bonding-curve trades only',
    finding:
      'About 69% (68.67%) last traded on launch day. Over 80% within two days. 4.55% traded past 90 days.',
  },
  {
    source: 'Weng et al., Scientific Reports 2:335 (2012)',
    href: 'https://www.nature.com/articles/srep00335',
    sample: '120M+ retweets, 12.5M users, 1.3M hashtags',
    finding: 'Because attention is limited, a few memes go viral and most die quickly.',
  },
  {
    source: 'Mancino, IEEE ISCC 2025',
    href: 'https://arxiv.org/abs/2512.11850v3',
    sample: 'Q4 2024',
    finding: 'Pump.fun made up to 71.1% of Solana token mints. Under 2% graduated.',
  },
  {
    source:
      'Kleinberg, "Bursty and Hierarchical Structure in Streams", Data Mining and Knowledge Discovery 7:373–397 (2003)',
    href: 'https://doi.org/10.1023/A:1024940629314',
    sample: 'Method',
    finding: 'The burst detection model the Seismograph uses.',
  },
];

export const GAPS: Study[] = [
  {
    source: 'Makarov & Schoar, Journal of Financial Economics (2020)',
    href: 'https://personal.lse.ac.uk/makarov1/index_files/CryptocurrencyMarkets.pdf',
    sample: '34 exchanges in 19 countries, Jan 2017–Feb 2018',
    finding:
      'Gaps between countries lasted hours, sometimes weeks. US–Korea averaged over 15% from Dec 2017 to early Feb 2018, while gaps within a country stayed under 1%. At least $2B of potential arbitrage profit. Gaps widened in rallies.',
  },
  {
    source:
      'Graf von Luckner, Reinhart & Rogoff, NBER WP 29337 (2021); Journal of Monetary Economics 138:104–122 (2023)',
    href: 'https://www.hks.harvard.edu/publications/decrypting-new-age-international-capital-flows',
    sample: '45M peer-to-peer trades in the currencies of 135+ countries',
    finding:
      'At least 7% of trades moved money across borders through crypto. About 20% of those were capital flight, flows or remittances.',
  },
  {
    source: 'Niu, "Bitcoin and Shadow Exchange Rates", arXiv 2410.22443',
    href: 'https://arxiv.org/html/2410.22443v2',
    sample: '40,767,585 LocalBitcoins trades, 81 currencies, Jan 2017–Feb 2023',
    finding:
      'The average premium was 11% for currencies with capital controls against 1% elsewhere. For currencies without controls, a higher premium predicted next-week depreciation.',
  },
  {
    source: 'Aldasoro, Beltrán & Grinberg, BIS Working Paper 1340 (27 Mar 2026)',
    href: 'https://www.bis.org/publications/working-paper-1340-stablecoin-flows-and-spillovers-fx-markets',
    sample: '4 USD stablecoins × 27 fiat currencies, 64 exchanges, 2021–2025',
    finding:
      'Stablecoin prices in local currencies deviate from parity in large, persistent ways. A 1% rise in net inflows widens the deviation by 40 bps and goes with local currency depreciation.',
  },
];
