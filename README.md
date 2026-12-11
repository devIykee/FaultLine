# Faultline

Faultline finds two kinds of fault line in crypto markets and turns each one into a decision you can act on in one click.
**Seismograph** watches every new Solana token launch and flags *launch bursts*: dozens of tokens named after the same joke within minutes, with the original picked out from its copycats.
**Street Rate** prices the same coin (USDT, USDC, BTC, SOL) in local money across countries and flags *price rifts*. Every signal, and the rules it will be scored by, is recorded on Solana before the outcome is known.

Live: https://web-production-d304b4d5.up.railway.app (receipts on devnet).

| Home | Burst | Rift |
|---|---|---|
| ![Home](docs/screens/home-1440.png) | ![Burst](docs/screens/burst-1440.png) | ![Rift](docs/screens/rift-1440.png) |

Phone versions and the market pages are in [`docs/screens/`](docs/screens/).

## How it works

Every signal follows one journey: **discover, investigate, connect, evaluate, act.** The home feed shows what is unusual. Each item says what happened, what the one next step is, and what to expect from it. The signal page shows where it trades. The market page judges that market and lets you swap through Jupiter, watch it or set an alert.

```mermaid
flowchart LR
  subgraph CoinGecko
    G4[On-chain WebSocket<br/>new pools]
    REST[REST + on-chain API<br/>tickers, pools, OHLCV, trending]
  end
  subgraph Railway
    W[worker<br/>burst detector, Street Rate,<br/>outcome checks, credit meter]
    DB[(Postgres)]
    WEB[web<br/>Next.js pages, API, SSE, Blinks]
  end
  SOL[(Solana<br/>memo receipts)]
  JUP[Jupiter<br/>order / execute / build]
  U[You + wallet]

  G4 --> W
  REST --> W
  W --> DB
  W -- "faultline/v1 memo" --> SOL
  DB --> WEB
  REST -. "market pages, cached" .-> WEB
  WEB -- "server only" --> JUP
  U <--> WEB
  U -- "signs swap" --> JUP
  WEB -- "verify receipt" --> SOL
```

CoinGecko and Jupiter calls run on the server only. The browser never sees an API key.

## Setup

Requirements: Node 22, pnpm 10, Postgres 16 (tests use PGlite and need none).

```bash
pnpm install
pnpm fonts:fetch        # downloads Satoshi into apps/web/public/fonts (gitignored: the licence does not allow committing it)
cp .env.example .env.local   # then fill it in; never commit it
pnpm env:check          # prints which names are set, never the values
pnpm db:migrate
pnpm dev                # web on :3000 and the worker
```

Sample data without any keys: `FIXTURE_MODE=1 pnpm --filter ./apps/web dev`. Every page then shows a "Sample data" badge.

### Scripts

| Script | What it does |
|---|---|
| `pnpm check:fast` | Type check and unit tests |
| `pnpm check` | Lint, type check, tests, production build, client bundle scan, secret scan |
| `pnpm e2e` | Builds the web app and runs Playwright in fixture mode; writes `docs/screens/` |
| `pnpm worker:smoke` | Runs the worker for 10 minutes against the live APIs |
| `pnpm attestor:new` | Creates the receipt signer, writes it to `.env.local`, prints only the address |
| `pnpm scan:secrets [--history]` | Looks for keys in the tree (and in git history) |
| `pnpm fixtures:record` | Records API responses into `fixtures/recorded/` |

### Environment variables (names only)

| Name | Used by | Notes |
|---|---|---|
| `DATABASE_URL` | web, worker | Postgres connection string |
| `COINGECKO_API_KEY` | web, worker | Analyst plan |
| `JUPITER_API_KEY` | web | Swap orders and Blink transactions |
| `SOLANA_RPC_URL` | web, worker | Mainnet RPC |
| `RECEIPTS_CLUSTER` | web, worker | `devnet` or `mainnet-beta` |
| `DEVNET_RPC_URL` | web, worker | Used when receipts are on devnet |
| `ATTESTOR_SECRET_KEY` | worker only | Receipt signer. Never give it to the web service |
| `ATTESTOR_ADDRESS` | web | The signer's public address. With it, Verify also checks who signed the memo |
| `CG_DAILY_CREDIT_CAP` | worker | Above it, polling slows down |
| `PUBLIC_URL` | web | Absolute origin for share images and Blinks |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | web (optional) | A domain-restricted RPC added to the CSP `connect-src` |
| `CSP_REPORT_ONLY` | web (optional) | `1` switches the CSP to report-only |
| `FIXTURE_MODE` | web (optional) | `1` serves sample data with the badge |

## Research basis and method

The apps are built on findings from large samples (full table and sources in [`docs/research.md`](docs/research.md)):

- In a study of 15.2M Pump.fun coins, 23.5% appeared shortly after a post on X or Truth Social. Originals reached a DEX 9.20% of the time against 0.86% for copycats (Szwajcok et al., 2026).
- About 69% of Pump.fun tokens stop trading on launch day (CoinGecko, 18.67M tokens).
- Across 34 exchanges in 19 countries, price gaps between countries lasted hours to weeks, while gaps within a country stayed under 1% (Makarov and Schoar, JFE 2020).
- In 40.8M peer-to-peer trades in 81 currencies, the mean premium was 11% under strict capital controls against 1% elsewhere (Niu, 2025).

**Seismograph.** Each new pool from CoinGecko's on-chain WebSocket is normalised into a theme. A burst's magnitude is the size of the cluster times how far it is above the theme's usual share, on a log scale where each step is ten times more. A burst is published only when it passes minimum token, creator and time-window checks. The earliest launch is the original.

