# Submission checklist

**Deadline: 15 Dec 2026, 23:59 UTC (16 Dec, 00:59 Lagos).** Results come out on 22 Dec, so keep the web service and the worker running on Railway until then.

## Form fields (check them against the real Superteam Earn form)

| Field | Answer |
|---|---|
| Project name | Faultline |
| Track | Analytics |
| Live URL | https://web-production-d304b4d5.up.railway.app |
| Public repo | https://github.com/devIykee/FaultLine (make it public first) |
| Demo video | *(link after recording with `docs/DEMO.md`)* |
| Short description | Faultline finds fault lines in crypto markets. Seismograph watches every new Solana token launch and flags launch bursts, with the original picked out from its copycats. Street Rate prices USDT, USDC, BTC and SOL in local money across countries and flags price rifts with the net after costs. Each signal leads to one next step (swap through Jupiter, watch or alert), and every signal and its scoring rules are recorded on Solana before the outcome. |
| How it uses the CoinGecko API | On-chain WebSocket for every new Solana pool; on-chain pools, pool OHLCV, token info and holders for burst markets; GeckoTerminal trending and `/search/trending` for lead time; exchange tickers in local currencies and `/exchange_rates` for Street Rate; `/simple/price`; `/key` for the credit meter. |
| How it uses Solana | Memo receipts for every published burst and rift (SHA-256 of the payload with its scoring rules), verifiable from the receipt page; swaps through Jupiter (version-0 transactions); Blinks for bursts (`/actions.json`). |

## Before making the repo public

- [ ] `pnpm scan:secrets` is clean.
- [ ] `pnpm scan:secrets --history` is clean.
- [ ] `git ls-files | grep -i '\.env'` shows only `.env.example`.
- [ ] The README ends with the "Data by CoinGecko API" credit line.
- [ ] `pnpm check` and `pnpm e2e` pass on `main`.
- [ ] `/api/health` on the live site answers `ok`, and the worker log shows recent activity.
- [ ] The old branches on GitHub are deleted (only `main` is left).

## Optional before submitting

- [ ] Receipts on mainnet: send the attestor address about 0.05 SOL, set `RECEIPTS_CLUSTER=mainnet-beta` on both services, redeploy.
- [ ] Paste `https://<site>/burst/<a burst id>` into https://www.blinks.xyz/inspector and note the result in `docs/STATUS.md`.
- [ ] If the Next.js security release is out on 15 Dec, upgrade, run the checks and redeploy.
