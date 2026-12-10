export const MINTS = {
  SOL: 'So11111111111111111111111111111111111111112',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
} as const;

export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

/** The Solana mint for each Street Rate coin that can be routed over Solana. BTC has none. */
export const ROUTE_MINT: Record<string, string | undefined> = {
  tether: MINTS.USDT,
  'usd-coin': MINTS.USDC,
  solana: MINTS.SOL,
};

export const DECIMALS: Record<string, number> = { [MINTS.SOL]: 9, [MINTS.USDC]: 6, [MINTS.USDT]: 6 };

export function explorerTx(sig: string, cluster: string): string {
  return `https://solscan.io/tx/${sig}${cluster === 'devnet' ? '?cluster=devnet' : ''}`;
}
