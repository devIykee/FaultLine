# Faultline build status

Last updated: 11 Dec 2026 (Lagos time).

## Iyke's to-dos

1. **Add the keys.** Copy `.env.example` to `.env.local` and fill in `COINGECKO_API_KEY`, `JUPITER_API_KEY`, `SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_RPC_URL` (the domain-restricted one) and `DATABASE_URL` (`faultline-dev`). Run `pnpm env:check`: it prints only which names are set. This build session had no keys, so everything live so far ran keyless against the public CoinGecko, GeckoTerminal and Jupiter endpoints.
2. **Run the live smoke test** once the keys are in: `pnpm worker:smoke` (10 minutes). It is what B19 item 3 needs, and it also measures the G4 credit cost per message (API-NOTES question 4).
3. **Create the receipt signer:** `pnpm attestor:new`. It writes `ATTESTOR_SECRET_KEY` into `.env.local` and prints only the public address. Devnet receipts get an airdrop automatically in the smoke test. Before mainnet, send the address about 0.05 SOL, copy the key into the worker's Railway variables and set `RECEIPTS_CLUSTER=mainnet-beta` there.
4. **Push and deploy the worker early (aim: Fri 11 Dec).** Run `pnpm scan:secrets --history`, push the branch to the private GitHub repo, then follow "Deploy on Railway" in README.md. The track record only counts data from when the worker starts. This session is not allowed to push.
5. **Fill in `packages/core/src/config/exchange-fees.ts` and `capital-controls.ts`** where you know better figures. Until then, Street Rate uses the default trading fee (0.35%) and $0.50 withdrawal from `streetRateConfig`, and no capital-controls label shows.
6. **Try a real swap with a browser wallet** (about 0.01 SOL to USDC on the USDT route, or the original on a burst market). The site now sends a strict Content-Security-Policy. If Phantom or another wallet fails to connect or sign, set `CSP_REPORT_ONLY=1` in the web service's Railway variables and tell me which wallet.
7. **Check the client address on Railway.** Rate limits trust the last `X-Forwarded-For` entry, which Railway's proxy adds. After deploying, call `/api/receipts/<any receipt id>/verify` 21 times in a minute, each with a different made-up `X-Forwarded-For` header. The 21st should answer 429.
8. **To run `pnpm e2e` on your own machine,** run `pnpm --filter ./apps/web exec playwright install chromium` once. This container used its preinstalled Chromium through `PW_CHROMIUM`.
9. **Set `PUBLIC_URL`** on the web service to its public origin, then paste `https://<site>/burst/<a burst id>` into https://www.blinks.xyz/inspector and note the result here.
10. **Tue 15 Dec:** if the Next.js security release is out, ask for the upgrade, run the checks and redeploy.
11. **Record the demo** with `docs/DEMO.md` and **submit before 15 Dec 23:59 UTC** (16 Dec 00:59 Lagos) using `docs/SUBMISSION.md`.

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

