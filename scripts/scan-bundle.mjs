#!/usr/bin/env node
// pnpm scan:bundle: fails if anything a browser can receive holds a secret's value.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { findings, secretValues } from './secrets-lib.mjs';

const next = 'apps/web/.next';
if (!existsSync(next)) {
  console.error('scan:bundle: apps/web/.next not found. Run the web build first.');
  process.exit(1);
}
const secrets = secretValues();
const files = [];
const walk = (dir, filter) => {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, filter);
    else if (filter(p)) files.push(p);
  }
};
walk(join(next, 'static'), () => true);
walk(join(next, 'server', 'app'), (p) => p.endsWith('.html') || p.endsWith('.rsc') || p.endsWith('.body'));
let bad = 0;
for (const f of files) {
  const buf = readFileSync(f);
  if (buf.includes(0)) continue;
  for (const h of findings(buf.toString('utf8'), secrets)) {
    if (!h.startsWith('value of')) continue;
    console.error(`  ${f}: ${h}`);
    bad++;
  }
}
console.log(`Checked ${files.length} browser-facing files against ${secrets.size} secret values.`);
if (bad) process.exit(1);
console.log('scan:bundle: clean');
