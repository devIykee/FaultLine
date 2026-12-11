# Demo script (3 minutes)

## Before you record

- Open in tabs:
  1. Home: https://web-production-d304b4d5.up.railway.app
  2. A burst page from the home feed (pick the biggest magnitude from the last hours)
  3. A rift page from the home feed or the map (one with a positive net on $1,000)
  4. `/track-record`
  5. A receipt page (click any "Recorded on Solana" line)
- A browser wallet (Phantom or Solflare) with about 0.02 SOL, if you want to show a real swap. Otherwise show "Add to watchlist".
- Zoom the browser to 110%, hide bookmarks, close other notifications.
- **If the live feed is quiet** (no burst in the last 6 hours): run the web app locally in fixture mode and record that instead. The "Sample data" badge stays on screen, and say once that it is sample data.

  ```bash
  pnpm fonts:fetch
  FIXTURE_MODE=1 pnpm --filter ./apps/web dev
  ```

## Script

### 1. Hook (15 s)
> About 69% of Pump.fun tokens stop trading on launch day. When a joke goes viral, dozens of copies launch within minutes, and the original reaches a DEX 9.2% of the time against 0.86% for the copies. Faultline finds the original while the burst is happening.

Show: the home page, scrolled to the top.

### 2. Discover (20 s)
> The home page says what is unusual right now, in one sentence. Under it, "Worth a look": each item says what happened, the one next step, and what to expect if you take it.

Show: the headline sentence, then hover over the first feed item's "Next step" box. Point at the journey line: step 1 of 5.

### 3. One burst, end to end (60 s)
- **Investigate (15 s).** Click "See the burst". Magnitude, how many tokens, how many creators, time to detect. Point at "Recorded on Solana at …": the detection was written on-chain, before it trended.
- **Connect (15 s).** "Where it trades": the original against every copy since Faultline spotted it. The original is up and the copies are down on average.
- **Evaluate (15 s).** Click "Open the … market". Price since launch, safety checks (honeypot, freeze, mint, holder concentration), bonding curve progress, and how this call will be scored, with deadlines.
- **Act (15 s).** In "What you can do": enter 0.01 SOL, press "Review swap", show the Jupiter quote in the review tray. Sign if you have a wallet open. If not, switch to "Watch" and press "Add to watchlist", then show it pinned on the home feed.

### 4. One rift (40 s)
- Back to home, scroll to the Street Rate map. Click a red country.
- The rift: the premium, how long it has been open, the last 24 hours against the cost line.
- "Where it trades": each exchange with its spread, depth and net on $1,000. Faultline drops exchanges with impossible spreads or thin books.
- Click the best exchange: the cost of each step, and the route from Solana. Point at the capital-controls label where there is one, and the warning that part of the gap may not be yours to take.

### 5. Track record (30 s)
> Every call is scored against rules fixed on Solana before the outcome.

Show: `/track-record`. Read one row out loud with its `n` and margin of error. Then open a receipt and press "Verify": the memo on Solana matches the hash of the stored payload.

### 6. Close (15 s)
> Two apps, one journey, every signal provable on Solana. Data by CoinGecko API: on-chain new pools over WebSocket, pools, trending and exchange tickers.

Show: the footer with "Data by CoinGecko API".
