# Faultline: build prompt for Claude Code

This file has two parts.

- **Part A** is for Iyke. It covers the keys, guardrails and commands to set up before Claude Code starts, and the to-dos that only a person can do while it builds.
- **Part B** is the build brief for Claude Code. It is the full spec, the build order and the definition of done.

Written 10 December 2026. Every API, SDK and tool named here was checked against its own documentation on that date. Part B, section B0, lists the decisions that changed because of that check.

---

# Part A. Before you start (Iyke)

## A1. Accounts and keys

| What | Where | Goes in |
|---|---|---|
| CoinGecko Analyst key (free for the hackathon, through 31 Dec 2026) | Tally form https://tally.so/r/4arjxO. It asks for your Superteam Earn profile link. | `COINGECKO_API_KEY` |
| Jupiter API key | https://developers.jup.ag/portal | `JUPITER_API_KEY` |
| Solana mainnet RPC (a free tier is enough, for example Helius or QuickNode) | Your RPC provider's dashboard | `SOLANA_RPC_URL` (server) |
| A second RPC URL restricted to your site's domain | Same dashboard | `NEXT_PUBLIC_SOLANA_RPC_URL` (browser) |
| Railway account | https://railway.com | Hosting for the web app, the worker and Postgres |
| GitHub account | https://github.com | The public repo you submit |

Make two Postgres databases on Railway from the start: `faultline-dev` for building and `faultline-prod` for the live site. Tests don't need either one.

## A2. Get the repo

You need Node 24 LTS (22 also works), git and the latest Claude Code. Then:

```bash
corepack enable                      # gives you pnpm (or: npm install -g pnpm)
git clone https://github.com/devIykee/FaultLine.git faultline && cd faultline
```

The repo already holds this file, `design/` (mockups, screenshots, map generator), `docs/research.md` (background research) and a `.gitignore` that keeps `.env` files out of git. If you don't see them on `main`, merge the docs pull request on GitHub first.

## A3. Create `.env.local` in the folder root

Claude Code is blocked from reading this file (A4), so fill it in yourself:

```bash
# Server-only secrets. Never prefix these with NEXT_PUBLIC_.
COINGECKO_API_KEY=
JUPITER_API_KEY=
SOLANA_RPC_URL=
DATABASE_URL=                 # faultline-dev: use the public connection URL Railway shows
RECEIPTS_CLUSTER=devnet       # devnet while building; mainnet-beta on the live site
DEVNET_RPC_URL=https://api.devnet.solana.com
ATTESTOR_SECRET_KEY=          # leave empty; `pnpm attestor:new` fills it later

# Public: shipped to every browser. Use the domain-restricted URL.
NEXT_PUBLIC_SOLANA_RPC_URL=
```

## A4. Add the guardrails

Create `.claude/settings.json` with this content:

```json
{
  "permissions": {
    "deny": [
      "Read(.env*)",
      "Read(!.env.example)",
      "Bash(git push *)"
    ]
  },
  "hooks": {
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": "test -f package.json || exit 0; pnpm -s check:fast 1>&2 || exit 2" }
        ]
      }
    ]
  }
}
```

- The deny rules keep Claude Code's file tools away from your keys (`.env.example` stays readable) and stop it from pushing to GitHub. You push yourself after checking for secrets.
- The Stop hook runs the fast checks (typecheck and unit tests) every time Claude Code tries to stop. If they fail, it sends Claude Code back to fix them.
- When Claude Code asks whether you trust the folder, say yes. The hook only runs in a trusted folder.

## A5. Install the skills and MCP servers

```bash
npx skills add coingecko/skills -g -y
npx skills add https://github.com/solana-foundation/solana-dev-skill -g
npx skills add jup-ag/agent-skills --skill "integrating-jupiter" -g

claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
claude mcp add --transport http solana-mcp-server https://mcp.solana.com/mcp
```

The CoinGecko server that uses your key needs you to sign in once: start `claude`, run `/mcp` and pick `coingecko`. A browser tab opens where you enter the key.

## A6. Start the build

In the `faultline` folder, run `claude`, then send this one line. Setting a goal starts the work right away, and Claude Code keeps going until a separate check confirms the goal is met:

```text
/goal Faultline is built as specified in docs/faultline-build-prompt.md (read all of Part B first). Done when every item in section B19 "Definition of done" is ticked in docs/STATUS.md with the command and its output shown in this conversation: pnpm check and pnpm e2e exit 0, pnpm worker:smoke ran for 10 minutes against the live APIs and wrote data, and pnpm scan:secrets finds nothing. Items that need Iyke (deploying, funding, pushing) are listed in docs/STATUS.md instead of blocking. Stop after 300 turns if not met.
```

If you hit a usage limit, the goal pauses and picks up again after the reset. Watch the first few minutes. If it heads the wrong way, press Esc and correct it.

## A7. While it builds: your to-dos

Claude Code writes these into `docs/STATUS.md` when they come up. Times are Lagos time.

1. **As soon as the worker is ready (Phase 1 checkpoint, aim for Friday 11 Dec):** run `pnpm scan:secrets --history`, push the repo to a private GitHub repo (make it public just before you submit), create the Railway services (B17) and deploy the worker against `faultline-prod`. The track record only counts data from when the worker starts. Every hour it runs before the deadline makes the results stronger.
2. **Before switching receipts to mainnet:** Claude Code creates the receipt signer during Phase 2 with `pnpm attestor:new`, which writes the secret straight into `.env.local` and prints only the public address. The same key works on devnet and mainnet. Send that address about 0.05 SOL. Then copy `ATTESTOR_SECRET_KEY` from `.env.local` into the worker's variables on Railway and set `RECEIPTS_CLUSTER=mainnet-beta` there.
3. **Tuesday 15 Dec:** Next.js has a security release scheduled that day (eight high-severity fixes). If it's out in time, ask Claude Code to upgrade, run the checks and redeploy.
4. **Record the demo** with `docs/DEMO.md` as the script.
5. **Submit on Superteam Earn before 23:59 UTC on 15 Dec**, which is 00:59 on Wednesday 16 Dec in Lagos. Use `docs/SUBMISSION.md` as the checklist. Results come out on 22 Dec, so keep the site and worker running until then.

