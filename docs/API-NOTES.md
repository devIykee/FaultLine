# API notes

What was confirmed against the live APIs and their docs on 10 Dec 2026, and where the live API
differs from the build brief. Where they differ, the code follows the live API.

How each fact was checked:
- **docs**: the CoinGecko docs (`docs.coingecko.com/*.md`) or Jupiter docs (`developers.jup.ag/docs/*.md`)
- **keyless**: a live call to CoinGecko's keyless API (`api.coingecko.com`), GeckoTerminal's public API
  (`api.geckoterminal.com/api/v2`, same onchain response shapes as the Pro `/onchain/...` paths) or
  Jupiter's keyless tier (0.5 requests a second)
- **pending key**: needs the Analyst key in `.env.local`; answered by `pnpm worker:smoke`

The recorded responses are in `fixtures/recorded/` (no keys were used to fetch them).

## Open questions from B0

1. **Does `exchange_ids` on `/coins/{id}/tickers` take several comma-separated IDs?** Yes (keyless):
   `exchange_ids=binance,bybit_spot` returned 77 Binance and 23 Bybit tickers in one page. The docs only
   say "Exchange ID". The worker batches exchanges per coin this way, at most 10 IDs per call, and
   falls back to one call per exchange if a batched call returns nothing.
2. **Does `/coins/{id}/tickers` include pairs where the coin is the target?** Yes (keyless): the
   `tether` tickers are mostly `BTC/USDT`, `ETH/USDT` etc. Street Rate keeps only tickers whose
   `base` is the coin's own symbol and whose `target` is a fiat code.
3. **Which reference rate does `converted_last.usd` use on fiat pairs?** It matches
   `last / (rates[fiat] / rates.usd)` from `/exchange_rates` to within 0.02–0.08% (keyless, USDT
   against BRL, KRW and EUR). The gap is rounding: `converted_last.usd` comes back rounded to about
   three decimals (`1.005`, `1.023`), which is too coarse for premiums of a few tenths of a percent.
   **Change from the brief:** the local dollar price is `last / fx_ref` when `/exchange_rates` has the
   currency, and `converted_last.usd` only when it doesn't. Both are stored, and a difference over
   0.2% is logged.
   `/exchange_rates` has no `VES` (only the old `VEF`), so Venezuela falls back to `converted_last.usd`.
4. **What does a G4 message cost?** Docs: 0.1 credit per message returned, on all six channels.
   Measuring `/key` before and after a 10-minute run is **pending key** (`pnpm worker:smoke` prints it).
5. **Jupiter `/order` and `/execute` fields.** Docs and a keyless call:
   - `/order` returns `transaction` (base64; `null` without `taker`; `""` when it priced but could not
     build, with `errorCode` and `errorMessage`), `requestId`, `inAmount`, `outAmount`,
     `otherAmountThreshold`, `router` (`metis`, `jupiterz`, `dflow`, `okx`), `mode`, `feeBps`,
     `feeMint`, `platformFee`, `priceImpactPct` (a string fraction), `priceImpact` (a number in
     percent), `routePlan[].swapInfo.label` (for example `Pump.fun`), `slippageBps`, `gasless`,
     `transactionVersion`, `swapUsdValue`.
   - `/execute` takes `{ signedTransaction, requestId }` and returns `status` (`Success` or `Failed`),
     `code` (0 or a negative error code), `signature`, `totalInputAmount`, `totalOutputAmount`,
     `inputAmountResult`, `outputAmountResult`, `error`.
   - Re-sending the same pair: the V2 docs say `/execute` does the confirmation polling itself and
     don't document re-sending as safe. **Change from the brief:** the server calls `/execute` once
     and waits for its answer (with a 60-second timeout); it does not re-send. On a timeout the user
     sees the signature (if any) and a Solscan link.
6. **Signing a pre-built transaction with the connected wallet.** `useConnectedWallet(client)`
   from `@solana/kit-plugin-wallet/react` returns `{ account, signer, supportedTransactionVersions,
   wallet }`. `signer` is a Kit `TransactionSigner`. The app decodes the base64 with
   `getTransactionDecoder()`, calls `signer.modifyAndSignTransactions([tx])` when the signer has it,
   otherwise `signer.signTransactions([tx])` and merges the returned signatures, then encodes with
   `getBase64EncodedWireTransaction`. The other hooks are `useWallets`, `useConnect`
   (`.dispatch(wallet)`), `useDisconnect`, `useWalletStatus` and `useIsWalletReady`, each taking the
   client.
7. **Does `@solana/actions` pull in `@solana/web3.js` 1.x?** Yes: `@solana/actions@1.6.6` depends on
   `@solana/web3.js ^1.61.0`. Faultline uses only the `@solana/actions-spec` types and writes the
   Actions headers itself.
8. **Can Jupiter route a token still on a Pump.fun bonding curve?** Yes (keyless): a 0.01 SOL quote
   for a minutes-old Pump.fun token came back with `routePlan[0].swapInfo.label = "Pump.fun"`,
   `feeBps: 10`.
9. **Is `pa` the pool the token trades in, and do pool endpoints cover bonding-curve pools?** Docs:
   on `launchpad_new` and `dex_new`, `pa` is the token's first pool (the launchpad pool for
   launchpad tokens). On `launchpad_graduated`, `pa` is the destination pool (or `null` if not yet
   known) and `fpa` is the launchpad pool it left. Keyless: `pools/multi` and minute OHLCV returned
   data for Pump.fun bonding-curve pools under a minute old (dex id `pump-fun`).
   Second-level OHLCV needs a paid plan (the public API answered 401), so it is **pending key**.

## Other differences from the brief

- **`mint_authority` and `freeze_authority` are the strings `"yes"` or `"no"`**, not an address or
  null (keyless, token info). The safety checks treat `"no"`, `null` and empty as "none".
- **`is_honeypot`** comes back as `"unknown"` for fresh tokens, as the brief expected.
- **`developer_holding_percentage`** is a string (`"0.0"`); parsed as a number.
- **`holders.count` and `holders.distribution_percentage` are `null`** for brand-new tokens.
- **Token info has no `launchpad_details`** in the response we got. `tokens/multi` and `pools/multi`
  both do: `{ graduation_percentage, completed, completed_at, migrated_destination_pool_address }`.
  `graduation_percentage` is in percent (0.44 means 0.44%) and can dip just below zero (−0.1 was
  seen), so it is clamped to 0–100. The bonding-curve progress and graduation outcome come from
  `tokens/multi`.
- **Pool `transactions` windows** also carry `unique_traders` beside `buys`, `sells`, `buyers` and
  `sellers`.
- **Pools also have `launchpad_details`, `market_cap_usd`, `pool_created_at` and
  `pool_fee_percentage`.** The DEX id is in `relationships.dex.data.id` (for example `pump-fun`).
- **WebSocket.** Connecting returns `{"code":3000,"message":"Connection established"}` and then
  `{"type":"welcome"}`; `set_filter` answers `{"code":2000,...}`. Output keys can come in any order.
  The key can go in the `x-cg-pro-api-key` header, which the worker uses so the key stays out of URLs.
- **`/exchange_rates`** lists 97 codes with `type` `fiat`, `crypto` or `commodity`; rates are per BTC.

## Mints

- Wrapped SOL: `So11111111111111111111111111111111111111112`
- USDC: `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
- USDT: `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` (well known; confirm with the Solana MCP when the
  key-holding session runs, and before mainnet swaps)
