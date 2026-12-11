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
  { code: 'AED', country: 'United Arab Emirates', plural: 'dirhams', long: 'UAE dirhams', mapId: '784' },
  {
    code: 'AUD',
    country: 'Australia',
    plural: 'Australian dollars',
    long: 'Australian dollars',
    mapId: '036',
  },
  { code: 'CAD', country: 'Canada', plural: 'Canadian dollars', long: 'Canadian dollars', mapId: '124' },
  { code: 'CHF', country: 'Switzerland', plural: 'francs', long: 'Swiss francs', mapId: '756' },
  { code: 'CZK', country: 'Czechia', plural: 'koruny', long: 'Czech koruny', mapId: '203' },
  { code: 'HKD', country: 'Hong Kong', plural: 'Hong Kong dollars', long: 'Hong Kong dollars', mapId: '344' },
  { code: 'PLN', country: 'Poland', plural: 'złoty', long: 'Polish złoty', mapId: '616' },
  { code: 'TWD', country: 'Taiwan', plural: 'Taiwan dollars', long: 'New Taiwan dollars', mapId: '158' },
  {
    code: 'NZD',
    country: 'New Zealand',
    plural: 'New Zealand dollars',
    long: 'New Zealand dollars',
    mapId: '554',
  },
  { code: 'SGD', country: 'Singapore', plural: 'Singapore dollars', long: 'Singapore dollars', mapId: '702' },
  { code: 'SEK', country: 'Sweden', plural: 'kronor', long: 'Swedish kronor', mapId: '752' },
  { code: 'NOK', country: 'Norway', plural: 'kroner', long: 'Norwegian kroner', mapId: '578' },
  { code: 'DKK', country: 'Denmark', plural: 'kroner', long: 'Danish kroner', mapId: '208' },
  { code: 'HUF', country: 'Hungary', plural: 'forints', long: 'Hungarian forints', mapId: '348' },
  { code: 'RON', country: 'Romania', plural: 'lei', long: 'Romanian lei', mapId: '642' },
  { code: 'ILS', country: 'Israel', plural: 'shekels', long: 'Israeli shekels', mapId: '376' },
  { code: 'MYR', country: 'Malaysia', plural: 'ringgit', long: 'Malaysian ringgit', mapId: '458' },
  { code: 'KZT', country: 'Kazakhstan', plural: 'tenge', long: 'Kazakhstani tenge', mapId: '398' },
  { code: 'BDT', country: 'Bangladesh', plural: 'taka', long: 'Bangladeshi taka', mapId: '050' },
  { code: 'SAR', country: 'Saudi Arabia', plural: 'riyals', long: 'Saudi riyals', mapId: '682' },
  { code: 'RUB', country: 'Russia', plural: 'rubles', long: 'Russian rubles', mapId: '643' },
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
