#!/usr/bin/env node
// pnpm fonts:fetch: downloads Satoshi from Fontshare into apps/web/public/fonts (gitignored).
// The ITF Free Font License allows self-hosting on our own site but not redistributing the files
// through a repository, so they are fetched at build time and never committed.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = 'apps/web/public/fonts';
const want = [
  'Satoshi-Variable.woff2',
  'Satoshi-Light.woff2',
  'Satoshi-Regular.woff2',
  'Satoshi-Medium.woff2',
  'Satoshi-Bold.woff2',
];
if (want.every((f) => existsSync(join(out, f)))) {
  console.log('fonts:fetch: Satoshi already present');
  process.exit(0);
}
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'satoshi-'));
try {
  const res = await fetch('https://api.fontshare.com/v2/fonts/download/satoshi');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const zip = join(tmp, 'satoshi.zip');
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  execFileSync('unzip', ['-q', '-o', zip, '-d', tmp]);
  const dir = join(tmp, 'Satoshi_Complete', 'Fonts', 'WEB', 'fonts');
  for (const f of want) copyFileSync(join(dir, f), join(out, f));
  console.log(`fonts:fetch: copied ${want.length} Satoshi files to ${out}`);
} catch (e) {
  // The site still renders with the system-ui fallback.
  console.warn(`fonts:fetch: could not download Satoshi (${e.message}). Falling back to system-ui.`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