**Street Rate.** For each currency the worker reads exchange tickers and takes the median dollar price of the exchanges that qualify. An exchange is dropped when its book is too thin for the trade, its spread is impossible, or it sits more than 1% from the others. The premium is that median against the global price. The net on $1,000 subtracts the spread, the trading fee, the withdrawal fee and the swap cost at the best exchange. A rift opens when the net stays positive. A gap that lasts for days is labelled as currency stress, not a trade.

**Scoring.** The rules each call is judged by (for example "the original graduates within 24 h") are fixed in the receipt when the signal is published. The track record shows hit rates with 95% Wilson intervals and the sample size `n`, next to a base rate.

## Receipts and how to verify one

When the worker publishes a burst or a rift, it hashes the signal's payload (including the scoring rules) with SHA-256. It then sends a memo transaction from the attestor address:

```
faultline/v1 <burst|rift> <id> <sha256 of the payload>
```

To verify one, open any receipt page (`/receipts/<id>`, linked from every "Recorded on Solana" line) and press **Verify**. The server (`/api/receipts/<id>/verify`) fetches the transaction from the chain, reads the memo from its logs, hashes the stored payload again and compares the two. You can check it without Faultline too: look up the signature from the receipt page in any Solana explorer (devnet for now) and compare the hash in the memo with the SHA-256 of the payload shown on the page, serialised as canonical JSON (keys sorted, no spaces; see `canonicalJson` in `packages/core/src/receipt.ts`).

Attestor address: `5gNQTnhzBiPJYMzCHfmeiTqLUXhpxtqDfJd9hYFkd5R3`.

## Credit budget

CoinGecko Analyst gives 500,000 credits a month. The steady-state plan is about 19,200 a day (about 405,000 from 11 to 31 December). The worker meters every REST call and WebSocket message, reads `/key` every 10 minutes, and doubles its polling intervals above `CG_DAILY_CREDIT_CAP` or when the month's remaining credits would run out. `/api/health` shows the state. The per-job table is in `docs/faultline-build-prompt.md` (B5).

## Limitations

- **Reference rate.** Local prices are converted to dollars with CoinGecko's exchange rates, which follow official rates. Where the street rate for cash differs, the premium includes that gap.
- **No peer-to-peer data.** Street Rate covers centralised exchanges that CoinGecko tracks, not P2P markets, where premiums under capital controls are usually larger.
- **Fees are estimates.** Trading and withdrawal fees come from a table with defaults (0.35% and $0.50) where an exchange's figure is unknown.
- **Capital controls.** The label comes from a hand-kept table and is shown only where it is filled in.
- **Holder data is in beta** on CoinGecko's side, so holder counts and concentration can lag.
- **Bursts need history.** A theme's usual share needs a few hours of baseline, so a freshly started worker publishes no bursts at first.
- Only originals are routed for swaps. Copycat markets show the data, plus the reason they cannot be traded here.

## Admin panel

`/admin` signs in with `ADMIN_PASSWORD` (a web service variable) and shows worker health, Seismograph
activity, CoinGecko usage and receipts. It has two switches: **Street Rate on the site** hides Street Rate
from every page, nav and API route (they answer 404, and Today leads with the Seismograph), and **Street
Rate data collection** pauses the worker's Street Rate jobs to save credits. See `docs/ADMIN.md`.

## Deploy on Railway

Three services in one project: `web`, `worker` and `Postgres`. The live deploy was created this way and is deployed with the Railway CLI. Connecting the GitHub repo instead also works.

1. **New project → Deploy PostgreSQL.**
2. **New service → Empty service**, name it `web`. In **Settings**:
   - Build command: `pnpm install --frozen-lockfile && pnpm fonts:fetch && pnpm --filter ./apps/web build`
   - Start command: `pnpm --filter ./apps/web start`
   - Pre-deploy command: `pnpm db:migrate`
   - Health check path: `/api/health`
   - Networking → Generate domain.
3. **New service → Empty service**, name it `worker`:
   - Build command: `pnpm install --frozen-lockfile && pnpm --filter ./apps/worker build`
   - Start command: `pnpm --filter ./apps/worker start`
   - Restart policy: Always.
4. **Variables** (see the table above):
   - Both: `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`, `COINGECKO_API_KEY`, `SOLANA_RPC_URL`, `RECEIPTS_CLUSTER=devnet`, `DEVNET_RPC_URL`.
   - Web: also `JUPITER_API_KEY`, `PUBLIC_URL` (the generated domain) and `ATTESTOR_ADDRESS` (the public address `pnpm attestor:new` prints).
   - Worker: also `ATTESTOR_SECRET_KEY` (from `pnpm attestor:new`) and `CG_DAILY_CREDIT_CAP=22000`. The attestor address needs a little SOL on the receipt cluster (devnet: an airdrop).
5. **Deploy** from a checkout of `main`:

   ```bash
   railway login
   railway link            # pick the project
   railway up --service web --detach
   railway up --service worker --detach
   ```

6. **Check:** `https://<domain>/api/health` answers `ok`. The worker log shows the attestor address and "subscribed". Receipts appear on the home feed within minutes for rifts. Bursts appear once the baseline has built up.

**Going to mainnet receipts:** send the attestor address about 0.05 SOL, set `RECEIPTS_CLUSTER=mainnet-beta` on both services and redeploy.

---

[Data by CoinGecko API](https://www.coingecko.com/en/api). Faultline shows data and estimates. It isn't financial advice.
