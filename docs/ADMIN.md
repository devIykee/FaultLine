# Admin panel

`/admin` is a private page for running Faultline. It is not linked from the site and is marked `noindex`.

## Turning it on

Set `ADMIN_PASSWORD` on the **web** service (Railway → web → Variables), then redeploy. Use a long random
value, for example the output of `openssl rand -base64 24`. It is a secret: never put it in a
`NEXT_PUBLIC_` variable or commit it.

With no `ADMIN_PASSWORD`, `/admin` and `/admin/login` answer 404.

## Signing in

Open `https://<your site>/admin`. It sends you to `/admin/login`.

- A session lasts 12 hours. It is an `httpOnly`, `SameSite=Strict` cookie (`fl_admin`), signed with
  HMAC-SHA256 keyed on the password. Changing `ADMIN_PASSWORD` signs every session out.
- Five wrong tries from one address in 10 minutes lock that address out for the rest of the window (per web
  process).
- Changes go through Next.js server actions, which check the request's origin.
- "Sign out" deletes the cookie.

## What it shows

| Section | What is in it |
|---|---|
| Features | The switches below, and the last 10 changes with their times. |
| System health | Worker heartbeat age, the launch stream's state, when launches were last counted, the last Street Rate snapshot, open rifts, the credit slowdown factor, queue lengths, any job with an error, and every job's last success. |
| Seismograph | Launches in the last hour and 24 h, active bursts, bursts in 24 h and 7 days, the last burst, and the 10 latest bursts with links. |
| CoinGecko usage | Today's estimated credits, REST calls and stream messages, monthly calls left from `/key`, and the last 14 days. |
| Receipts | Totals, how many wait to be sent, how many failed, the signer's state, and the 10 latest receipts with links. |
| Configuration | Mode, public URL, receipt cluster, and whether `ATTESTOR_ADDRESS`, `COINGECKO_API_KEY` and `JUPITER_API_KEY` are set on the web service. It never shows a value. |

The figures are read when the page loads. Reload for fresh ones.

## Switches

Settings live in the database's `kv` table under the key `settings`; the change log is under `settings_log`.
No migration is needed. Both switches start **on**.

### Street Rate on the site

**Off** removes Street Rate from everything a visitor sees, on the next request:

- The Street Rate tab leaves the top nav and the phone tab bar, and the Globe setting leaves the menu.
- `/street-rate` and every page under it answer 404. So do `/api/street-rate`, `/api/street-rate/<fiat>`,
  `/api/street-rate/<fiat>/exchanges/<id>` and `/api/og/rift/<fiat>`.
- Today leads with the Seismograph: the headline counts bursts only, the hero is a burst, "Open rifts" and the
  globe card are gone, and "Bursts in the last 24 hours" takes their place.
- Track record drops its Street Rate card and rift receipt rows. About drops "How Street Rate works", the price
  gap research and the Street Rate limitations.
- Watchlist and Alerts hide Street Rate items and point their empty states at the Seismograph.
- The site description in search results no longer mentions price gaps.
- A rift receipt still opens at `/receipts/<id>` and still verifies, without its "See the rift" link: a
  published receipt stays checkable.

Nothing is deleted. Turning it back on restores everything.

### Street Rate data collection

**Off** pauses the worker's Street Rate jobs (global prices, FX, the Jupiter fee, exchange discovery and the
5-minute snapshots, which open and close rifts). The worker reads the switch at most every 30 seconds and
logs `street rate collection switched`. The Seismograph and receipts keep running. Use it to save CoinGecko
credits while Street Rate is hidden.

The two switches are separate. Hiding Street Rate while collection keeps running means the history has no gap
when it comes back.

## Code

| File | Role |
|---|---|
| `packages/db/src/settings.ts` | Read and write settings and the change log (shared by web and worker). |
| `apps/web/src/server/admin.ts` | Password check, session cookie, sign-in rate limit. |
| `apps/web/src/server/adminData.ts` | The figures on the page (reads only). |
| `apps/web/src/server/features.ts` | `streetRateVisible()` for pages and `streetRateGone()` for API routes. |
| `apps/web/src/app/admin/` | The page, the sign-in page and the server actions. |
| `apps/web/src/app/street-rate/layout.tsx` | The 404 for every Street Rate page. |
| `apps/worker/src/worker.ts` | The collection switch around the Street Rate jobs. |

Tests: `packages/db/src/settings.test.ts`, `apps/web/src/server/admin.test.ts` and `apps/web/e2e/admin.spec.ts`
(sign-in, a wrong password, the page's sections, and the switch end to end: nav, Today, 404s, Track record,
About, Watchlist and Alerts, then back on).
