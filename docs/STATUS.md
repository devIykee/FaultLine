# Faultline build status

Last updated: 11 Dec 2026 (Lagos time).

## Iyke's to-dos

0. **Set `ADMIN_PASSWORD` on the web service** (a long random value; a secret) and redeploy both services. Then open `/admin`, sign in, and turn **Street Rate on the site** off if you want the Seismograph-only site now. Turn **Street Rate data collection** off too if you want to save CoinGecko credits. See `docs/ADMIN.md`.

1. **Deploy this commit:** `git pull`, then `railway up --service web --detach` and `railway up --service worker --detach`. It carries the Street Rate data fixes, the receipt verification fix and the new look.
2. **Add `ATTESTOR_ADDRESS=5gNQTnhzBiPJYMzCHfmeiTqLUXhpxtqDfJd9hYFkd5R3` to the web service** (public, not a secret). Without it, Verify checks the hash but not who signed.
3. **Delete the old GitHub branches** (`claude/vibrant-hopper-shi01z`, `claude/vibrant-shannon-gy0m5y`, `docs/build-prompt-and-design`). This session's proxy refused the delete.
4. **Run `pnpm worker:smoke` once on your machine** (needs `.env.local`). The live worker on Railway has run against the live APIs since 11 Dec, but the smoke script itself (B19 item 3) has not run.
5. **Fill in `packages/core/src/config/exchange-fees.ts` and `capital-controls.ts`** where you know better figures. Until then, Street Rate uses the default trading fee (0.35%) and $0.50 withdrawal, and no capital-controls label shows.
6. **Try a real swap with a browser wallet** (about 0.01 SOL on a burst original, or the USDT route). If the wallet fails to connect or sign, set `CSP_REPORT_ONLY=1` on the web service and tell me which wallet.
7. **Check the client address on Railway:** call `/api/receipts/<id>/verify` 21 times in a minute with different made-up `X-Forwarded-For` headers. The 21st should answer 429.
8. **Paste `https://web-production-d304b4d5.up.railway.app/burst/<a burst id>` into https://www.blinks.xyz/inspector** once a live burst exists, and note the result here.
9. **Mainnet receipts (optional):** send the attestor address about 0.05 SOL, set `RECEIPTS_CLUSTER=mainnet-beta` on both services, redeploy.
10. **Tue 15 Dec:** if the Next.js security release is out, ask for the upgrade, run the checks and redeploy.
11. **Record the demo** with `docs/DEMO.md` and **submit before 15 Dec 23:59 UTC** (16 Dec 00:59 Lagos) using `docs/SUBMISSION.md`. Make the repo public first.

## Changes from the brief

- **Focus is now the Seismograph** (Iyke, 11 Dec): Street Rate stays in the code but can be switched off from `/admin`. With it off, Today, the nav, Track record and About are Seismograph-only and every Street Rate page and API answers 404. The next work is the Seismograph and burst pages.

- The look is direction C (`design/direction-c/`), which replaced direction B on Iyke's request: Benji Taylor's "Family Values" and the Trackline dashboard as references. No pills, flat off-white canvas, hairline white cards, medium-weight Satoshi, and trays with in-place motion for short steps (swap review, alert set, results). The Satoshi licence does not allow the font files in a repository, so `pnpm fonts:fetch` downloads them into the gitignored `apps/web/public/fonts/` (the Railway build runs it).
- **3D globe (Street Rate and Today) is built on three.js core, not react-globe.gl.** Measured: react-globe.gl gzips to about 594 KB, because three-globe and three-render-objects pull in `three/webgpu` and `three/tsl`. With webgpu stubbed it was still 334 KB. The brief's budget is 250 KB. The custom build is 137 KB gzipped (three 84 KB + globe 53 KB). It uses H3 resolution-3 hex land, precomputed by `pnpm --filter web gen:globe` into `src/globe/cells.json`. It is loaded only when the box is on screen, the page is idle and the device passes the capability check. Its own camera lets plain wheel and vertical swipes scroll the page.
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

