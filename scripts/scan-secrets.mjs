#!/usr/bin/env node
// pnpm scan:secrets [--history]
// Fails if a tracked or staged file (or, with --history, any past commit) holds a secret.
import { execFileSync } from 'node:child_process';
import { findings, secretValues } from './secrets-lib.mjs';

const history = process.argv.includes('--history');
const secrets = secretValues();
const git = (args, opts = {}) => execFileSync('git', args, { maxBuffer: 1 << 30, ...opts });
let bad = 0;

const files = git(['ls-files', '-z', '--cached']).toString().split('\0').filter(Boolean);
for (const f of files) {
  let buf;
  try {
    buf = git(['show', `:${f}`]);
  } catch {
    continue; // deleted in the index
  }
  if (buf.includes(0)) continue; // binary
  const hits = findings(buf.toString('utf8'), secrets);
  for (const h of hits) {
    console.error(`  ${f}: ${h}`);
    bad++;
  }
}

if (history) {
  const commits = git(['rev-list', '--all']).toString().split('\n').filter(Boolean);
  for (const c of commits) {
    const patch = git(['show', '--no-color', '--format=', '-p', c]).toString('utf8');
    for (const h of findings(patch, secrets)) {
      console.error(`  commit ${c.slice(0, 10)}: ${h}`);
      bad++;
    }
  }
  console.log(`Checked ${commits.length} commits.`);
}

console.log(`Checked ${files.length} files against ${secrets.size} secret values and 2 patterns.`);
if (bad) {
  console.error(`scan:secrets found ${bad} problem(s). Nothing was printed from the matches.`);
  process.exit(1);
}
console.log('scan:secrets: clean');
