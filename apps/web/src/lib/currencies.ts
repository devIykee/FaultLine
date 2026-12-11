/** Currency to country (B12 "The map"), with names and plurals for copy. */
export interface CurrencyInfo {
  code: string;
  country: string;
  /** "pesos", "naira": used in "USDT costs 4.1% more in pesos". */
  plural: string;
  /** "Argentine pesos", for the exchange market kind line. */
  long: string;
  mapId: string | null;
}

const list: CurrencyInfo[] = [
  { code: 'ARS', country: 'Argentina', plural: 'pesos', long: 'Argentine pesos', mapId: '032' },
  { code: 'BRL', country: 'Brazil', plural: 'reais', long: 'Brazilian reais', mapId: '076' },
  { code: 'VES', country: 'Venezuela', plural: 'bolívares', long: 'Venezuelan bolívares', mapId: '862' },
  { code: 'NGN', country: 'Nigeria', plural: 'naira', long: 'Nigerian naira', mapId: '566' },
  { code: 'EGP', country: 'Egypt', plural: 'Egyptian pounds', long: 'Egyptian pounds', mapId: '818' },
  { code: 'TRY', country: 'Turkey', plural: 'lira', long: 'Turkish lira', mapId: '792' },
  { code: 'PKR', country: 'Pakistan', plural: 'rupees', long: 'Pakistani rupees', mapId: '586' },
  { code: 'KRW', country: 'South Korea', plural: 'won', long: 'South Korean won', mapId: '410' },
  { code: 'JPY', country: 'Japan', plural: 'yen', long: 'Japanese yen', mapId: '392' },
  { code: 'INR', country: 'India', plural: 'rupees', long: 'Indian rupees', mapId: '356' },
  { code: 'IDR', country: 'Indonesia', plural: 'rupiah', long: 'Indonesian rupiah', mapId: '360' },
  { code: 'PHP', country: 'Philippines', plural: 'pesos', long: 'Philippine pesos', mapId: '608' },
  { code: 'VND', country: 'Vietnam', plural: 'dong', long: 'Vietnamese dong', mapId: '704' },
  { code: 'THB', country: 'Thailand', plural: 'baht', long: 'Thai baht', mapId: '764' },
  { code: 'ZAR', country: 'South Africa', plural: 'rand', long: 'South African rand', mapId: '710' },
  { code: 'KES', country: 'Kenya', plural: 'shillings', long: 'Kenyan shillings', mapId: '404' },
  { code: 'GHS', country: 'Ghana', plural: 'cedis', long: 'Ghanaian cedis', mapId: '288' },
  { code: 'UAH', country: 'Ukraine', plural: 'hryvnias', long: 'Ukrainian hryvnias', mapId: '804' },
  { code: 'COP', country: 'Colombia', plural: 'pesos', long: 'Colombian pesos', mapId: '170' },
  { code: 'MXN', country: 'Mexico', plural: 'pesos', long: 'Mexican pesos', mapId: '484' },
  { code: 'CLP', country: 'Chile', plural: 'pesos', long: 'Chilean pesos', mapId: '152' },
  { code: 'PEN', country: 'Peru', plural: 'soles', long: 'Peruvian soles', mapId: '604' },
  { code: 'GBP', country: 'United Kingdom', plural: 'pounds', long: 'British pounds', mapId: '826' },
  { code: 'EUR', country: 'Euro area', plural: 'euros', long: 'euros', mapId: null },
  { code: 'USD', country: 'United States', plural: 'dollars', long: 'US dollars', mapId: null },
];

export const CURRENCIES: Record<string, CurrencyInfo> = Object.fromEntries(list.map((c) => [c.code, c]));
export const COUNTRY_IDS: Record<string, string> = Object.fromEntries(
  list.filter((c) => c.mapId).map((c) => [c.code, c.mapId!]),
);

export function currency(code: string): CurrencyInfo {
  const c = CURRENCIES[code.toUpperCase()];
  return (
    c ?? {
      code: code.toUpperCase(),
      country: code.toUpperCase(),
      plural: code.toUpperCase(),
      long: code.toUpperCase(),
      mapId: null,
    }
  );
}

export const COINS = [
  { id: 'tether', symbol: 'USDT', label: 'USDT' },
  { id: 'usd-coin', symbol: 'USDC', label: 'USDC' },
  { id: 'bitcoin', symbol: 'BTC', label: 'BTC' },
  { id: 'solana', symbol: 'SOL', label: 'SOL' },
] as const;
export type CoinId = (typeof COINS)[number]['id'];
export const coinSymbol = (id: string) => COINS.find((c) => c.id === id)?.symbol ?? id.toUpperCase();
