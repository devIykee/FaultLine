// pnpm attestor:new: creates the receipt signer. Appends the secret to .env.local without printing it,
// and prints only the public address. Does nothing if ATTESTOR_SECRET_KEY is already set.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createKeyPairSignerFromBytes, getBase58Decoder, getBase58Encoder } from '@solana/kit';
import { parseEnvFile } from './secrets-lib.mjs';

const path = '.env.local';
const env = parseEnvFile(path);
if (env.ATTESTOR_SECRET_KEY) {
  const s = await createKeyPairSignerFromBytes(getBase58Encoder().encode(env.ATTESTOR_SECRET_KEY));
  console.log(`ATTESTOR_SECRET_KEY is already set. Public address: ${s.address}`);
  process.exit(0);
}
const kp = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
const seed = pkcs8.slice(-32);
const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
const bytes = new Uint8Array(64);
bytes.set(seed, 0);
bytes.set(pub, 32);
const signer = await createKeyPairSignerFromBytes(bytes);
const secret = getBase58Decoder().decode(bytes);
const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
const hasEmpty = /^ATTESTOR_SECRET_KEY=\s*$/m.test(text);
if (hasEmpty) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(path, text.replace(/^ATTESTOR_SECRET_KEY=\s*$/m, `ATTESTOR_SECRET_KEY=${secret}`));
} else {
  appendFileSync(path, `${text.endsWith('\n') || !text ? '' : '\n'}ATTESTOR_SECRET_KEY=${secret}\n`);
}
console.log(`Created the receipt signer and saved its secret to ${path}.`);
console.log(`Public address: ${signer.address}`);
console.log('Send it about 0.05 SOL on mainnet before switching RECEIPTS_CLUSTER to mainnet-beta.');