### Phase 3: done in fixture mode; live run waits for the keys
- Every B12 page exists and renders in fixture mode: home, Seismograph list, burst, token market, Street Rate list, rift, exchange market, track record, receipt, about, not found, and a setup notice when `DATABASE_URL` is missing. Every B11 API route exists except the Blinks (P1).
- The web app builds with webpack (`next build --webpack`). Turbopack can't resolve the workspace packages' `.js` import specifiers to their `.ts` sources.
- Swap flow in code: order, review tray, wallet signing, execute, result tray. A real Jupiter quote came back in fixture mode; signing needs a wallet in a browser (to-do 6).
- Security headers: `apps/web/src/proxy.ts` sends a Content-Security-Policy with a fresh nonce per request. Next.js puts the nonce on its scripts. `connect-src` is the site plus the public RPC host, and `style-src` allows inline style attributes, which the charts use for their sizes. `CSP_REPORT_ONLY=1` switches it to Report-Only. The e2e run shows no CSP violations.
- `pnpm e2e` (`apps/web/e2e/app.spec.ts`) covers the B15 list and writes `docs/screens/`.
- A subagent reviewed the phase. Fixed:
  - a swap in flight losing its result when another tab opened;
  - spoofable client IP in rate limits, and an unbounded bucket map;
  - swap and execute sharing a bucket;
  - the Trade tab on copycat markets, which always failed (it now explains that only originals are routed, with the B3 graduation figures);
  - safety rules enforced only in the browser (now also in `/api/swap/order`);
  - output decimals guessed as 6 (now read from the mint);
  - web cost breakdowns ignoring the measured Jupiter fee (the worker now stores it in `kv`);
  - alerts firing at once when a value was already past the line, missing a closed rift, or dropping alerts set during a check;
  - "$0.00" nets on home rift cards;
  - day counts that differed between pages;
  - malformed ids returning 500;
  - unlimited live-stream connections;
  - map links that were tabbable inside an image;
  - focus lost on disabled buttons, closed trays and the wallet menu;
  - missing Home and End keys on the tabs.
  Not changed: the ▾/▴ sort indicators in the rate table are glyphs next to a header, not arrows in copy.
- Visual check: `design/screens/` holds the earlier mockups. Direction C replaced their style on Iyke's request, so the comparison is about layout: same sections in the same order on every page. At 390 px, two clipped elements were found and fixed: the header figures (now two columns) and the scoring table (now one block per check).

### Phase 4: P1 items
- Blinks for bursts:
  - `/actions.json` maps `/burst/*` and `/seismograph/*` to `/api/actions/burst/*`, and `/burst/{id}` redirects to the burst page.
  - The Action's GET returns the 0.1, 0.5 and 1 SOL buttons and a custom amount (up to 5 SOL), and is disabled when the safety rules block the original.
  - POST calls Jupiter `/build` with the account as taker and compiles a version-0 transaction.
  - Every Action route sends the spec's CORS headers plus `X-Action-Version` and `X-Blockchain-Ids`.
  - A live `/build` for 0.01 SOL to USDC compiled to a 1,092-byte version-0 transaction with the taker as fee payer and 4 lookup tables. The sample tokens aren't real mints, so in fixture mode POST answers "Jupiter found no route right now."
  - The Blinks Inspector needs a public URL: listed for Iyke (to-do 9).
- Share images: `/api/og/burst/{id}` and `/api/og/rift/{fiat}` (1200 x 630, `?square=1` for the 600 x 600 Blink icon). The burst and rift pages use them for link previews. They use the default font, because `next/og` can't read Satoshi's woff2 files. `PUBLIC_URL` sets the absolute origin.
- The Alert tab and route step 2 are done (Phase 3).
- `pnpm e2e` now also checks the Blink routes and share images: 10 passed.

## B19 definition of done

- [x] 1. `pnpm check` exits 0 (11 Dec: biome, `tsc -b`, 65 Vitest tests, `next build`, `scan:bundle: clean`, `scan:secrets: clean`)
- [x] 2. `pnpm e2e` exits 0 with screenshots in `docs/screens/` (11 Dec: 10 passed, 37.6 s)
- [ ] 3. `pnpm worker:smoke` ran 10 minutes against the live APIs (needs keys: to-do 2)
- [x] 4. B0 open questions answered in `docs/API-NOTES.md`
- [ ] 5. Pages exist and work on live data and in fixture mode
- [x] 6. Swap flow end to end in code (wallet signing untested without a browser wallet)
- [ ] 7. Receipts for every published burst and rift, verifying against the stored payload
- [x] 8. "Data by CoinGecko API" on every page with CoinGecko data (checked on every page by the first e2e test)
- [x] 9. No secrets in the repo or the client bundle (`scan:secrets` and `scan:bundle` clean; `.env*` ignored except `.env.example`; history scan is to-do 4)
- [ ] 10. README, DEMO, SUBMISSION written; Railway documented
- [ ] 11. P1 items done or listed with the reason

## Known gaps
- No live keys in this session (see to-do 1).
