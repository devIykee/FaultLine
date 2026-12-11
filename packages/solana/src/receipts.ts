/** Writes memo receipts with the attestor key and verifies them from the chain. Worker-only for writing. */

import { hashPayload, memoFromLogs, parseMemo } from '@faultline/core';
import {
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase58Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  type KeyPairSigner,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  signature as toSignature,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';

export async function loadAttestor(base58Secret: string): Promise<KeyPairSigner> {
  // Pasted values often carry spaces, newlines or quotes. Errors from the decoder include the input,
  // so they are replaced with one that names the problem but never the secret.
  const s = base58Secret.trim().replace(/^["']|["']$/g, '');
  try {
    return await createKeyPairSignerFromBytes(getBase58Encoder().encode(s));
  } catch {
    throw new Error(
      `ATTESTOR_SECRET_KEY is not a valid base58 64-byte secret key (length ${s.length}). Check the value; it is not printed here.`,
    );
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sends a version-0 memo transaction and waits for confirmation by polling. */
/** Status of a signature already sent: confirmed (with slot), failed, or unknown (not seen or still pending). */
export async function signatureStatus(
  rpcUrl: string,
  sig: string,
): Promise<{ state: 'confirmed'; slot: number } | { state: 'failed' | 'unknown' }> {
  const rpc = createSolanaRpc(rpcUrl);
  const { value } = await rpc
    .getSignatureStatuses([toSignature(sig)], { searchTransactionHistory: true })
    .send();
  const st = value[0];
  if (!st) return { state: 'unknown' };
  if (st.err) return { state: 'failed' };
  if (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')
    return { state: 'confirmed', slot: Number(st.slot) };
  return { state: 'unknown' };
}

export async function sendMemo(
  rpcUrl: string,
  signer: KeyPairSigner,
  memo: string,
  timeoutMs = 90_000,
  onSigned?: (signature: string) => Promise<void>,
): Promise<{ signature: string; slot: number }> {
  const rpc = createSolanaRpc(rpcUrl);
  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo }), m),
  );
  const tx = await signTransactionMessageWithSigners(msg);
  const sig = getSignatureFromTransaction(tx);
  const wire = getBase64EncodedWireTransaction(tx);
  // Store the signature before sending, so a crash or timeout can't lead to a second memo for the same receipt.
  if (onSigned) await onSigned(sig);
  const deadline = Date.now() + timeoutMs;
  let lastSend = 0;
  while (Date.now() < deadline) {
    if (Date.now() - lastSend > 5000) {
      await rpc
        .sendTransaction(wire, {
          encoding: 'base64',
          skipPreflight: false,
          maxRetries: 0n,
          preflightCommitment: 'confirmed',
        })
        .send()
        .catch(() => {});
      lastSend = Date.now();
    }
    const { value } = await rpc.getSignatureStatuses([sig]).send();
    const st = value[0];
    if (st?.err) throw new Error(`Memo transaction failed: ${JSON.stringify(st.err)}`);
    if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized'))
      return { signature: sig, slot: Number(st.slot) };
    const { value: height } = { value: await rpc.getBlockHeight({ commitment: 'confirmed' }).send() };
    if (height > blockhash.lastValidBlockHeight) throw new Error('Memo transaction expired before it landed');
    await sleep(1500);
  }
  throw new Error('Timed out waiting for the memo to confirm');
}

export interface VerifyResult {
  status: 'match' | 'mismatch' | 'not_found' | 'no_memo';
  onChainMemo: string | null;
  expectedHash: string;
  onChainHash: string | null;
  slot: number | null;
  blockTime: number | null;
}

export async function verifyReceipt(
  rpcUrl: string,
  sig: string,
  payload: unknown,
  expect?: { kind: string; id: string; signer?: string },
): Promise<VerifyResult> {
  const rpc = createSolanaRpc(rpcUrl);
  const expectedHash = hashPayload(payload);
  const tx = await rpc
    .getTransaction(toSignature(sig), {
      encoding: 'json',
      maxSupportedTransactionVersion: 0,
      commitment: 'confirmed',
    })
    .send();
  if (!tx)
    return {
      status: 'not_found',
      onChainMemo: null,
      expectedHash,
      onChainHash: null,
      slot: null,
      blockTime: null,
    };
  const memo = memoFromLogs(tx.meta?.logMessages ?? []);
  const parsed = memo ? parseMemo(memo) : null;
  return {
    status: !memo
      ? 'no_memo'
      : parsed?.hash === expectedHash &&
          (!expect || (parsed.kind === expect.kind && parsed.id === expect.id)) &&
          signerOk(tx, expect?.signer)
        ? 'match'
        : 'mismatch',
    onChainMemo: memo,
    expectedHash,
    onChainHash: parsed?.hash ?? null,
    slot: Number(tx.slot),
    blockTime: tx.blockTime != null ? Number(tx.blockTime) : null,
  };
}

/** The fee payer (first account key) must be the attestor when one is given. */
function signerOk(
  tx: { transaction: { message: { accountKeys: readonly string[] } } },
  signer?: string,
): boolean {
  if (!signer) return true;
  return tx.transaction.message.accountKeys[0] === signer;
}
