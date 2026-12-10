# Faultline build status

Last updated: 10 Dec 2026 (Lagos time).

## Iyke's to-dos

1. **Add the keys.** Copy `.env.example` to `.env.local` and fill in `COINGECKO_API_KEY`, `JUPITER_API_KEY`, `SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_RPC_URL` (the domain-restricted one) and `DATABASE_URL` (`faultline-dev`). Run `pnpm env:check`: it prints only which names are set. This build session had no keys, so everything live so far ran keyless against the public CoinGecko, GeckoTerminal and Jupiter endpoints.
2. **Run the live smoke test** once the keys are in: `pnpm worker:smoke` (10 minutes). It is what B19 item 3 needs, and it also measures the G4 credit cost per message (API-NOTES question 4).
3. **Create the receipt signer:** `pnpm attestor:new`. It writes `ATTESTOR_SECRET_KEY` into `.env.local` and prints only the public address. Devnet receipts get an airdrop automatically in the smoke test. Before mainnet, send the address about 0.05 SOL, copy the key into the worker's Railway variables and set `RECEIPTS_CLUSTER=mainnet-beta` there.
4. **Push and deploy the worker early (aim: Fri 11 Dec).** Run `pnpm scan:secrets --history`, push the branch to the private GitHub repo, then follow "Deploy on Railway" in README.md. The track record only counts data from when the worker starts. This session is not allowed to push.
5. **Fill in `packages/core/src/config/exchange-fees.ts` and `capital-controls.ts`** where you know better figures. Until then, Street Rate uses the default trading fee (0.35%) and $0.50 withdrawal from `streetRateConfig`, and no capital-controls label shows.
6. **Tue 15 Dec:** if the Next.js security release is out, ask for the upgrade, run the checks and redeploy.
7. **Record the demo** with `docs/DEMO.md` and **submit before 15 Dec 23:59 UTC** (16 Dec 00:59 Lagos) using `docs/SUBMISSION.md`.

## Changes from the brief

- The look is direction C (`design/direction-c/`), which replaced direction B on Iyke's request: Benji Taylor's "Family Values" and the Trackline dashboard as references. No pills, flat off-white canvas, hairline white cards, medium-weight Satoshi, and trays with in-place motion for short steps (swap review, alert set, results). The Satoshi licence does not allow the font files in a repository, so `pnpm fonts:fetch` downloads them into the gitignored `apps/web/public/fonts/` (the Railway build runs it).
- Jupiter `/execute` is called once with no re-send (see API-NOTES question 5).

## Phase notes

### Phase 0: done
- Monorepo, scripts, secret and bundle scans, pre-commit hook, Stop hook.
- API questions answered in `docs/API-NOTES.md`; fixtures recorded keyless into `fixtures/recorded/`.

### Phase 1: done except the live smoke run
- `packages/db` (Drizzle schema, migrations, PGlite for tests), `packages/coingecko` (REST with rate limiter, credit meter, G4 stream), `packages/solana` (Jupiter client, memo receipts, Blink transaction compiler), `apps/worker` (all B6 jobs).
- `apps/worker/src/worker.test.ts` runs the worker end to end on PGlite with a fake feed: a 37-token burst publishes with its receipt and markets, a graduation adds the new pool, the burst ends after the quiet period, and Street Rate opens a BRL rift.
- `pnpm worker:smoke` is written; it needs the keys (to-do 2).
- `pnpm attestor:new` tested in a scratch folder: writes the secret into `.env.local` without printing it and prints the public address; a second run leaves it alone.
- Railway config: `apps/web/railway.json`, `apps/worker/railway.json`.

### Phase 3: pages built, e2e and live run still to do
- Every B12 page exists and renders in fixture mode: home, Seismograph list, burst, token market, Street Rate list, rift, exchange market, track record, receipt, about, not found, and a setup notice when `DATABASE_URL` is missing. Every B11 API route exists except the Blinks (P1).
- The web app builds with webpack (`next build --webpack`). Turbopack can't resolve the workspace packages' `.js` import specifiers to their `.ts` sources.
- Swap flow in code: order, review tray, wallet signing (`modifyAndSignTransactions` or `signTransactions`), execute, result tray. A real Jupiter quote came back in fixture mode; signing needs a wallet in a browser.
- Receipt verify reads the memo from the chain; sample receipts answer "sample".
- Still to do: CSP with nonces, Playwright e2e with screenshots, OG images and Blinks (P1), a review of this phase by a subagent.

## B19 definition of done

- [ ] 1. `pnpm check` exits 0
- [ ] 2. `pnpm e2e` exits 0 with screenshots in `docs/screens/`
- [ ] 3. `pnpm worker:smoke` ran 10 minutes against the live APIs (needs keys: to-do 2)
- [x] 4. B0 open questions answered in `docs/API-NOTES.md`
- [ ] 5. Pages exist and work on live data and in fixture mode
- [x] 6. Swap flow end to end in code (wallet signing untested without a browser wallet)
- [ ] 7. Receipts for every published burst and rift, verifying against the stored payload
- [ ] 8. "Data by CoinGecko API" on every page with CoinGecko data
- [ ] 9. No secrets in the repo or the client bundle
- [ ] 10. README, DEMO, SUBMISSION written; Railway documented
- [ ] 11. P1 items done or listed with the reason

## Known gaps
- No live keys in this session (see to-do 1).
