import type { CoinGecko } from '@faultline/coingecko';
import type { Db } from '@faultline/db';
import type { Jupiter } from '@faultline/solana';
import type { Logger } from 'pino';

export interface Ctx {
  db: Db;
  cg: CoinGecko;
  jup: Jupiter | null;
  log: Logger;
  now: () => number;
  /** Polling slowdown from the credit meter; 1 means normal speed. */
  slowdown: { factor: number; reasons: string[] };
  receipts: { cluster: 'devnet' | 'mainnet-beta'; rpcUrl: string; secret: string | null };
}
