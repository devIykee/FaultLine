// Shared by scan-secrets and scan-bundle. Never prints a secret's value.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const SECRET_NAMES = [
  'COINGECKO_API_KEY',
  'JUPITER_API_KEY',
  'SOLANA_RPC_URL',
  'DATABASE_URL',
  'ATTESTOR_SECRET_KEY',
];

export function parseEnvFile(path) {
  const out = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}

/** Secret values from .env.local and the process environment, at least 8 characters long. */
export function secretValues(root = process.cwd()) {
  const env = { ...parseEnvFile(resolve(root, '.env.local')), ...parseEnvFile(resolve(root, '.env')) };
  const vals = new Map();
  for (const name of SECRET_NAMES) {
    for (const v of [env[name], process.env[name]]) {
      if (v && v.length >= 8) vals.set(v, name);
    }
  }
  return vals;
}

const BYTE_ARRAY = /\[\s*\d{1,3}(?:\s*,\s*\d{1,3}){63}\s*\]/;
const B58_NEAR_WORD =
  /(?:secret|private)[^\n]{0,60}?[1-9A-HJ-NP-Za-km-z]{64,100}|[1-9A-HJ-NP-Za-km-z]{64,100}[^\n]{0,60}?(?:secret|private)/i;

/** Returns the names of the rules a text breaks, never the matched text. */
export function findings(text, secrets) {
  const hits = [];
  for (const [value, name] of secrets) if (text.includes(value)) hits.push(`value of ${name}`);
  if (BYTE_ARRAY.test(text)) hits.push('a 64-number byte array (looks like a secret key)');
  if (B58_NEAR_WORD.test(text)) hits.push('a long base58 string next to "secret" or "private"');
  return hits;
}
