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
- The look is design/direction-c: no pills, hairline white cards, trays for short steps (Satoshi, fetched by pnpm fonts:fetch; the font files are never committed).
- Street Rate can be switched off at /admin (docs/ADMIN.md). Any new Street Rate link, card or route must check `streetRateVisible()` (pages) or `streetRateGone()` (API routes).

# Gotchas
- Tests and fixture mode use PGlite. The app itself needs DATABASE_URL.
- Send version-0 transactions. Jupiter /execute takes only /order transactions; Blinks use /build.
