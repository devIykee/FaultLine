# Long Tail hackathon: research-backed Analytics ideas

Dec 10, 2026, by Iyke

> Background research, exported from the Claude Doc. Where it differs from `faultline-build-prompt.md` (for example polling every 30 seconds, or the four-step flow), the build prompt wins.

## Bottom line

Build Faultline: two apps that share one flow. Seismograph spots attention turning into new tokens, and Street Rate spots the same coin priced differently by country. Both feed one pipeline that scores each signal, alerts you, acts on Solana and records the result on-chain.

- **Why it should win:** each app answers a question large studies take seriously. In a 15.2M-coin study, 23.5% of Pump.fun coins appeared shortly after a post on X or Truth Social. In trade data from 34 exchanges in 19 countries, bitcoin price gaps between countries lasted hours to weeks.
- **Why it fits:** Seismograph runs on CoinGecko's long-tail on-chain data, and Street Rate on its exchange prices in local currencies. Both act and keep records on Solana.
- **Why it's buildable:** one data store, one feed and one Solana layer, with a single core loop per app.
- **Main risk:** two apps in five days. If time runs short, ship Seismograph in full and Street Rate as a read-only map.
- **Deadline:** submissions close on Dec 15, 2026 at 23:59 UTC.

## How the studies were chosen

Every study kept here covers at least 1,000 tokens, pools or events, or 100,000+ wallets, users or transactions, so it describes typical traders rather than a few cases.

- **Sample floor:** 1,000+ tokens, pools or events, or 100,000+ wallets, users or transactions. Case studies and small surveys are left out.
- **Source quality:** peer-reviewed papers, or industry studies that state their dataset and method. Claims with no stated method are left out.
- **Relevance:** Solana and 2024–2026 data first. Older studies stay where the mechanism still holds, as with cross-country price gaps and attention dynamics.
- **Audience test:** a finding counts only if it changes a decision an ordinary holder makes: buy, sell, convert, or trust a number.

## What the large studies show

Attention turns into new tokens almost as soon as a post lands, and the same coin can cost far more in one country than in another. Both patterns hold in samples of tens of millions of tokens and trades.

### Attention bursts (Seismograph)

