import { generateKeyPairSync } from 'node:crypto';
import { getBase58Decoder } from '@solana/kit';
import { describe, expect, it } from 'vitest';
import { loadAttestor } from './receipts.js';

async function newSecret(): Promise<string> {
  const { privateKey } = generateKeyPairSync('ed25519');
  const jwk = privateKey.export({ format: 'jwk' });
  const bytes = new Uint8Array(64);
  bytes.set(Buffer.from(String(jwk.d), 'base64url'), 0);
  bytes.set(Buffer.from(String(jwk.x), 'base64url'), 32);
  return getBase58Decoder().decode(bytes);
}

describe('loadAttestor', () => {
  it('accepts a pasted value with a trailing newline, spaces or quotes', async () => {
    const secret = await newSecret();
    const a = await loadAttestor(secret);
    for (const v of [`${secret}\n`, `  ${secret} `, `"${secret}"`]) {
      expect((await loadAttestor(v)).address).toBe(a.address);
    }
  });

  it('never puts the value in its error', async () => {
    const bad = `${(await newSecret()).slice(0, 40)}0OIl`;
    const err = await loadAttestor(bad).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).not.toContain(bad.slice(0, 20));
    expect(JSON.stringify(err)).not.toContain(bad.slice(0, 20));
  });
});