Reference only (private to you, Claude Code can't open them): the research doc https://claude.ai/artifact/5WNKnB5c2m46iFd1LhNaGm and the design canvas https://claude.ai/artifact/7WVF7d5Mdj98WPp1qK8Bex. Everything Claude Code needs from them is in this file, `design/` and `docs/research.md`.

---

# Part B. Build brief for Claude Code

## B0. How to work on this build

**Read first.** Read all of Part B, then `design/README.md` and `design/direction-b/DIRECTION.md`. The look comes from direction B (`design/direction-b/home.html` and `home-1440.png`): soft sage canvas, frosted cards, light oversized numerals, pill buttons, Satoshi. The older mockups in `design/mockups/` and `design/screens/` still define layout, content, copy and the journey, but not the look. Before writing any code, look at the five desktop screenshots in `design/screens/`, in journey order: `home-1440.png`, `burst-1440.png`, `market-1440.png`, `rift-1440.png`, `venue-1440.png`. Then look at their `-390.png` phone versions.

**Verify before you code.** For each external API, confirm its paths, parameters and response fields with the CoinGecko docs MCP, the installed skills (`coingecko`, `solana-dev`, `integrating-jupiter`) or one live call, before writing code against it. Record what you confirmed, and anything that differs from this brief, in `docs/API-NOTES.md`. Where this brief and the live API disagree, the live API wins. Note the difference.

**Build in the order of B16.** At each checkpoint:
- Run `pnpm check`.
- Update `docs/STATUS.md` with the commands you ran and their output.
- Use a subagent to review that phase's diff against this file. Have it report gaps that affect correctness and skip style.
- Commit locally with a clear message. Never push.

**Keep going on your own.** Stop to ask only when an action can't be undone or needs Iyke (keys, funding, a login, deploying). Write those items in the "Iyke's to-dos" section of `docs/STATUS.md` and carry on with other work.

**Secrets.**
- Never read, print or commit secrets.
- Scripts that need keys load `.env.local` themselves and print only variable names or masked values.
- Never put a secret in a `NEXT_PUBLIC_` variable or in code that reaches the browser.

**Numbers.**
- Research figures in the UI come only from B3, with the numbers exactly as written there.
- Every live number is computed from data.
- Sample data exists only in fixture mode (B15), and it is always labeled.

**Scope.** Be ambitious with the P0 and P1 scope: build empty, loading and error states, keyboard use and phone layouts, not just the happy path.

### What changed after checking the docs (10 Dec 2026)

These decisions replace assumptions in earlier planning. Keep them unless a live check proves them wrong.

1. **New tokens arrive over CoinGecko's WebSocket, not by polling.**
   - The `OnchainNewToken` channel (code G4, Analyst plan and up) pushes every new Solana token: launchpad launch, plain DEX launch and launchpad graduation.
   - This replaces polling the new-pools list every 30 seconds. The REST list is now only for backfill after a disconnect.
2. **Jupiter Swap API V2.**
   - In-app swaps use `GET /order` then `POST /execute` at `https://api.jup.ag/swap/v2`.
   - Blinks use `GET /build`, because `/execute` does not accept `/build` transactions.
   - The older Ultra API is superseded.
3. **Wallet stack.** Use `@solana/kit` with the Kit plugins and `@solana/react`, not the old wallet-adapter or `@solana/web3.js` 1.x.
4. **Transaction format.**
   - Send version-0 transactions (Jupiter's default). Wallets and Blink clients have supported version 0 for years.
   - Version-1 transactions need `@solana/kit` 8 or later and wallets that accept them. Faultline doesn't need their larger size.
5. **Receipts.** On-chain receipts use the SPL Memo program through `@solana-program/memo`. The program address is `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`.
6. **Font.** Satoshi from Fontshare, self-hosted. Its ITF Free Font License allows self-hosting on our own site but forbids redistributing the files through a repository, so `pnpm fonts:fetch` downloads them into a gitignored folder before every build and the files are never committed. Fallback is system-ui.
7. **Next.js.**
   - Use Next.js 16 (16.5 shipped 2 Dec 2026).
   - A security release is scheduled for 15 Dec. See A7.
   - `next lint` no longer exists, so lint with Biome.
8. **Credits.**
   - CoinGecko's `/key` endpoint reports credits used and remaining.
   - The worker reads it and slows itself down before the hackathon key runs out (B6).
9. **New CoinGecko fields.**
   - Token info now gives `developer_address` (for distinct creators) and `launchpad_details` (for graduation outcomes).
   - Token data by addresses takes up to 50 addresses per call on Analyst.
   - The G4 stream's graduation events give Faultline its own base rate for graduation.
10. **The interface is one journey: discover, investigate, connect, evaluate, act.**
    - The home page is for discovering. Its cards open the signal; they never trade.
    - Each signal page covers investigating and connecting: what happened, then "Where it trades".
    - Each market page covers evaluating and acting: the market's numbers, safety, costs, how the call will be scored, then trade, watch or alert.
    - So the journey is three screens deep, not five. The pool data behind "Where it trades" comes from CoinGecko's multiple-pools endpoint (50 pools per call on Analyst) and pool OHLCV, which goes down to one-second candles.

### Open questions to settle in Phase 0 (record answers in `docs/API-NOTES.md`)

1. Does `exchange_ids` on `/coins/{id}/tickers` accept several comma-separated IDs? If not, which per-exchange endpoint and parameters give the same tickers?
2. Does `/coins/{id}/tickers` include pairs where the coin is the target as well as the base?
3. What reference exchange rate does CoinGecko use for `converted_last.usd` on fiat pairs? If the docs don't say, compare it with `/exchange_rates` and record the difference.
4. What does a G4 WebSocket message actually cost? Read `/key` before and after a 10-minute run.
5. What are the `/order` response field names for price impact and route? What does `/execute` return? Is re-sending the same `signedTransaction` and `requestId` safe on V2, as it is documented to be for Ultra and JupiterZ?
6. What is the exact API in the installed `@solana/kit-plugin-wallet` and `@solana/react` for signing a pre-built base64 transaction with the connected wallet?
7. Does `@solana/actions` pull in `@solana/web3.js` 1.x (`pnpm why @solana/web3.js`)? If it does, use only the `@solana/actions-spec` types and write the headers yourself.
8. Can Jupiter route a token that is still on a Pump.fun bonding curve? If not, what does `/order` return?
9. Is the G4 message's `pa` the pool that the token trades in? Do `pools/multi` and pool OHLCV return data for Pump.fun bonding-curve pools, and how soon after launch?

---

## B1. Mission, judges and rules

Faultline is an entry in **"Long Tail: A CoinGecko API Hackathon on Solana"** on Superteam Earn, in the **Analytics, data and media** track.

| Item | Detail |
|---|---|
| Build window | 1–15 Dec 2026 |
| Deadline | 15 Dec 2026, 23:59 UTC |
| Results | 22 Dec |
| Prize per track | $6,250 USDC across five winners, plus CoinGecko API plans |

Rules that shape the build:

- It must be a working product that uses Solana.
- A CoinGecko starter recipe that is only reskinned isn't eligible. Build everything here from scratch.
- **Entries with leaked API keys are disqualified.** Keys stay server-side. Two scripts check the repo and the built client bundle (B14).
- **Every screen that shows CoinGecko data includes "Data by CoinGecko API"**, linked to https://www.coingecko.com/en/api.
- The free Analyst key covers REST and WebSocket, but not webhooks. It runs through 31 Dec, so the site must keep running through judging on 22 Dec.

What should win the judges:

1. Findings from large-sample research turned into live, checkable signals.
2. Every signal is timestamped on Solana before anyone can know how it turns out.
3. A public track record with sample sizes and margins of error.
4. A design that looks like nothing else in the hackathon.

## B2. The product

Faultline is two analytics apps that share one journey. Every signal from either app takes the user through the same five steps, and every signal is proved on Solana underneath:

| Step | Question it answers | Where |
|---|---|---|
| 1. Discover | What's unusual right now? | Home |
| 2. Investigate | What happened: how big, where it started, when? | Signal page, top |
| 3. Connect | Where does it trade, and how has the price reacted? | Signal page, "Where it trades" |
| 4. Evaluate | Is this market worth acting on: price, liquidity, safety, costs, and how the call will be scored? | Market page |
| 5. Act | Trade, watch or set an alert | Market page, "What you can do" |

The interface exposes the journey instead of a set of separate dashboards. Each screen says what it found, why it matters and where to go next.

- **Seismograph** catches attention bursts as they turn into tokens. When dozens of Solana tokens with the same name or joke launch within minutes from many different creators, Faultline measures it:
  - the magnitude of the burst
  - the original token
  - how many distinct creators took part
  - how far ahead of CoinGecko's and GeckoTerminal's trending lists it was spotted
  - how each token's price has reacted since the burst was spotted

  You can buy the original through Jupiter, behind safety checks, from its market page.
- **Street Rate** maps what a dollar of USDT, USDC, BTC or SOL costs in local currencies against the global price, after fees and order-book depth. When a gap stays open after costs, it becomes a "rift". Faultline shows a route that uses Solana as the cheap rail between venues. Gaps that come from capital controls are labeled as currency-stress signals, not free money.
- **Prove.**
  - Every burst and rift is hashed when it is detected and written to Solana as a memo.
  - The hash covers the rules the call will be scored by, so they can't change after the fact.
  - Anyone can check that Faultline didn't backdate a call.
  - The track record page scores every call, with sample sizes and margins of error.

User stories, in priority order:

1. **Discover.** On the home page, one sentence tells me what's happening. Then I see a ranked list of signals worth a look, each saying in one line why. The launch seismograph and the price-gap map sit beside it. Selecting a flag or a country opens that signal.
2. **Investigate.** I open a burst and see its magnitude, where it started, the distinct creators, the time to detect and whether it has trended yet. I open a rift and see the gap, when it opened, how many exchanges quote it and its 24-hour chart.
3. **Connect.** On the same page, "Where it trades" lists the markets tied to the signal and how each has reacted since the signal. For a burst, those are the original's and the copycats' pools. For a rift, they are the exchanges quoting that currency, with net after costs.
4. **Evaluate.** I open one market and see its price since the signal, liquidity, buyers against sellers, safety checks or costs, and how the call will be scored.
5. **Act.** On that market page I can trade (the swap through Jupiter, or step 1 of a route), add it to my watchlist, or set an alert.
6. I can check any signal's receipt on Solana myself, and see how past signals turned out.

## B3. Research basis (the only research numbers allowed in the UI)

Use these numbers and attributions exactly. The About page links each one.

**Attention and launches (Seismograph)**

| Source | Sample | Finding to use |
|---|---|---|
| Szwajcok et al., "Meme Coin Factories" (arXiv, 2026) | 15,245,966 Pump.fun coins, Jan 2024–Jan 2026. Transaction analysis on a random 152,171 coins with 49.97M transactions. | 3.57M coins (23.5%) were created shortly after posts on X or Truth Social. Originals graduated 9.20% of the time against 0.86% for copycats. The top 1% of creator clusters made 58.57% of coins. 17–18% of trading transactions were manipulative. Strict wash trading hit 8.26% of sampled coins. Overall graduation was 1.02%. |
| CoinGecko research on Pump.fun token lifespans (June 2026) | 18.67M tokens, 14 Jan 2024–18 Jun 2026, bonding-curve trades only | About 69% (68.67%) last traded on launch day. Over 80% within two days. 4.55% traded past 90 days. |
| Weng et al., Scientific Reports 2:335 (2012) | 120M+ retweets, 12.5M users, 1.3M hashtags | Because attention is limited, a few memes go viral and most die quickly. |
| Mancino, IEEE ISCC 2025 | Q4 2024 | Pump.fun made up to 71.1% of Solana token mints. Under 2% graduated. |
| Kleinberg, "Bursty and Hierarchical Structure in Streams", Data Mining and Knowledge Discovery 7:373–397 (2003), doi 10.1023/A:1024940629314 | Method | Burst detection model used in B8 |

**Price gaps (Street Rate)**

| Source | Sample | Finding to use |
|---|---|---|
| Makarov & Schoar, Journal of Financial Economics (2020) | 34 exchanges in 19 countries, Jan 2017–Feb 2018 | Gaps between countries lasted hours, sometimes weeks. US–Korea averaged over 15% from Dec 2017 to early Feb 2018, while gaps within a country stayed under 1%. At least $2B of potential arbitrage profit. Gaps widened in rallies. |
| Graf von Luckner, Reinhart & Rogoff, NBER WP 29337 (2021); Journal of Monetary Economics 138:104–122 (2023) | 45M peer-to-peer trades in the currencies of 135+ countries | At least 7% of trades moved money across borders through crypto. About 20% of those were capital flight, flows or remittances. |
| Niu, "Bitcoin and Shadow Exchange Rates", arXiv 2410.22443 | 40,767,585 LocalBitcoins trades, 81 currencies, Jan 2017–Feb 2023 | The average premium was 11% for currencies with capital controls against 1% elsewhere. For currencies without controls, a higher premium predicted next-week depreciation. |
| Aldasoro, Beltrán & Grinberg, BIS Working Paper 1340 (27 Mar 2026) | 4 USD stablecoins × 27 fiat currencies, 64 exchanges, 2021–2025 | Stablecoin prices in local currencies deviate from parity in large, persistent ways. A 1% rise in net inflows widens the deviation by 40 bps and goes with local currency depreciation. |

The track record's margin of error at 95% is ±1.96·√(p(1−p)/n). That is about ±1 point at n = 10,000, ±3 at n = 1,000 and ±10 at n = 100. Use the Wilson interval when n < 100 or p is near 0 or 1, and say so in a footnote.

## B4. Architecture and stack

```
faultline/
  apps/
    web/          Next.js 16, App Router, TypeScript, Tailwind CSS v4
    worker/       Always-on Node process: WebSocket ingest, schedulers, engines, receipts
  packages/
    core/         Pure TypeScript with no I/O: normalize, cluster, Kleinberg, magnitude,
                  premium math, rift state machine, stats, receipt payloads and hashes
    db/           Drizzle schema, migrations, queries, PGlite helper for tests and fixture mode
    coingecko/    Typed REST and WebSocket client, rate limiter, credit meter, fixture recorder
    solana/       Server-side Jupiter client, memo receipt writer, receipt verifier, shared mints
  design/         From the zip: mockups, screenshots, map generator (read-only reference)
  fixtures/       Recorded API responses and synthetic streams for tests and fixture mode
  docs/           STATUS.md, API-NOTES.md, DEMO.md, SUBMISSION.md, screens/
  scripts/        scan-secrets, scan-bundle, env-check, attestor-new
  CLAUDE.md
```

| Concern | Choice |
|---|---|
| Runtime and packages | Node 24 LTS (22+ works). pnpm workspaces. TypeScript strict. |
| Database | Postgres on Railway with Drizzle ORM and drizzle-kit migrations. `@electric-sql/pglite` with `drizzle-orm/pglite` for tests and fixture mode, so they need no database server. |
| Worker | `ws` for the WebSocket. A small queue that limits REST calls to 400 per minute (the plan allows 500). `pino` logs. Bundled with `tsup` for production. |
| Validation | `zod` on every API input and every external response the code depends on. |
| Web | Server Components read the database through `packages/db`. Client components handle live updates, the wallet and interactions. No UI kit: build the handful of components by hand to match the mockups. Charts are hand-drawn SVG. |
| Solana | `@solana/kit` (latest, 8.x), `@solana/kit-plugin-rpc`, `@solana/kit-plugin-wallet`, `@solana/react`, `@solana-program/memo`, `@solana-program/token`, `@solana-program/system`. Install `react@latest` and `react-dom@latest`, because the wallet plugin needs a newer React than create-next-app may pin. |
| Map, build time only | `d3-geo`, `topojson-client`, `world-atlas` |
| Fonts | Satoshi (Fontshare), fetched by `pnpm fonts:fetch` into `apps/web/public/fonts/` (gitignored), loaded with `@font-face` |
| Quality | Vitest, Playwright, Biome (lint and format) |

Set up the Solana client and wallet hooks the way https://solana.com/docs/frontend/nextjs-solana shows:

- `createClient().use(walletSigner({ chain })).use(solanaRpc({ rpcUrl }))` inside `ClientProvider`.
- The hooks `useWallets`, `useConnect`, `useDisconnect`, `useConnectedWallet` and `useWalletStatus` come from `@solana/kit-plugin-wallet/react`, and each takes the client as its first argument.

Use the `solana-dev` skill for the details.

## B5. Environment variables

| Name | Where | Notes |
|---|---|---|
| `COINGECKO_API_KEY` | web, worker | Header `x-cg-pro-api-key`. Base URL `https://pro-api.coingecko.com/api/v3`. |
| `JUPITER_API_KEY` | web, worker | Header `x-api-key`. Keyless requests are limited to 0.5 per second, so always send the key. |
| `SOLANA_RPC_URL` | web, worker | Mainnet. Server only. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | browser | Domain-restricted. The only public variable. |
| `DATABASE_URL` | web, worker | Required to run the app. Not used by tests or fixture mode. |
| `RECEIPTS_CLUSTER` | worker, web | `devnet` or `mainnet-beta` |
| `DEVNET_RPC_URL` | worker, web | For devnet receipts |
| `ATTESTOR_SECRET_KEY` | worker only | Base58 secret key of the receipt signer. Never in the web app. |
| `FIXTURE_MODE` | web | `1` serves seeded sample data with a "Sample data" badge |
| `CG_DAILY_CREDIT_CAP` | worker | Default 22000 (see B6) |

- Load the root `.env.local` in both apps. For Next.js, use `@next/env`'s `loadEnvConfig` pointed at the repo root. For the worker, use `node --env-file-if-exists`.
- Write `.env.example` with every name and no values.
- Write `scripts/env-check.mjs` (`pnpm env:check`). It prints each required name as set or missing, never the values.

## B6. Data sources

### CoinGecko REST (Analyst plan: 500,000 credits a month, 500 calls a minute)

| Use | Endpoint | Notes |
|---|---|---|
| Backfill new Solana pools | `GET /onchain/networks/solana/new_pools?include=base_token&page=N` | 20 per page. Analyst can page past 10. Only after a WebSocket gap. |
| Names for brand-new tokens | `GET /onchain/networks/solana/tokens/multi/{addresses}` | Up to 50 comma-separated addresses per call on Analyst. Gives `name`, `symbol`, `price_usd`, `fdv_usd`, `total_reserve_in_usd`, `volume_usd.h24`, `launchpad_details`, `last_trade_timestamp`. Add `include=top_pools` when liquidity is needed. |
| Creator and safety for burst members | `GET /onchain/networks/solana/tokens/{address}/info` | Fields used: `developer_address`, `developer_holding_percentage`, `mint_authority`, `freeze_authority`, `is_honeypot` (true, false or "unknown"), `is_nsfw`, `gt_score`, `gt_score_details`, `holders.count`, `holders.distribution_percentage` (Solana keys: `top_10`, `11_20`, `21_40`, `rest`), `launchpad_details`. Holder data is in beta. Social metadata is unvetted unless `gt_verified`. |
| GeckoTerminal trending | `GET /onchain/networks/solana/trending_pools?duration=5m&include=base_token&page=1..2` | `duration` is one of 5m, 1h, 6h, 24h. 20 pools per page. |
| CoinGecko trending | `GET /search/trending` | Match by name, symbol and, where present, contract address |
| News | `GET /news?per_page=20&page=1` | Analyst and up. Fields: `title`, `url`, `image`, `author`, `posted_at`, `type`, `source_name`, `related_coin_ids`. At most 20 pages of 20. |
| Fiat tickers | `GET /coins/{id}/tickers?order=volume_desc&depth=true&page=N` for `tether`, `usd-coin`, `bitcoin`, `solana` | 100 per page. Pass `order=volume_desc` explicitly. `depth=true` adds `cost_to_move_up_usd` and `cost_to_move_down_usd` (2% depth). Fields used: `base`, `target`, `market.identifier`, `market.name`, `last`, `converted_last.usd`, `converted_volume.usd`, `bid_ask_spread_percentage`, `is_stale`, `is_anomaly`, `last_traded_at`, `trade_url`. |
| Global prices | `GET /simple/price?ids=tether,usd-coin,bitcoin,solana&vs_currencies=usd&include_last_updated_at=true` | Every minute |
| Reference exchange rates | `GET /exchange_rates` | Every 5 minutes. Gives fiat codes and their rates. |
| Credits | `GET /key` | `plan`, `rate_limit_request_per_minute`, `monthly_call_credit`, `current_total_monthly_calls`, `current_remaining_monthly_calls` |
| Connect: burst markets | `GET /onchain/networks/solana/pools/multi/{addresses}?include=base_token,dex` | Up to 50 pool addresses per call on Analyst. Fields used: `base_token_price_usd`, `price_change_percentage` (m5, m15, m30, h1, h6, h24), `transactions` (each window has `buys`, `sells`, `buyers`, `sellers`), `volume_usd` (same windows), `reserve_in_usd`, `locked_liquidity_percentage`, `fdv_usd`. Pool addresses come from the G4 `pa` field, so no lookup is needed. |
| A token's other pools | `GET /onchain/networks/solana/tokens/{address}/pools?include=dex` | 20 per page. Only when a token graduates (its new pool arrives as `pa` on the `launchpad_graduated` event) or `pa` was missing. |
| Evaluate: price chart | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | `timeframe` is `day`, `hour`, `minute` or `second`. `aggregate`: minute 1, 5 or 15; second 1, 15 or 30. `limit` up to 1000 (default 100), `before_timestamp` to page back, `currency=usd`, `include_empty_intervals=true`. `ohlcv_list` rows are `[timestamp, open, high, low, close, volume]`, newest first. Use `second` with `aggregate=15` for tokens under an hour old, else `minute`. Cache 30 seconds per pool. | (Analyst: 10 connections, 100 subscriptions per channel per socket, 0.1 credit per message)

- **Connect:** `wss://stream.coingecko.com/v1?x_cg_pro_api_key=KEY`. The header `x-cg-pro-api-key` also works. Prefer the header if `ws` allows it, so the key never shows up in URL logs.
- **Subscribe:** `{"command":"subscribe","identifier":"{\"channel\":\"OnchainNewToken\"}"}`. Expect `confirm_subscription`.
- **Filter:** `{"command":"message","identifier":"{\"channel\":\"OnchainNewToken\"}","data":"{\"network_ids\":[\"solana\"],\"event_types\":[\"launchpad_new\",\"launchpad_graduated\",\"dex_new\"],\"action\":\"set_filter\"}"}`. Each `set_filter` replaces the whole filter.
- **Message fields:**

  | Key | Meaning |
  |---|---|
  | `c` | channel (`G4`) |
  | `ty` | event type |
  | `n` | network |
  | `ta` | token address |
  | `tn` | name (may be null) |
  | `tsy` | symbol (may be null) |
  | `pa` | pool address |
  | `fpa` | launchpad pool, on graduation only |
  | `t` | unix seconds: pool creation, or graduation time |

  Spam and NSFW tokens are not filtered.
- **Keep-alive:** the server pings every 10 seconds and closes the socket after 20 seconds without a pong. Answer pings, and reconnect with exponential backoff and jitter (1 second rising to 60 seconds).
- **After every reconnect,** backfill from the REST new-pools list until it overlaps the last token seen.

### Credit budget per day (steady state)

| Job | Credits/day |
|---|---|
| G4 stream, about 40,000 messages at 0.1 credit | ~4,000 |
| Name enrichment (tokens/multi, null names only) | ≤800 |
| Token info for burst members (60 per burst at most, cached for good) | ~1,500 |
| GeckoTerminal trending, 2 pages every 2 min | 1,440 |
| `/search/trending` every 5 min | 288 |
| `/news` every 10 min | 144 |
| Outcome checks | ~100 |
| Street Rate discovery (daily) | ~150 |
| Street Rate snapshots, about 25 calls every 5 min | ~7,200 |
| `/simple/price` every minute, `/exchange_rates` every 5 min, `/key` every 10 min | ~1,900 |
| Burst markets: `pools/multi` every minute while any burst is active (50 pools a call) | ≤1,440 |
| Market pages: pool OHLCV, cached 30 s per pool | ~300 |
| **Total** | **~19,200** |

That is about 405,000 credits from 11 to 31 December. It fits inside 500,000, with less room for development, so the credit meter below matters.

Implement a credit meter:
- Count every REST call, and every WebSocket message at 0.1, per day.
- Every 10 minutes, compare the count with `/key`.
- Above `CG_DAILY_CREDIT_CAP`, or if the remaining credits would run out before 31 Dec, double every polling interval and log it. Show the state on `/api/health`.
- Never stop the G4 stream.

### Jupiter Swap API V2 (`https://api.jup.ag/swap/v2`, header `x-api-key`)

- **`GET /order`**
  - Parameters: `inputMint`, `outputMint`, `amount` (base units) and `taker`. Without `taker` you get a quote only.
  - Slippage is automatic unless you pass `slippageBps`.
  - The response includes `transaction` (base64, unsigned) and `requestId`, plus `inAmount`, `outAmount`, `router` and `feeBps`.
  - On failure, `transaction` is an empty string and an `errorCode` is set.
- **`POST /execute`**
  - Body `{ signedTransaction, requestId }`.
  - Returns `status` (`Success` or `Failed`), `code`, `signature`, `slot`, `error`, and input and output amounts.
  - Re-sending the same pair is documented as safe for Ultra and JupiterZ: it re-checks the swap and doesn't run it twice. Confirm this for V2 (Phase 0, question 5) before polling that way.
- **`GET /build`**
  - Required: `inputMint`, `outputMint`, `amount`, `taker`.
  - Optional: `slippageBps` (a number, or `rtse`), `transactionVersion` (`"0"`, the default).
  - Returns `computeBudgetInstructions`, `setupInstructions`, `swapInstruction`, `cleanupInstruction`, `otherInstructions`, `addressesByLookupTableAddress`, `blockhashWithMetadata { blockhash, lastValidBlockHeight }` and `priceImpactPct`.
  - You compile and the user's wallet sends. No Jupiter swap fee.
- **Rate limits.** The free key allows 1 request per second (`/execute` has its own bucket of 50). Queue server-side and return a clear "Busy, try again in a moment" when the queue is full.
- **Mints.**
  - Wrapped SOL: `So11111111111111111111111111111111111111112`
  - USDC: `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
  - USDT: confirm with the `solana-dev` skill or the Solana MCP before using it.

## B7. Data model (Drizzle, Postgres)

Every time is `timestamptz` in UTC. Add indexes for every query the pages make.

| Table | Columns |
|---|---|
| `launches` | `token_address` (pk), `event_type`, `name`, `symbol`, `pool_address`, `created_at`, `received_at`, `source` (ws or rest), `theme_id`, `graduated_at`, `developer_address`, `dev_holding_pct`, `is_honeypot`, `mint_authority`, `freeze_authority`, `gt_score`, `holders_count`, `top10_pct`, `info_fetched_at`, `names_fetched_at` |
| `launch_bins` | `bin_start` (10-second bins, pk), `total`, `launchpad_new`, `dex_new`, `graduated` |
| `themes` | `id`, `label`, `key_words` (text[]), `joined_key`, `first_seen_at`, `last_seen_at`, `member_count`, `representatives` (jsonb, up to 5) |
| `bursts` | `id` (uuid), `theme_id`, `started_at`, `detected_at`, `ended_at`, `status` (active, ended), `magnitude`, `token_count`, `distinct_creators`, `creators_known`, `original_address`, `gt_trending_at`, `cg_trending_at`, `news_at`, `payload` (jsonb, the hashed snapshot), `payload_hash`, `receipt_id` |
| `burst_outcomes` | `burst_id`, `horizon` (1h, 6h, 24h), `checked_at`, `original_graduated`, `original_price_usd`, `original_reserve_usd`, `original_volume_h24`, `theme_trended` |
| `burst_markets` | `burst_id`, `token_address`, `pool_address`, `dex`, `role` (original, copycat), `price_at_detection`, `added_at` |
| `pool_snapshots` | `pool_address`, `taken_at`, `price_usd`, `reserve_usd`, `fdv_usd`, `price_change` (jsonb by window), `transactions` (jsonb by window), `volume_usd` (jsonb by window) |
| `market_universe` | `coin_id`, `exchange_id`, `exchange_name`, `fiat`, `volume_usd_24h`, `discovered_at`, `active` |
| `ticker_snapshots` | `taken_at`, `coin_id`, `exchange_id`, `fiat`, `last`, `last_usd`, `volume_usd`, `spread_pct`, `depth_up_usd`, `depth_down_usd`, `is_stale`, `is_anomaly`, `last_traded_at` |
| `premium_snapshots` | `taken_at`, `coin_id`, `fiat`, `global_usd`, `local_usd` (volume-weighted median), `raw_premium`, `best_exchange_id`, `best_raw_premium`, `net_on_1000`, `costs` (jsonb breakdown), `fx_ref`, `venues`, `volume_usd`, `depth_usd` |
| `rifts` | `id` (uuid), `coin_id`, `fiat`, `opened_at`, `closed_at`, `peak_net`, `mean_net`, `snapshots`, `persistent`, `payload`, `payload_hash`, `receipt_id` |
| `receipts` | `id`, `kind` (burst, rift), `ref_id`, `memo`, `hash`, `cluster`, `signature`, `slot`, `status` (queued, sent, confirmed, failed), `error`, `created_at`, `confirmed_at` |
| `feed_events` | `id` (bigserial), `kind`, `ref_id`, `created_at`, `payload` (jsonb) |
| `credit_usage` | `day`, `rest_calls`, `ws_messages`, `estimated_credits`, `key_snapshot` (jsonb) |
| `heartbeats` | `worker`, `beat_at`, `status` (jsonb: socket state, last message time, queue sizes, slowdown factor) |

## B8. Seismograph engine

### 1. Ingest

- Write each G4 message to `launches`.
- Add one to the right counter in `launch_bins`.
- When a `launchpad_graduated` event arrives, set `graduated_at` on the matching launch.
- Every 10 seconds, batch launches with a null name into `tokens/multi` calls of 50.

### 2. Normalize names (`packages/core/normalize.ts`)

Work on `name`, falling back to `symbol`.

1. Split camelCase before lowercasing (GoblinChair becomes goblin chair).
2. Apply NFKC and lowercase.
3. Remove emoji.
4. Strip diacritics.
5. Drop a trailing version marker such as 2, 2.0, v2, ii or iii (match `\s(v?\d+(\.\d+)?|ii|iii)$` before the next step removes the dot).
6. Keep letters of any script (Chinese and other non-Latin meme names are common on Solana) and digits.
7. Turn all other characters into spaces.

Then:
- Drop affix words unless that would leave nothing: baby, mini, mega, super, official, real, the, og, inu, coin, token, sol, solana, on, of, a, an.
- Output `words` (a sorted, unique set) and `joined` (the words concatenated).

### 3. Cluster into themes (`cluster.ts`)

A launch joins an active theme (one seen in the last 24 hours) when any one of these holds against one of the theme's representatives:

- The word sets have a Jaccard similarity of 0.5 or more.
- `joined` strings have a character-trigram Jaccard of 0.6 or more. Use bigrams for CJK text, and require a length of at least 4.
- The shorter `joined` (at least 5 characters, and at least 60% of the longer one's length) appears inside the longer one.

Pick the best-scoring theme, otherwise start a new one. Keep a trigram index so matching stays fast at about 40,000 launches a day.

The theme label is the most common normalized name among members, in title case.

Unit-test with fixtures, including:
- Goblin Chair, GoblinChair, Chair Goblin, Baby Goblin Chair and Goblin Chair 2.0 are one theme.
- Moon Tax and Moon Cat are two themes.
- Frog Senate and Senate Frog are one theme.
- Pepe and Pepeline are two themes.
- Emoji and accented variants join their plain versions.
- CJK names cluster with themselves.

### 4. Detect bursts with Kleinberg's two-state model, batched version (`kleinberg.ts`)

- Use 1-minute bins over the last 6 hours. For each bin, d_t is all Solana launches and r_t is the theme's launches.
- The baseline is p0 = (theme launches in the previous 24 h, excluding the current window, + 1) / (all launches in that period + 1). The burst state is p1 = min(s·p0, 0.5), with s = 3.
- The cost of state i in bin t is −ln[C(d_t, r_t) · p_i^r_t · (1 − p_i)^(d_t − r_t)]. Moving up a state costs γ·ln(n) with γ = 1. Moving down is free.
- Find the cheapest state sequence with Viterbi. The burst interval is the most recent run in state 1.
- Run this every 30 seconds, only for themes with at least 3 launches in the last 30 minutes.
- Make s, γ and the bin size configurable. Test against synthetic streams with known bursts and known quiet periods.

### 5. Magnitude (`magnitude.ts`)

M = log10(r × R), where r is the theme's launches in the burst interval and R = (r/d over the interval) / p0, the number of times above its normal share the theme is running.

- M grows with both the size of a burst and its surprise, the way an earthquake's magnitude grows with its energy. Each step up is ten times more.
- Surprise alone isn't enough. For a brand-new theme it tops out near log10 of the day's launch count, so a 6-token blip and a 300-token wave would look alike.
- Rough guide at about 28 launches a minute overall (checked numerically while writing this brief; use these as test expectations):
  - A brand-new theme with 5 tokens in 2 minutes: about M4.3.
  - 37 tokens in 9 minutes: about M5.3.
  - A busy theme (500 launches the previous day) with 20 tokens in 10 minutes: about M2.1.
- Show one decimal place.
- Under the big number, replace the mockup's line with "Size times surprise: how many tokens launched, times how far above this theme's normal share. Each step up is ten times more."
- The numbers in the mockups are sample data. Don't tune the formula to match them.

The detector itself was checked the same way at that launch rate:
- One stray launch, or 3 launches over 3 minutes, is not a burst.
- 6 launches in 2 minutes is a burst, and so is 37 in 9 minutes.

Keep these as Kleinberg test cases.

### 6. Creators

- When a theme first meets the size gate, queue `tokens/{address}/info` for its members, up to 60, earliest first, cached for good.
- `distinct_creators` is the number of unique non-null `developer_address` values. `creators_known` is how many members have info so far.
- Research basis: the top 1% of creator clusters made 58.57% of coins, so a single farm must not look like a crowd.

### 7. Alert gate

A burst is published to the feed only when all of these hold:

- Kleinberg state 1 in the latest bin
- 5 or more tokens
- 3 or more distinct creators
- distinct creators / tokens ≥ 0.3
- M ≥ 3.0

Wait at most 60 seconds for creator info. If it is still incomplete, apply the gate to the creators known so far and show "at least k creators". Bursts with M below 3 or that fail the gate appear only as faint marks on the band.

Hash and queue a receipt the moment a burst is published (B10).

### 8. The original

- The original is the earliest-created member within the last 24 hours. Break ties by first received.
- Show the safety checks from token info in plain words:
  - Block the buy button when `is_honeypot` is true: "Flagged as a honeypot".
  - Block it when `freeze_authority` is not null: "The creator can freeze your tokens".
  - Warn when `mint_authority` is not null: "The creator can still mint more".
  - Warn when `developer_holding_percentage` is over 10%.
  - Warn when the top 10 holders hold over 50%.
  - Warn when `gt_score` is under 20.
- Keep the thresholds in config.
- "Where it started" on the burst page names the original, its launchpad or DEX (from the pool's `dex`), its launch time and its creator (`developer_address`, shortened to the first 4 and last 4 characters).

### 8b. Where it trades (the Connect step)

- When a burst is published, write one `burst_markets` row for each member: its pool from the G4 `pa` field, its DEX, its role, and its price at detection (from the first `pools/multi` read).
- While the burst is active, refresh all its pools with `pools/multi` every minute (50 per call) into `pool_snapshots`. For 24 hours after the burst ends, refresh the original's pool every 5 minutes and stop refreshing copycats.
- When a member graduates, add its new pool from the `launchpad_graduated` event and keep the old row, marked as the bonding curve.
- For each market, compute the price change since detection from `price_at_detection` and the latest snapshot.
- Write the reaction summary the page shows above the table, from data only. Example: "Since Faultline spotted the burst at 17:19, the original is up 182% and the copycats are down 54% on average. Three in four buyers in the last hour chose the original." The buyer share is the original's `transactions.h1.buyers` over the sum across members. Leave out any clause the data can't support.
- The table shows every member with a pool: the original first, then copycats by liquidity. After the first 6 rows, fold the rest into "{n} more copycats" with their average change.

### 9. Lead time

- Every 2 minutes, check GeckoTerminal trending (5m). Every 5 minutes, check `/search/trending`. Every 10 minutes, check `/news`.
- When a member token, or the theme words, show up there, set `gt_trending_at`, `cg_trending_at` or `news_at`.
- Copy names the list:
  - "Spotted 14 minutes before it trended on GeckoTerminal"
  - "Not on CoinGecko trending yet"
  - "Trending on CoinGecko since 17:40"

### 10. Outcomes

At 1, 6 and 24 hours after detection, read the original through `tokens/multi` and write `burst_outcomes`.

The base rate for comparison is the share of `launchpad_new` tokens from the same hours that graduated within 24 hours, from the G4 stream itself.

### 11. End of a burst

A burst ends after 10 minutes back in state 0. Emit `burst_updated` and `burst_ended` feed events.

## B9. Street Rate engine

### 1. Discovery (at start, then daily)

- For each coin, page through its tickers until a page has fewer than 100 or you reach 60 pages.
- Keep the tickers whose `target` is a fiat code (`/exchange_rates` marks each code as fiat or not).
- Store each distinct combination of coin, exchange and fiat in `market_universe`, with its 24-hour volume.
- A currency shows up in the app only with at least $50,000 of 24-hour volume across its venues for that coin.

### 2. Snapshot (every 5 minutes)

- Fetch tickers for the active universe. Use the batching answered in Phase 0, question 1.
- Write `ticker_snapshots`.
- Only eligible tickers count: not stale, not anomalous, traded in the last 30 minutes, and `converted_volume.usd` of $10,000 or more.

### 3. Premium

For each coin and fiat pair:

- Local price = the volume-weighted median of eligible `converted_last.usd` values.
- Global price = `/simple/price` in USD.
- Raw premium = local / global − 1.
- Also compute `last / fx_ref` with the `/exchange_rates` rate. If it differs from `converted_last.usd` by more than 0.2%, note it in `docs/API-NOTES.md`.
- The rift page says which reference rate was used, for example "Compared at CoinGecko's reference rate: 1 USD = 1,440.12 ARS".

### 4. Costs on $1,000 at the best venue

Pick the eligible venue with the highest net. Costs:

| Cost | How to get it |
|---|---|
| Swap on Jupiter | `feeBps` from a quote when available, else 0.10% |
| Exchange spread | `bid_ask_spread_percentage`, full spread, to stay conservative |
| Trading fee | From `config/exchange-fees.ts`, default 0.35%. Leave the per-exchange map empty with a comment for Iyke to fill in from the exchanges' fee pages. Don't invent fees. |
| Withdrawal fee | Default $0.50 |
| Solana network fees | 5,000 lamports plus a typical priority fee, at the SOL price, shown rounded up to $0.01 |
| Slippage | When the trade is more than 25% of `cost_to_move_down_usd`, add 2% × size / depth |

Net = size × best raw premium − costs. Store the breakdown in `costs`. The mockups use these exact lines: on Tango Exchange, a 4.2% gap ($42.00) minus $11.01 of costs leaves $30.99.

### 4b. Where it trades (the Connect step) and the exchange page (Evaluate)

- The rift page's "Where it trades" table lists every eligible exchange quoting that currency: price in local currency, in dollars, gap, spread, 2% depth and net on $1,000, sorted by net. The best one gets the link to its market page first.
- Under the table, name the reference rate and the source time, for example "Pesos converted at CoinGecko's reference rate, 1 USD = 1,451.40 ARS. Exchange prices from CoinGecko tickers, 17:30."
- The reaction summary above the table compares the gap when the rift opened with now and names the exchange that leaves the most, for example "Since the rift opened at 14:18, the gap has widened from 3.2% to 4.1%. Tango Exchange leaves the most after costs."
- The exchange market page shows that exchange's own gap over 24 hours (from `ticker_snapshots`), its cost table, the route, and how the call will be scored.

### 5. Rift lifecycle (`rifts.ts`, a pure state machine with tests)

- A rift opens when net is $10 or more on $1,000 (1%) for 3 snapshots in a row.
- It closes when net is below $5 for 3 snapshots in a row.
- Track the peak and the mean.
- A rift is `persistent` after 24 hours open. That label reads: "This gap has lasted over a day. Gaps that last usually mean money can't move freely here, through capital controls or limited banking access. Treat it as a sign of currency stress, not free money."
- Keep an optional list of currencies known to have capital controls in `config/capital-controls.ts`. Leave it empty for Iyke to fill in with sources.

### 6. Map states

| Raw premium | Map symbol |
|---|---|
| +0.25% or more | Thrust (red). Three intensity steps: 0.25–1%, 1–3%, 3% and up. |
| −0.25% or less | Normal fault (blue) |
| In between | Neutral |

Only rifts get "open for" times. The heading counts rifts ("Nine rifts are open.").

### 7. Route

The route uses the rift's own coin on Solana: USDT, USDC or SOL. BTC rifts are shown without a Solana route. Premiums get routes in P0. Discounts are shown, with the reverse route as P2.

Steps:
1. Buy {coin} with SOL on Jupiter.
2. Send {coin} to your exchange over Solana. Include "Check that your exchange accepts {coin} deposits on the Solana network".
3. Sell {coin} for {currency} at the local price.
4. Turn {currency} back into dollars. Show "Faultline can't do this step for you", plus the capital-controls note when it applies.

## B10. On Solana

### Receipts (worker only; P0)

**Memo text:** `faultline/v1 {kind} {id} {sha256}`, under 160 bytes. The hash is SHA-256 of the canonical JSON (sorted keys, no whitespace) of the payload stored at publish time:

- Bursts: `kind`, `id`, `detectedAt`, `theme`, `magnitude`, `tokenCount`, `distinctCreators`, `originalAddress`, `firstLaunchAt`, `scoring`.
- Rifts: `kind`, `id`, `openedAt`, `coin`, `fiat`, `rawPremium`, `netOn1000`, `bestExchange`, `scoring`.

**`scoring`** holds the rules the call will be scored by, fixed at publish time. Hashing them into the receipt means they can't change after the outcome is known. The "How this call will be scored" box on each market page renders from this object, never from separate copy.
- Bursts: `{ "checks": [ { "id": "original_graduates", "withinHours": 24 }, { "id": "theme_trends_geckoterminal", "withinHours": 6 } ], "baseRate": "launchpad_new tokens from the same hours that graduate within 24 hours" }`
- Rifts: `{ "closesWhen": { "netUnder": 5, "onSize": 1000, "snapshotsInARow": 3 }, "tracked": ["duration", "peakNet"] }`

Each check shows its deadline and its status now, for example "Pending, 67% filled" (from `launchpad_details`) or "Not yet". The burst box ends with the base rate for comparison ("1.0% of Pump.fun launches from the same hours graduated within a day"), computed from the G4 stream.

**Sending:**
- Load the signer with `createKeyPairSignerFromBytes` from the base58 `ATTESTOR_SECRET_KEY`.
- Add `getAddMemoInstruction` from `@solana-program/memo`.
- Send a version-0 transaction to `RECEIPTS_CLUSTER`, one at a time from a queue, retrying with backoff.
- Store the signature and slot, and emit `receipt_confirmed`.
- Follow https://solana.com/developers/cookbook/transactions/add-memo.

**Verifying** (`GET /api/receipts/{id}/verify`):
- Fetch the transaction by signature.
- Read the memo from the instruction data or the "Memo (len N)" log line.
- Recompute the hash from the stored payload.
- Return match or mismatch, slot, block time and an explorer link (`?cluster=devnet` when on devnet).

**Pages:** the receipt page `/receipts/{id}` shows the payload, the hash, the on-chain memo and the result.

**Key and cost:**
- `pnpm attestor:new` creates a keypair, appends the secret to `.env.local` without printing it, and prints the public address. If `ATTESTOR_SECRET_KEY` is already set, it changes nothing and prints the existing public address. Run it once in Phase 2.
- At 5,000 lamports a receipt, 0.05 SOL covers about 10,000 receipts.

### Wallet (P0)

- Connect with Wallet Standard wallets through the kit wallet plugin.
- With no wallet installed, show "No Solana wallet found in this browser" with links to Phantom, Solflare and Backpack.
- Show the connected address shortened (first 4 and last 4 characters), with a disconnect option.

### Swap, "Buy the original" and route step 1 (P0)

1. The client posts `{ outputMint, amountSol, taker }` to `/api/swap/order`.
2. The server checks the input with zod. Allowed output mints are originals of published bursts and route coins. The cap is 5 SOL. The server calls `/order` and returns `transaction`, `requestId`, `outAmount`, price impact, route label and fee.
3. The client shows a review step: you pay, you get at least, price impact, fees, and the safety checks for the original.
4. The client decodes the transaction, signs it with the connected wallet (Phase 0, question 6) and posts `{ signedTransaction, requestId }` to `/api/swap/execute`.
5. The server calls `/execute` and polls with the same pair until it gets `Success` or `Failed`.
6. The client shows the result with a Solscan link.

If there's no route, show "No route for this token yet. Try again in a minute or open it on Jupiter", with a link to https://jup.ag. Buttons say what they do: "Review swap", then "Confirm in wallet".

### Route step 2: send to your exchange (P1)

- Build an SPL `transferChecked` to the associated token account of a deposit address the user pastes. Create the account idempotently.
- Validate the address.
- Show a confirmation with the amount, the address split into chunks, and the warning about the network.

### Blinks for bursts (P1)

- `GET` and `OPTIONS /api/actions/burst/{id}` return metadata:
  - `type: "action"`
  - an icon (the burst's share image)
  - title `"{Theme} M{mag}"`
  - a description built from the burst numbers
  - `links.actions` for 0.1, 0.5 and 1 SOL, plus a custom amount parameter
- `POST` reads `account`, calls Jupiter `/build` with `taker=account`, compiles a version-0 transaction with the lookup tables from `addressesByLookupTableAddress` and the returned blockhash, and returns `{ type: "transaction", transaction, message }`.
- `/actions.json` at the domain root maps `/burst/*` to `/api/actions/burst/*`.
- Every Action route, `actions.json` included, returns the CORS headers the spec requires (`Access-Control-Allow-Origin: *`, methods GET, POST, PUT and OPTIONS) and the action headers listed in the `@solana/actions-spec` README.
- Test with https://www.blinks.xyz/inspector and record the result in STATUS.md.

### The Act panel: trade, watch or alert

Each market page ends in one panel, "What you can do", with three choices in a segmented control. The token market's first tab is "Trade"; the exchange market's is "Route".

- **Trade or Route (P0).** The swap flow above. On an exchange market, "Start with step 1" opens the Jupiter swap from SOL to the rift's coin, and the panel says that steps 3 and 4 happen on the exchange.
- **Watch (P0).** "Add to watchlist" saves the market in localStorage (wrapped in try/catch) and turns into "Remove from watchlist". Confirm with "Added. Your watchlist lives in this browser." Watched items sit at the top of "Worth a look" on the home page. Signal pages also offer "Watch this burst" or "Watch this rift", and home cards a "Watch" button.
- **Alert (P1).** One choice from a short list, then "Create alert".
  - On a token market: the price moves 20% either way, the token graduates, or the theme trends on GeckoTerminal.
  - On an exchange market: the gap passes 5%, net passes $50 on $1,000, or the rift closes.
  - The alert is saved in localStorage and fires the Notification API when a live update crosses it while the tab is open. Confirm with "Alert set: {choice}. Alerts work while Faultline is open in this browser."
  - If alerts are cut, hide the Alert tab rather than showing a dead one.

## B11. API routes and live feed

All routes are Node runtime and dynamic, with zod-checked inputs. Rate-limit by IP: swap routes 10 per minute, Action POST 20 per minute.

| Route | Returns |
|---|---|
| `GET /api/stream` | Server-Sent Events: feed events after `Last-Event-ID`, `bin` events every 10 s, and a comment heartbeat every 15 s. Headers: `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`. The server reads `feed_events` every 2 s. |
| `GET /api/feed?cursor=` | Feed page (JSON) |
| `GET /api/seismograph/band?minutes=60` | 10-second bins plus burst flags |
| `GET /api/bursts/{id}` | Burst detail: numbers, where it started, band data, outcomes and receipt |
| `GET /api/bursts/{id}/markets` | "Where it trades": each member's pool with price change since detection, liquidity and buyers against sellers over 1 h, plus the reaction summary |
| `GET /api/markets/pool/{address}?burst={id}` | Token market page: pool numbers, OHLCV since launch, safety checks, bonding-curve progress, scoring status |
| `GET /api/street-rate?coin=tether` | Latest premiums per currency, with map state and rift status |
| `GET /api/street-rate/{fiat}?coin=tether` | Rift page: 24-hour series, the exchanges table with net on $1,000, reaction summary, reference rate |
| `GET /api/street-rate/{fiat}/exchanges/{exchangeId}?coin=tether` | Exchange market page: that exchange's 24-hour gap, cost breakdown, route, scoring status |
| `POST /api/swap/order`, `POST /api/swap/execute` | See B10 |
| `GET /api/receipts/{id}/verify` | See B10 |
| `GET /api/track-record` | B13 numbers with intervals |
| `GET /api/health` | Worker heartbeat age, socket state, last G4 message age, credit meter and slowdown factor, receipt queue |
| `/actions.json`, `/api/actions/burst/{id}` | See B10 |

Feed event kinds: `burst_detected`, `burst_updated`, `burst_ended`, `rift_opened`, `rift_updated`, `rift_closed`, `trending_seen`, `receipt_confirmed`.

The client keeps one EventSource connection (it reconnects on its own) and updates the band, the feed and the map in place.

## B12. Interface

Match the layout and content of `design/screens/*-1440.png` and `*-390.png`, in the look of direction B (`design/direction-b/`). Where the two disagree on looks, direction B wins. Rebuild them as components with Tailwind v4, with the tokens below in `@theme`.

### Tokens

| Role | Value |
|---|---|
| Canvas | #E7ECE9, with a soft radial highlight #F4F7F5 behind the top of the page |
| Card | rgba(251,252,251,.82), 1px border rgba(255,255,255,.95), backdrop blur 14px |
| Card shadow | 0 1px 2px rgba(22,32,27,.04), 0 10px 30px rgba(22,32,27,.06) |
| Ink / Ink 2 / Ink 3 | #1A1F1D / #46504B / #7A847F |
| Rule | #DFE5E1 |
| Fill (inactive segments) | #EEF2EF |
| Seismograph green | #3E6B57 (tint #DCE8E0, text on tint #2C5242) |
| Premium coral | #D9603B, intensity steps #F1B9A4 / #E88E6E / #D9603B (tint #F7E1D8, text #A2421F) |
| Discount blue | #3D72A6 (map fill #8DB0D3, tint #DCE6F1) |
| Detail panel | linear-gradient(165deg, #7C9886, #4E6C5A), white text |
| Map land / borders / graticule | #D9E1DC / #F6F8F7 / #D3DCD7 dotted |
| Neutral bars | #C8D0CB |
| Radii | Cards 22px, detail panel 26px, logo tile 12px, every button and chip a full pill |

**Type:** Satoshi, with system-ui as the fallback. Big numbers are light, not heavy.

| Element | Size | Weight |
|---|---|---|
| Brand | 19px | 600 |
| Header vitals | 34px | 300 |
| Briefing line (home h1) | 30px, line height 1.2 | 400, second clause in Ink 3 |
| Page titles (h1 on signal and market pages) | 40px, line height 1.1 | 300 |
| Card titles | 16px | 600 |
| Body | 14px, line height 1.45 | 400 |
| Big values on cards | 52px | 300 |
| Big values on signal and market pages (M5.3, +4.1%, +182%, +$30.99) | 72px | 300 |
| Labels and meta | 12px | 400–500 |

Tabular numerals (`font-variant-numeric: tabular-nums`) for every number. Use a real minus sign (−) for negative values. Buttons stay at least 42px tall.

### Wayfinding on every screen

- **Journey bar.** Under the header, five equal segments: 1 Discover ("Spot what's unusual"), 2 Investigate ("See what happened"), 3 Connect ("Find where it trades"), 4 Evaluate ("Judge the market"), 5 Act ("Trade, watch or set an alert").
  - Drawn as a frosted pill with the five steps joined by short hairlines; each step is a numbered circle and a label.
  - Done steps: outlined circle, label linking back.
  - Current steps: white chip, dark filled circle, bold label linking to its section on the page.
  - Later steps: Ink 3 label, no link.
  - On a phone the bar becomes one line, "Steps 2 and 3 of 5: investigate, then see where it trades", over five thin segments.
  - The numbers are right here because the steps really are a sequence.
- **Breadcrumb** under the journey bar on signal and market pages: "Signals / Goblin Chair / GOBCHAIR market", with every part except the last as a link.
- **A next step at the end of each page.** Signal pages end with an aside that names the best market to open and links to it ("Open the GOBCHAIR market", "Open the Tango Exchange market"). Market pages end with "What you can do".

### Screens

The journey is three levels deep. Steps 2 and 3 share the signal page; steps 4 and 5 share the market page.

**`/` Home: Discover.** Matches `home.html`.
- Header: logo (seismic trace with the red slash), nav (Everything, Seismograph, Street Rate) and "Connect wallet".
- Journey bar with step 1 current.
- The h1 is a briefing sentence built from live data: "In the last hour, 3 launch bursts passed Faultline's checks and 9 price rifts are open." Under it: "The biggest burst is Goblin Chair at M5.3. The widest rift is Venezuela at +6.8%. Updated 17:31."
- Left column, first in reading order: "Worth a look", newest first, from both apps, with watched items pinned on top. Each card has:
  - kind and time
  - name and big value
  - one line saying why it's worth a look, including the interpretation when it matters (a lasting rift says "read it as currency stress, not a trade")
  - "See the burst" or "See the rift" (primary), "Watch" (secondary) and "Recorded on Solana"
  - No trade buttons on home cards. Acting happens after evaluating.
- Right column: the Street Rate map ("Select a country to see its rift") with the coin switch (USDT default; USDC, BTC, SOL), legend and rift count. Under it, the Seismograph band for the last 60 minutes ("Select one to see it") with today's launch count. Country labels and burst flags link to their signals.
- Footer: "Data by CoinGecko API", "Every signal and its outcome is recorded on Solana", and "Faultline shows data and estimates. It isn't financial advice."

**`/seismograph`.** The band, active and recent bursts, and a filter for magnitude 3, 4 or 5 and up.

**`/seismograph/{burstId}`: Investigate and connect.** Matches `burst.html`.
- Investigate:
  - Kind line ("Launch burst, detected 12 minutes ago"), theme as the h1, a one-sentence summary, and big M with the B8 explanation under it.
  - Four stats: tokens, launch window, distinct creators, time to detect.
  - Zoom band with "First launch: {SYMBOL}, {time}" and "Detected {time}".
  - "Where it started:" line (B8, step 8).
- Connect: "Where it trades" (B8, step 8b). Reaction summary, then the table (token, where, change since detection, liquidity, buyers against sellers over 1 h), then the source line. The original's token name links to its market page.
- Aside "Next: the original's market": the two research lines, "Open the {SYMBOL} market", "Watch this burst" and the receipt line.

**`/seismograph/{burstId}/market/{poolAddress}`: Evaluate and act.** Matches `market.html`.
- Kind line ("Market for the burst's original token"), the symbol as h1, one line on where it trades, and big price change since detection.
- Five stats: price, liquidity, volume since launch, buyers against sellers over 1 h, holders.
- "Price since launch": price line from pool OHLCV with volume bars underneath, a teal "Spotted {time}" line and a "now" label.
- "Safety checks" (B8, step 8), with the source and time, and "Bonding curve" progress from `launchpad_details` while the token hasn't graduated.
- "How this call will be scored" (B10).
- "What you can do" (B10): Trade, Watch, Alert.

**`/street-rate`.** Big map, coin switch, and a sortable table of currencies: country, premium, net on $1,000, open for, volume.

**`/street-rate/{fiat}`: Investigate and connect.** Matches `rift.html`.
- Investigate:
  - Kind and "open for" line, country as h1, a one-sentence summary, and big premium with "Middle of {n} exchanges, before costs".
  - Four stats: global price, price in {currency} in dollars, opened, exchanges quoting {currency}.
  - 24-hour premium chart with the dashed "Costs at the best exchange" line and a "now" label.
- Connect: "Where it trades" (B9, step 4b).
- Aside: "Why the gap exists" with the Niu and Makarov–Schoar lines and the caution callout, then "Next: the exchange that leaves the most" with "Open the {exchange} market", "Watch this rift" and the receipt line.

**`/street-rate/{fiat}/exchange/{exchangeId}`: Evaluate and act.** Matches `venue.html`.
- Kind line ("Market: USDT for Argentine pesos"), exchange name as h1, one line on why it's the pick, and big net on $1,000 with "Estimated net on $1,000, after every cost".
- Five stats: price in {currency}, in dollars, spread, moves the price 2%, volume over 24 h.
- "Gap on this exchange, last 24 hours" with the cost line, the cost table on $1,000, "Route over Solana" in four steps, and "How this call will be scored".
- "What you can do": Route, Watch, Alert, then the caution callout and the receipt line.

**`/track-record`.** See B13.

**`/about`.** What Faultline does, the method in plain words, the B3 research table with links, limitations, and how receipts work.

**`/receipts/{id}`.** See B10.

**Not-found and error pages** in the same style. Errors say what went wrong and what to do next.

### The map

1. Port `design/generator/build.js` to `apps/web/scripts/gen-map.ts` (`pnpm gen:map`). Keep:
   - the Equal Earth projection fitted to the sheet width
   - Antarctica (id `010`) removed
   - the 20° graticule
   Drop the fault-line decorations (sawteeth, ball-and-bar ticks). Direction B fills the country (coral steps for a premium, blue for a discount) and puts a dot with a soft halo on it; the top rifts get a white pill label such as "Argentina +4.1%". Labels flip to the left of the dot near the right edge and never overlap.
2. Precompute, for every country that can appear (table below), its path and its dot anchor. Write `apps/web/src/map/paths.json` (land, graticule, country paths keyed by ISO 3166 numeric id) and `anchors.json` (dot positions in map units).
3. At runtime, render the base map as inline SVG and switch fills, dots and labels on by state. No geometry work in the browser.

Currency to country (ISO 3166 numeric ids as world-atlas strings):

| Currency | Id | Currency | Id | Currency | Id |
|---|---|---|---|---|---|
| ARS | 032 | BRL | 076 | VES | 862 |
| NGN | 566 | EGP | 818 | TRY | 792 |
| PKR | 586 | KRW | 410 | JPY | 392 |
| INR | 356 | IDR | 360 | PHP | 608 |
| VND | 704 | THB | 764 | ZAR | 710 |
| KES | 404 | GHS | 288 | UAH | 804 |
| COP | 170 | MXN | 484 | CLP | 152 |
| PEN | 604 | GBP | 826 | | |

EUR and USD go in the table without a map fill.

Give the map a text alternative: the currency table is the accessible view, and the SVG has a title and description. Colour is never the only signal: every value carries its sign, and the legend names both colours.

### The seismograph trace (data, not decoration)

- **Home band:** one rounded vertical bar per 10-second bin, centred on the axis, height k·√(launches in that bin). Neutral grey normally, green inside a published burst, a coral line at "now". The quiet background is the real launch rate.
- **Burst page:** the band does the same with only the theme's launches, from 5 minutes before the first launch to now (at most 60 minutes).
- **Flags** mark detection times with frosted pill "M{mag} {Theme}" labels on dashed green pick lines. Labels never overlap. When two flags are within 56px, keep the larger burst's label and leave the other as a mark. On phones, flags show only "M{mag}" and the names go in a list under the band.
- **One motion:** the bars draw in once on first load with `clip-path: inset()`, and appears at once with `prefers-reduced-motion`. New live data extends the trace without replaying the animation.

### Copy rules

- Sentence case and plain verbs. No all-caps labels, no monospace labels, no arrows in links or buttons, no middle-dot meta strings.
- No hype words.
- Buttons say what happens: "See the burst", "See the rift", "Watch", "Open the {name} market", "Review swap", "Confirm in wallet", "Start with step 1", "Add to watchlist", "Create alert", "View receipt".
- Times: "12 min ago", "Open for 3 h 12 min", absolute times in the viewer's time zone.
- Feed cards:
  - Burst: "{n} tokens in {window} from {creators} creators. The first was {SYMBOL}." plus the trending line.
  - Rift: "{COIN} costs {x}% more in {currency plural} than the global price. After costs, $1,000 nets about ${net} at the best exchange."
  - Lasting rift (persistent): "{COIN} has cost about {x}% more in {currency plural} for {n} days. A gap that lasts usually means money can't move freely, so read it as currency stress, not a trade."
- Every market and data block says where its numbers came from and when, in one quiet line ("Prices and trades from CoinGecko's on-chain pool data, 17:31.").
- Empty states invite action. Example: "No bursts in the last hour. Launches are flowing at {rate} a minute."
- Before a receipt confirms, show "Recording on Solana". After, show "Recorded on Solana" with the time and a link.

### Phone layout (as in `design/screens/*-390.png`)

- Below 720px, the page padding drops to 16px and every two-column row stacks in reading order. On home that is the briefing, "Worth a look", the map, then the band.
- The nav segments never wrap. Allow horizontal scroll if needed.
- The journey bar becomes the one-line version.
- Stat rows become two columns.
- The map has no floating labels. A ranked list of the top 5 countries sits under it, with "See all {n} countries".
- Seismograph flags show only "M{mag}", with the names in a list under the band.
- Charts keep a usable height (about 200px) instead of shrinking with the width.
- Wide tables scroll inside their box.
- No horizontal overflow at 360px.

### Accessibility and performance

- AA contrast.
- Visible focus: 2px teal outline with a 2px offset (as in the mockups).
- Every action reachable by keyboard.
- New feed items announced in a polite live region, at most one announcement every 10 seconds.
- Red and blue are never the only signal: the fault symbols differ in shape, and values carry signs.
- Lighthouse performance and accessibility of 90 or more on the home page in production mode. Report the numbers in STATUS.md.

### Share images (P1)

Use `next/og` images for bursts and rifts in the same style, for link previews and Blink icons.

## B13. Track record page

**Seismograph**
- Bursts published (n).
- The share that trended on GeckoTerminal within 6 hours, with its interval.
- Median lead time (with interquartile range) for those that trended.
- Graduation within 24 hours: originals of published bursts against the G4 base rate for the same hours, both with intervals.
- Distribution of magnitudes.

**Street Rate**
- Snapshots and observations (n).
- For each currency, the share of snapshots where net on $1,000 was above $10, with its interval.
- Rifts opened and closed, median duration, and the share still open.
- Persistent rifts.

**Receipts**
- Total recorded.
- The last 20, each with its verify link.

Every figure shows its n and margin of error. A short note explains:
- the formula
- that logging began when the production worker first ran (state the date)
- that cohorts younger than their horizon are excluded

## B14. Security and compliance

- Keys live only in `.env.local` (ignored by git) and Railway variables. `.gitignore` covers `.env*` except `.env.example`, plus `.data/`, `node_modules` and build output.
- All CoinGecko and Jupiter calls go through the server. The browser never sees the keys.
- `scripts/scan-secrets.mjs` (`pnpm scan:secrets`) fails if any tracked or staged file contains:
  - the actual value of any secret in `.env.local`, without printing the value
  - a 64-number JSON byte array
  - a long base58 string next to the words "secret" or "private"

  With `--history`, it runs the same checks over every past commit (`git log -p`), inside the script, so no secret ever appears on a command line.
- `scripts/scan-bundle.mjs` (`pnpm scan:bundle`, part of `pnpm check`) fails if any file a browser can receive contains a secret's value: everything in `.next/static`, plus the prerendered `.html` and `.rsc` files under `.next/server/app`.
- Add a git pre-commit hook with `simple-git-hooks` that runs `pnpm scan:secrets`.
- Add `X-Content-Type-Options`, `Referrer-Policy` and a Content-Security-Policy whose `connect-src` allows only the site itself and the public RPC host. The browser never talks to CoinGecko or Jupiter directly. Use Next.js's nonce approach for scripts. If the policy breaks wallets or the build, ship it as Report-Only and note that in STATUS.md.
- The CoinGecko credit line appears on every page that shows its data.
- Arbitrage and capital controls:
  - Never call a rift a guaranteed profit.
  - Always show costs next to the gap.
  - Always show "Part of this gap may not be yours to take. Check local rules before you trade."
  - Step 4 is never automated.
- No user accounts and no personal data. Alerts stay in the browser.

## B15. Testing and checks

| Script | What it runs |
|---|---|
| `pnpm check:fast` | `tsc -b` across the workspace and Vitest unit tests. Must stay fast; the Stop hook runs it. |
| `pnpm check` | Biome lint, `check:fast`, `next build`, `pnpm scan:bundle`, `pnpm scan:secrets` |
| `pnpm e2e` | Playwright against `next start` with `FIXTURE_MODE=1` (see the list below) |
| `pnpm worker:smoke` | Runs the real worker for 10 minutes against the live APIs (see the list below) |

Playwright in `pnpm e2e` covers:
- Every page renders.
- Both journeys work by keyboard alone:
  - Home card, then "See the burst", then "Open the {SYMBOL} market", then each tab in "What you can do".
  - Home card, then "See the rift", then "Open the {exchange} market", then each tab.
- On each page the journey bar marks the right steps as current. Home cards have no trade button.
- "Add to watchlist" survives a reload, and the watched item shows at the top of "Worth a look".
- "Data by CoinGecko API" is visible on each data page.
- No console errors.
- Reduced motion shows the trace with no animation.
- No horizontal overflow at 390px and 360px.
- Screenshots of home, burst, token market, rift and exchange market at 1440 and 390 are saved to `docs/screens/`.

`pnpm worker:smoke` must show that:
- G4 messages arrive and launches are written.
- Bins fill.
- One Street Rate snapshot round completes.
- The credit meter records usage and reads `/key`.
- A Jupiter quote for 0.01 SOL to USDC comes back through `/api/swap/order` without a taker.
- From Phase 2 on: one devnet receipt is sent and verified, if the attestor has devnet SOL. Try one airdrop; if that fails, list it for Iyke.

**Fixture mode.**
- Record real responses into `fixtures/` during Phase 0. They contain no secrets: check them anyway with `scan:secrets`.
- Write a seed script that builds a believable hour of launches, two or three bursts and several rifts from those recordings.
- With `FIXTURE_MODE=1` and no `DATABASE_URL`, the web app starts an in-memory PGlite, seeds it, and replays feed events slowly over SSE.
- Every page shows a "Sample data" badge in fixture mode.

**Unit tests** cover at least:
- normalize and cluster (the B8 cases)
- Kleinberg on synthetic streams
- magnitude
- the alert gate
- original selection and safety rules
- premium, costs, depth and slippage
- the rift state machine
- Wilson and normal intervals
- canonical JSON and receipt hashing
- memo parsing from logs
- the credit meter's slowdown rule
- price change since detection, the reaction summary and its buyer share
- scoring rules and their status (pending, met, missed) at each deadline
- zod schemas against recorded fixtures

**Visual check.** After Phase 3, compare `docs/screens/*-1440.png` with `design/screens/*-1440.png`. List remaining differences in STATUS.md and fix the ones a judge would notice.

## B16. Build order and checkpoints

Times are Lagos time (UTC+1). The worker must be ready to deploy early, so the track record has days of data by the deadline.

**Phase 0. Set up and verify (Thursday 10 Dec evening)**
- pnpm workspace, TypeScript project references, Biome, Vitest, Playwright, `simple-git-hooks`.
- `CLAUDE.md` (content below), `.env.example`, `docs/STATUS.md` with B19 as a checklist.
- Answer the B0 open questions into `docs/API-NOTES.md`. Record fixtures.
- Tailwind tokens and the font.
- Exit: `pnpm check:fast` passes, and API-NOTES answers all 9 questions.

**Phase 1. Data in (aim for Friday 11 Dec, midday)**
- Database schema and migrations.
- CoinGecko client with rate limiter and credit meter.
- G4 ingest with reconnect and backfill; name enrichment; bins.
- Street Rate discovery and snapshots.
- Heartbeats and `/api/health`.
- `pnpm worker:smoke`.
- Railway config and the deploy steps in README.
- Exit: the smoke test passes. STATUS.md tells Iyke to deploy the worker now (A7.1).

**Phase 2. Engines (Saturday 12 Dec)**
- Normalize, cluster, Kleinberg, magnitude, creators, gate, original and safety.
- Trending, news and lead time; outcomes.
- Burst markets: `burst_markets`, `pool_snapshots`, price change since detection and the reaction summary.
- Premium, costs, rifts, and the per-exchange numbers for "Where it trades".
- Receipts on devnet with `scoring` in the payload, and the verify endpoint.
- Feed events.
- Exit: unit tests for every engine. A 30-minute local run publishes at least one burst or explains in STATUS.md why none qualified, with the top candidate themes and their numbers.

**Phase 3. Screens (Sunday 13 Dec)**
- Layout and tokens, the journey bar and breadcrumbs; map generator and map; band.
- The five screens in journey order: home, burst, token market, rift, exchange market. Live updates over SSE.
- The watchlist (P0) in the Act panel and on home cards.
- Fixture mode, the phone layout and accessibility.
- `pnpm e2e` and the visual check.
- Exit: e2e passes, and the screenshots match the mockups closely.

**Phase 4. On Solana (Monday 14 Dec)**
- Wallet, the Trade tab's swap through `/order` and `/execute`, the Route tab's step 1, receipt pages.
- P1: the Alert tab, route step 2, Blinks, share images.
- Exit: a real swap of about 0.01 SOL to USDC works with a browser wallet. Iyke may need to do this one: list it if so. If Blinks were built, the Blinks Inspector accepts the burst Action.

**Phase 5. Proof and polish (Tuesday 15 Dec, done by 18:00)**
- Track record and About pages.
- README, `docs/DEMO.md`, `docs/SUBMISSION.md`.
- The Next.js security release, if it's out.
- A final full check run and screenshots.
- Exit: B19 is all ticked.

If time runs short, cut in this order:
1. P2 items
2. Share images
3. Blinks
4. Route step 2
5. Local alerts

Never cut receipts, the track record, the credit line, the secret scans or the safety checks.

`CLAUDE.md` content (keep it this short):

```markdown
# Faultline
Spec: docs/faultline-build-prompt.md (Part B). Progress and evidence: docs/STATUS.md. API facts: docs/API-NOTES.md.

# Commands
- Install: pnpm install
- Fast check (the Stop hook runs this): pnpm check:fast
- Full check: pnpm check
- One test file: pnpm vitest run path/to/file.test.ts
- End-to-end on sample data: pnpm e2e
- Dev: pnpm dev (web on :3000 and the worker)
- Live worker test, needs .env.local: pnpm worker:smoke

# Rules
- Secrets live only in .env.local and Railway variables. Never read, print or commit them. Never put them in NEXT_PUBLIC_ variables.
- CoinGecko and Jupiter calls run on the server only.
- Every page with CoinGecko data shows the "Data by CoinGecko API" link.
- Check an endpoint in the CoinGecko docs MCP or skill before coding against it, and note it in docs/API-NOTES.md.
- Sample data only with FIXTURE_MODE=1, always with the "Sample data" badge.

# Gotchas
- Tests and fixture mode use PGlite. The app itself needs DATABASE_URL.
- Send version-0 transactions. Jupiter /execute takes only /order transactions; Blinks use /build.
```

## B17. Deployment (Railway)

There are three services in one project.

| Service | Build and start | Notes |
|---|---|---|
| `web` | `pnpm --filter ./apps/web build` and `pnpm --filter ./apps/web start` | Listens on `PORT`. Health check `/api/health`. Runs `pnpm db:migrate` as its pre-deploy step. |
| `worker` | Build with tsup, run `node dist/index.js` | Always on. Restart on failure. |
| `faultline-prod` | Railway Postgres | Shared by both services |

- Each service gets the variables from B5. The worker alone gets `ATTESTOR_SECRET_KEY`; the web app only needs the receipt cluster and RPC for verification.
- Check Railway's current monorepo docs for watch paths and config-as-code (`railway.json`).
- Write the exact dashboard steps in README so Iyke can follow them in ten minutes.
- If the `railway` CLI is logged in on this machine, you may deploy. If not, leave it to Iyke.
- The web app could run on Vercel instead, but the worker can't. It needs an always-on process.

## B18. Docs to write

- **`README.md`:**
  - What Faultline is, in three sentences.
  - Screenshots.
  - A Mermaid diagram of the flow and the services.
  - Setup, scripts and environment variables (names only).
  - The research basis and method.
  - Receipts and how to verify one.
  - The credit budget.
  - Limitations: CoinGecko's reference rate, no peer-to-peer market data, fee estimates, capital controls, holder data in beta.
  - Deploy steps.
  - "Data by CoinGecko API".
- **`docs/DEMO.md`:** a 3-minute script.
  1. **Hook, 15 s.** About 69% of Pump.fun tokens stop trading on launch day; originals graduate 9.20% of the time against 0.86% for copycats.
  2. **Discover, 20 s:** the home briefing line and "Worth a look", live.
  3. **One burst, end to end, 60 s:**
     - Investigate: magnitude, where it started, creators, the receipt showing detection before trending.
     - Connect: "Where it trades", the original against the copycats since detection.
     - Evaluate: the original's market, safety checks, how the call will be scored.
     - Act: a small swap, or "Add to watchlist".
  4. **One rift, 40 s:** the map, the rift, its exchanges, the best exchange's costs and route, the capital-controls label.
  5. **Track record, 30 s:** n and margins of error.
  6. **Close, 15 s:** what's on Solana, the credit line.

  Include what to have open beforehand, and a fallback to fixture mode if the live feed is quiet.
- **`docs/SUBMISSION.md`:**
  - Superteam Earn form fields as the build understands them, for Iyke to check against the real form: project name, track (Analytics), live URL, public repo, demo video link, short description, how it uses the CoinGecko API and Solana.
  - Pre-push checklist: `pnpm scan:secrets` and `pnpm scan:secrets --history` clean; `.env*` not tracked; the repo public; the README credit line.
  - The deadline: 15 Dec 23:59 UTC (16 Dec 00:59 Lagos).
- **`docs/STATUS.md`:** the B19 checklist with evidence, phase notes, known gaps, and "Iyke's to-dos" at the top.

## B19. Definition of done

Tick each item in `docs/STATUS.md` with the command and its output, or a screenshot path.

1. `pnpm check` exits 0: lint, typecheck, unit tests, production build, bundle scan and secret scan.
2. `pnpm e2e` exits 0, covering the B15 list, with screenshots in `docs/screens/`.
3. `pnpm worker:smoke` ran for 10 minutes against the live APIs and wrote launches, bins, ticker and premium snapshots and credit usage, with a Jupiter quote returned. A devnet receipt was verified, or is listed for Iyke.
4. The B0 open questions are answered in `docs/API-NOTES.md`.
5. These pages exist and work on live data and in fixture mode: home, burst, token market, rift, exchange market, Street Rate list, Seismograph list, track record, about and receipt. They match the desktop and phone screenshots in `design/screens/`. Both journeys run from discover to act, with the journey bar and breadcrumbs.
6. Swap flow: order, review, sign, execute and result work end to end in code, with the no-route and busy states handled. A real swap is done or listed for Iyke.
7. Receipts are written for every published burst and rift, with the scoring rules in the hashed payload, and verify against the stored payload.
8. "Data by CoinGecko API" appears on every page with CoinGecko data.
9. No secrets in the repo or the client bundle. `.env*` is ignored except `.env.example`.
10. README, `docs/DEMO.md` and `docs/SUBMISSION.md` are written. The Railway setup is documented, and deployed if the CLI was logged in.
11. The P1 items are done, or listed in STATUS.md with the reason they were cut.

## B20. Out of scope (don't build)

- User accounts, email, server push notifications or webhooks. The hackathon key has no webhooks.
- Automating step 4 of any route, or any off-chain exchange trading.
- Peer-to-peer market scraping or any data source other than the CoinGecko API, Jupiter and Solana RPC.
- Version-1 transactions.
- Copying or reskinning a CoinGecko starter recipe.
- Copying the look of other hackathon entries. Faultline's look is the soft-dashboard style in `design/direction-b/`.