| Study | Sample | Key finding | What Seismograph uses |
| --- | --- | --- | --- |
| [Szwajcok et al.: Meme Coin Factories](https://www.emergentmind.com/papers/2609.10246) (arXiv 2026) | 15.2M Pump.fun coins, Jan 2024–Jan 2026; 1.45M social posts | 3.57M coins (23.5%) were created shortly after posts on X or Truth Social, and 31 posts carried 83.4% of the estimated value. Originals graduated at 9.20%, copycats at 0.86% | Bursts follow posts, a few matter most, and the original is the one to find |
| [Weng et al.: Competition among memes in a world with limited attention](https://www.nature.com/articles/srep00335) (Scientific Reports 2012) | 120M+ retweets, 12.5M users, 1.3M hashtags, Oct 2010–Jan 2011 | Popularity and lifetime are long-tailed: a few memes go viral and most die quickly, because attention is limited | Rank bursts by size, and expect most to fade |
| [CoinGecko: Pump.fun lifespan](https://cryptopotato.com/nearly-70-of-pump-fun-tokens-die-on-launch-day-coingecko/) (Jun 2026) | 18.67M Pump.fun tokens, Jan 2024–Jun 2026 | About 69% last traded on launch day; 4.55% traded past 90 days | Survival odds on every burst |
| [Mancino: The Memecoin Phenomenon](https://arxiv.org/abs/2512.11850v3) (IEEE ISCC 2025) | Solana on-chain data, Q4 2024 | Pump.fun made up to 71.1% of Solana token mints and 40–67.4% of DEX transactions | Solana launches are the densest attention stream to watch |

### Price gaps across countries (Street Rate)

| Study | Sample | Key finding | What Street Rate uses |
| --- | --- | --- | --- |
| [Makarov and Schoar: Trading and Arbitrage in Cryptocurrency Markets](https://personal.lse.ac.uk/makarov1/index_files/CryptocurrencyMarkets.pdf) (Journal of Financial Economics 2020) | Tick data from 34 exchanges in 19 countries, Jan 2017–Feb 2018 | Gaps lasted hours, sometimes weeks. US–Korea averaged over 15% from Dec 2017 to early Feb 2018, while gaps within a country stayed under 1%. Gaps widened in rallies | Expect country-level gaps, and watch them during rallies |
| [Graf von Luckner, Reinhart and Rogoff: Decrypting New Age International Capital Flows](https://www.hks.harvard.edu/publications/decrypting-new-age-international-capital-flows) (NBER 2021; [Journal of Monetary Economics 2023](https://www.hks.harvard.edu/publications/decrypting-new-age-international-capital-flows-0)) | 45M peer-to-peer bitcoin trades in the currencies of 135+ countries | At least 7% of trades used bitcoin to pay in fiat, and about 20% of those were capital flight, flows or remittances | Gaps reflect real cross-border demand, not just noise |
| [Niu: Bitcoin and Shadow Exchange Rates](https://arxiv.org/html/2410.22443v2) (arXiv 2025) | 40.8M peer-to-peer trades in 81 currencies, Jan 2017–Feb 2023 | The mean premium was 11% for currencies under strict controls and 1% for others. For currencies without strict controls, a higher premium came before more depreciation the next week | Premium as a currency-stress gauge |
| [Aldasoro, Beltrán and Grinberg: Stablecoin flows and spillovers to FX markets](https://www.bis.org/publications/working-paper-1340-stablecoin-flows-and-spillovers-fx-markets) (BIS Working Paper 1340, Mar 2026) | 4 USD stablecoins against 27 fiat currencies on 64 exchanges, 2021–2025 | Stablecoin dollar prices and spot exchange rates differ in large, persistent gaps. A 1% jump in net stablecoin inflows widens them by 40 basis points and weakens the local currency | Stablecoin street rates feed back into official rates |

Peer-reviewed: Weng et al., Mancino, Makarov and Schoar, Graf von Luckner et al. Szwajcok et al. and Niu are preprints, the BIS paper is a working paper, and the lifespan figures come from CoinGecko's own study.

## The product: Faultline

Faultline is two apps on one flow. Seismograph watches attention turn into tokens, and Street Rate watches prices split by country. Every signal from either app goes through the same four steps: score, alert, act on Solana, prove on Solana.

Each app keeps its own detector. Everything after detection is shared, so a token burst and a price gap are scored, sent, acted on and recorded the same way.

### Seismograph: catch a trend as it turns into tokens

- **Watches:** every new Solana pool in CoinGecko's on-chain feed, polled about every 30 seconds.
- **Detects:** a burst of launches sharing a name or theme, well above its normal rate, using [Kleinberg's burst-detection method](https://doi.org/10.1023/A:1024940629314).
- **Shows:** the burst's size, its first token, the copycat count, and the first token's liquidity and volume.
- **Finds the original:** in the 15.2M-coin study, originals graduated at 9.20% and copycats at 0.86%.
- **Times itself:** each burst is timed against CoinGecko's news feed and trending list, so the app shows how early it was.
- **Filters farms:** 1% of creator clusters made 58.57% of Pump.fun coins, so bursts count distinct creators, not launches.

### Street Rate: what crypto really costs, country by country

- **Watches:** USDT, USDC, BTC and SOL prices in local currencies across exchanges, every 5 minutes.
- **Measures:** each local price converted to US dollars and set against the global price, after the bid-ask spread and the cost of moving the price 2%.
- **Arbitrage view:** gaps that still beat fees, with Solana as the cheap rail for moving USDC or SOL between venues.
- **Stress view:** premiums tracked as a currency-stress gauge. In the 81-currency study, higher premiums came before more depreciation for currencies without strict controls.
- **Labels limits:** many gaps exist because of capital controls or withdrawal rules, so the app flags those instead of showing them as free money.

### Five-day plan

1. Day 1: shared event store; Seismograph polling and name grouping; Street Rate price pulls and premium math.
2. Day 2: burst detection and original-token logic; spread, fee and depth adjustments. Both apps start logging the test sample.
3. Day 3: one feed for both kinds of signal, alerts, and the "Data by CoinGecko API" credit.
4. Day 4: Solana actions (Jupiter swap, USDC or SOL transfer) and on-chain receipts.
5. Day 5: validation numbers, demo video, submission.

### Risks

- Two apps in five days is tight. Keep each to one core loop and share everything else.
- CoinGecko converts local prices to US dollars with its own exchange rate. Check which rate that is before calling a gap a premium over the official rate.
- Some gaps cannot be captured legally or in practice. Label them as signals, not trades.

## What the hackathon API key covers

The free Analyst key covers both apps. The one gap is webhooks, so alerts come from polling or WebSocket.

| Need | CoinGecko data | On the hackathon key | Notes |
| --- | --- | --- | --- |
| New Solana launches | New pools list | Yes | Analyst can page past 10 pages |
| Token names, creators, images | Token info | Yes | Includes `developer_address`, holder distribution, mint and freeze authority |
| First-token liquidity and volume | Pool data | Yes | Buyers, sellers and volume from 5m to 24h; `reserve_in_usd` |
| Lead-time benchmarks | Crypto News (`/news`) and Trending (`/search/trending`) | Yes (news needs Analyst or above) | News items carry a `posted_at` time and related coin IDs |
| Local-currency prices | Coin tickers (`/coins/{id}/tickers`), 100 per page | Yes | `converted_last.usd`, bid-ask spread, `is_stale`, `is_anomaly` |
| Order-book depth | Coin tickers with `depth=true` | Yes | Cost in USD to move the price 2% up or down |
| Push alerts | Webhooks | No | Poll, or use WebSocket |

The key allows 500,000 calls a month at 500 a minute and lasts until Dec 31, 2026. Both apps together need roughly 70,000 calls over four days: Seismograph polls three pages of new pools every 30 seconds, and Street Rate pulls about 20 ticker pages every 5 minutes. Keep the key on your server: an entry with a leaked key is disqualified.

## Proving it works: a large live sample for each app

Your strongest pitch evidence will be four days of live signals checked against what happened next. Both apps start logging on day 2.

### Seismograph

1. Log every new Solana pool and every burst from day 2.
2. For each burst, record how far ahead it came of the first related CoinGecko news item or trending listing.
3. Check each burst's first token 24 hours later, and compare its survival with the base rate: about 69% of Pump.fun tokens stop trading on launch day.

### Street Rate

1. Snapshot every local-currency price every 5 minutes from day 2, about 1,150 snapshots over four days.
2. For each currency and coin, measure how long gaps above fees stay open, and whether they widen when bitcoin rallies, as Makarov and Schoar found.
3. Report the share of gaps still open after 1, 6 and 24 hours.

### How big a sample is enough

The 95% margin of error on a rate near 50% shrinks as the number of observations, n, grows:

```latex
\text{margin} = 1.96\sqrt{\frac{p(1-p)}{n}}
```

That is about ±1 point at 10,000 observations, ±3 points at 1,000 and ±10 points at 100. Street Rate's snapshots will clear 10,000 easily. Seismograph will log far fewer bursts, so show its rates with their margins.

## Sources

- [Superteam Earn: Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail/)
- [CoinGecko API access form for the hackathon](https://tally.so/r/4arjxO)
- [Solana Compass: Long Tail rules and tracks](https://solanacompass.com/news/solana-perps-and-prediction-markets-hackathon-offers-51k-as-superteam-and-coingecko-open-the-long-tail-hackathon)
- [Szwajcok et al.: Meme Coin Factories](https://www.emergentmind.com/papers/2609.10246)
- [Weng et al.: Competition among memes in a world with limited attention](https://www.nature.com/articles/srep00335)
- [CryptoPotato: CoinGecko Pump.fun lifespan study](https://cryptopotato.com/nearly-70-of-pump-fun-tokens-die-on-launch-day-coingecko/) and [crypto.news on its scope](https://crypto.news/pump-funs-token-factory-has-a-69-launch-day-death-rate-coingecko/)
- [Mancino: The Memecoin Phenomenon](https://arxiv.org/abs/2512.11850v3)
- [Makarov and Schoar: Trading and Arbitrage in Cryptocurrency Markets](https://personal.lse.ac.uk/makarov1/index_files/CryptocurrencyMarkets.pdf)
- [Graf von Luckner, Reinhart and Rogoff: working paper](https://www.hks.harvard.edu/publications/decrypting-new-age-international-capital-flows) and [journal version](https://www.hks.harvard.edu/publications/decrypting-new-age-international-capital-flows-0)
- [Niu: Bitcoin and Shadow Exchange Rates](https://arxiv.org/html/2410.22443v2)
- [Aldasoro, Beltrán and Grinberg: BIS Working Paper 1340](https://www.bis.org/publications/working-paper-1340-stablecoin-flows-and-spillovers-fx-markets)
- [CoinGecko API: Coin Tickers by ID](https://docs.coingecko.com/reference/coins-id-tickers)
- [CoinGecko API: Crypto News](https://www.coingecko.com/en/api/news)
- [CoinGecko API docs (full text)](https://docs.coingecko.com/llms-full.txt)
- [CoinGecko API pricing](https://www.coingecko.com/en/api/pricing)