### Phase 5: deploy, live fixes and the redesign (11 Dec)
- **Deployed on Railway** (project `faultline`: `web`, `worker`, `Postgres`), deployed with `railway up`; steps in README "Deploy on Railway". `/api/health` on the live site: `{"web":"ok","sample":false,"worker":{"ok":true,"socket":"subscribed",...,"receipts":{"pending":0,"cluster":"devnet","enabled":true}}}`.
- **Fixed on the live run:**
  - The worker crashed and home returned 500 with `ERR_INVALID_ARG_TYPE`: raw SQL templates got a `Date`, which drizzle's postgres-js driver passes through unserialised. `serializeDates` in `packages/db/src/client.ts`; the worker test now also runs on real Postgres via `TEST_DATABASE_URL` (3/3 pass on Postgres 16).
  - A trailing newline in `ATTESTOR_SECRET_KEY` crashed the worker, and the error printed the key into the logs. The key now has whitespace and quotes trimmed, and the error never contains it. The key was rotated (new address `5gNQTnhz…d5R3`).
  - Street Rate showed India at +$7,130 net on $1,000 and EUR rifts on a 0.02% premium. Exchanges with impossible spreads (CoinDCX at −800%) or books thinner than a quarter of the trade now drop out, and with three or more exchanges in a currency, any more than 1% from their median is ignored (`maxSpreadPct`, `maxVenueDeviation`, `minVenuesForOutliers` in `streetRateConfig`; two new tests).
  - **Receipt verification answered `no_memo` for every live receipt.** The current Memo program logs `Memo (len 119)` and then the text on its own line, and the parser only knew the older one-line format. `memoFromLogs` now reads both (test uses the live log lines). Checked against devnet transaction `51Xm89iD…Viq`: the memo hash equals the stored payload hash.
  - Country names were missing for 21 currencies.
- **Redesign (on Iyke's request): a Medium-style reading layout,** still Satoshi. White canvas, underline section tabs, a one-line vitals row, a bold editorial headline. Home is one feed column with a sticky sidebar (latest burst, track record). Every feed item ends in a "Next step" box: the one action it invites, what to expect from it, one green button, and Watch. The journey bar is a slim five-part progress line that names the next step and links to it. Copycat rows on the burst page now link to their markets. Primary actions are green throughout.

## B19 definition of done

- [x] 1. `pnpm check` exits 0 (11 Dec, after the redesign: biome 171 files, `tsc -b`, 78 Vitest tests in 8 files, `next build`, `scan:bundle: clean`, `scan:secrets: clean`)
- [x] 2. `pnpm e2e` exits 0 with screenshots in `docs/screens/` (11 Dec, after the globe: 22 passed, 2.2 min; screenshots at 1440 and 390 in light and dark)
- [ ] 3. `pnpm worker:smoke` ran 10 minutes against the live APIs. Not run here (the keys live only in Railway); the deployed worker has run against the live APIs since 11 Dec (health above, 585 REST calls and 790 WebSocket messages on 11 Dec by 07:48 UTC) and devnet receipts confirm. To-do 4.
- [x] 4. B0 open questions answered in `docs/API-NOTES.md`
- [ ] 5. Pages exist and work on live data and in fixture mode. Every page answers 200 on the live site; rift and receipt pages show live data. A live burst has not been published yet (the theme baseline needs hours), so the burst and token market pages are checked in fixture mode only.
- [x] 6. Swap flow end to end in code (wallet signing untested without a browser wallet)
- [x] 7. Receipts for every published burst and rift, verifying against the stored payload (rift receipts confirmed on devnet; with the memo fix, the live memo for rift `06f32fd0…` carries hash `d5d2091a…`, equal to the stored payload's hash. The deployed verify route answers `match` after to-do 1)
- [x] 8. "Data by CoinGecko API" on every page with CoinGecko data (checked on every page by the first e2e test)
- [x] 9. No secrets in the repo or the client bundle (`scan:secrets` and `scan:secrets --history` clean over 40 commits, `scan:bundle` clean; `.env*` ignored except `.env.example`). This container has no `.env.local`, so the scans matched patterns, not the actual key values: run `pnpm scan:secrets --history` once on your machine before making the repo public
- [x] 10. README, DEMO, SUBMISSION written; Railway documented and deployed (`README.md`, `docs/DEMO.md`, `docs/SUBMISSION.md`)
- [x] 11. P1 items done: the Alert tab, route step 2, Blinks for bursts and share images (Phase 4). Not verified: the Blinks Inspector run, which needs a live burst (to-do 8)

## Known gaps
- Admin sign-in is one shared password with a per-process rate limit; there are no separate admin accounts.
- UX rebuild: Today, Street Rate list, country and exchange pages, Watchlist and Alerts are rebuilt. The Seismograph and burst pages, receipt (auto-verify), track record, about, 404 and error pages, the wallet modal, the empty, loading and error states pass, and the copy pass are not done yet.
- Globe: frame rate measured only in headless SwiftShader (about 39 fps, CPU rendering); no MacBook Air or Pixel 6a numbers. The coin-switch crossfade is untested, because the fixtures hold Tether data only. Lighthouse mobile on Today (3 runs each, container): Perf 88–90 with the globe vs 90–91 without; LCP 3.33–3.38 s vs 3.28–3.34 s; TBT 177–231 ms vs 139–167 ms; CLS 0; first-load JS 204 KB in both.
- `pnpm worker:smoke` has not run (to-do 4); a real wallet swap is untested (to-do 6).
- No live burst yet, so the burst journey is proven in fixture mode only.
- Street Rate fees are defaults where `exchange-fees.ts` has no figure.
