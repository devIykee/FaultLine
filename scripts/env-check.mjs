#!/usr/bin/env node
// pnpm env:check: prints which variables are set. Never prints values.
import { parseEnvFile } from './secrets-lib.mjs';

const env = { ...parseEnvFile('.env.local'), ...process.env };
const required = [
  'COINGECKO_API_KEY',
  'JUPITER_API_KEY',
  'SOLANA_RPC_URL',
  'DATABASE_URL',
  'RECEIPTS_CLUSTER',
  'DEVNET_RPC_URL',
  'NEXT_PUBLIC_SOLANA_RPC_URL',
];
const optional = ['ATTESTOR_SECRET_KEY', 'FIXTURE_MODE', 'CG_DAILY_CREDIT_CAP'];
let missing = 0;
for (const n of required) {
  const ok = Boolean(env[n]);
  if (!ok) missing++;
  console.log(`${ok ? 'set    ' : 'missing'}  ${n}`);
}
for (const n of optional) console.log(`${env[n] ? 'set    ' : 'unset  '}  ${n} (optional)`);
process.exit(missing ? 1 : 0);
