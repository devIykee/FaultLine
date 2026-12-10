/** Compiles a Jupiter /build response into an unsigned version-0 transaction for a Blink. */
import {
  AccountRole,
  type Address,
  type AddressesByLookupTableAddress,
  address,
  appendTransactionMessageInstructions,
  type Blockhash,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createTransactionMessage,
  getBase58Decoder,
  getBase64Decoder,
  getBase64Encoder,
  getTransactionEncoder,
  type Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import type { BuildResponse, JupIx } from './jupiter.js';

function toIx(i: JupIx): Instruction {
  return {
    programAddress: address(i.programId),
    accounts: i.accounts.map((a) => ({
      address: address(a.pubkey),
      role: a.isSigner
        ? a.isWritable
          ? AccountRole.WRITABLE_SIGNER
          : AccountRole.READONLY_SIGNER
        : a.isWritable
          ? AccountRole.WRITABLE
          : AccountRole.READONLY,
    })),
    data: new Uint8Array(getBase64Encoder().encode(i.data)),
  };
}

export function compileBuild(b: BuildResponse, payer: string): string {
  const ixs = [
    ...b.computeBudgetInstructions,
    ...b.setupInstructions,
    b.swapInstruction,
    ...(b.cleanupInstruction ? [b.cleanupInstruction] : []),
    ...b.otherInstructions,
  ].map(toIx);
  const bh = b.blockhashWithMetadata.blockhash;
  const blockhash = (
    typeof bh === 'string' ? bh : getBase58Decoder().decode(new Uint8Array(bh))
  ) as Blockhash;
  const lookups: AddressesByLookupTableAddress = {};
  for (const [k, v] of Object.entries(b.addressesByLookupTableAddress ?? {}))
    lookups[k as Address] = v.map((x) => address(x));
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(payer), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash, lastValidBlockHeight: BigInt(b.blockhashWithMetadata.lastValidBlockHeight) },
        m,
      ),
    (m) => appendTransactionMessageInstructions(ixs, m),
    (m) => compressTransactionMessageUsingAddressLookupTables(m, lookups),
  );
  const tx = compileTransaction(msg);
  const bytes = getTransactionEncoder().encode(tx);
  return getBase64Decoder().decode(bytes);
}
