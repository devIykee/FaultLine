const DEX: Record<string, string> = {
  'pump-fun': 'Pump.fun',
  pumpswap: 'PumpSwap',
  'pump-swap': 'PumpSwap',
  raydium: 'Raydium',
  'raydium-clmm': 'Raydium',
  'raydium-launchlab': 'LaunchLab',
  meteora: 'Meteora',
  'meteora-dbc': 'Meteora',
  orca: 'Orca',
  'letsbonk-fun': 'Bonk.fun',
};
export const dexName = (id: string | null | undefined) => (id ? (DEX[id] ?? id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())) : 'a DEX');
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
