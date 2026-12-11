import 'server-only';

/** Server-side settings. Secrets are read here and never passed to client components. */
export const env = {
  fixture: process.env.FIXTURE_MODE === '1',
  databaseUrl: process.env.DATABASE_URL || undefined,
  coingeckoKey: process.env.COINGECKO_API_KEY || undefined,
  jupiterKey: process.env.JUPITER_API_KEY || undefined,
  receiptsCluster: (process.env.RECEIPTS_CLUSTER === 'mainnet-beta' ? 'mainnet-beta' : 'devnet') as
    | 'devnet'
    | 'mainnet-beta',
  mainnetRpc: process.env.SOLANA_RPC_URL || undefined,
  devnetRpc: process.env.DEVNET_RPC_URL || 'https://api.devnet.solana.com',
  attestorAddress: process.env.ATTESTOR_ADDRESS || undefined,
  /** The site's public origin, for absolute links in share images and Blinks. */
  publicUrl: (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, ''),
};

export const receiptRpc = () => (env.receiptsCluster === 'devnet' ? env.devnetRpc : (env.mainnetRpc ?? ''));
