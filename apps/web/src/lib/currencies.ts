/** Currency to country (B12 "The map"), with names and plurals for copy. */
export interface CurrencyInfo {
  code: string;
  country: string;
  /** "pesos", "naira": used in "USDT costs 4.1% more in pesos". */
  plural: string;
  /** "Argentine pesos", for the exchange market kind line. */
  long: string;
  /** ISO 3166 alpha-2 for the flag ("EU" for the euro area). */
  iso2: string;
  /** Map shapes (ISO 3166 numeric ids). Several for the euro area; empty when the map has none. */
  mapIds: string[];
}

/** Euro area members in 2026 (Bulgaria joined on 1 Jan 2026). Malta is too small for the map. */
const EURO_AREA = [
  '040',
  '056',
  '100',
  '191',
  '196',
  '233',
  '246',
  '250',
  '276',
  '300',
  '372',
  '380',
  '428',
  '440',
  '442',
  '470',
  '528',
  '620',
  '703',
  '705',
  '724',
];

const list: CurrencyInfo[] = [
  {
    code: 'ARS',
    iso2: 'AR',
    country: 'Argentina',
    plural: 'pesos',
    long: 'Argentine pesos',
    mapIds: ['032'],
  },
  { code: 'BRL', iso2: 'BR', country: 'Brazil', plural: 'reais', long: 'Brazilian reais', mapIds: ['076'] },
  {
    code: 'VES',
    iso2: 'VE',
    country: 'Venezuela',
    plural: 'bolívares',
    long: 'Venezuelan bolívares',
    mapIds: ['862'],
  },
  { code: 'NGN', iso2: 'NG', country: 'Nigeria', plural: 'naira', long: 'Nigerian naira', mapIds: ['566'] },
  {
    code: 'EGP',
    iso2: 'EG',
    country: 'Egypt',
    plural: 'Egyptian pounds',
    long: 'Egyptian pounds',
    mapIds: ['818'],
  },
  { code: 'TRY', iso2: 'TR', country: 'Turkey', plural: 'lira', long: 'Turkish lira', mapIds: ['792'] },
  {
    code: 'PKR',
    iso2: 'PK',
    country: 'Pakistan',
    plural: 'rupees',
    long: 'Pakistani rupees',
    mapIds: ['586'],
  },
  {
    code: 'KRW',
    iso2: 'KR',
    country: 'South Korea',
    plural: 'won',
    long: 'South Korean won',
    mapIds: ['410'],
  },
  { code: 'JPY', iso2: 'JP', country: 'Japan', plural: 'yen', long: 'Japanese yen', mapIds: ['392'] },
  { code: 'INR', iso2: 'IN', country: 'India', plural: 'rupees', long: 'Indian rupees', mapIds: ['356'] },
  {
    code: 'IDR',
    iso2: 'ID',
    country: 'Indonesia',
    plural: 'rupiah',
    long: 'Indonesian rupiah',
    mapIds: ['360'],
  },
  {
    code: 'PHP',
    iso2: 'PH',
    country: 'Philippines',
    plural: 'pesos',
    long: 'Philippine pesos',
    mapIds: ['608'],
  },
  { code: 'VND', iso2: 'VN', country: 'Vietnam', plural: 'dong', long: 'Vietnamese dong', mapIds: ['704'] },
  { code: 'THB', iso2: 'TH', country: 'Thailand', plural: 'baht', long: 'Thai baht', mapIds: ['764'] },
  {
    code: 'ZAR',
    iso2: 'ZA',
    country: 'South Africa',
    plural: 'rand',
    long: 'South African rand',
    mapIds: ['710'],
  },
  {
    code: 'KES',
    iso2: 'KE',
    country: 'Kenya',
    plural: 'shillings',
    long: 'Kenyan shillings',
    mapIds: ['404'],
  },
  { code: 'GHS', iso2: 'GH', country: 'Ghana', plural: 'cedis', long: 'Ghanaian cedis', mapIds: ['288'] },
  {
    code: 'UAH',
    iso2: 'UA',
    country: 'Ukraine',
    plural: 'hryvnias',
    long: 'Ukrainian hryvnias',
    mapIds: ['804'],
  },
  { code: 'COP', iso2: 'CO', country: 'Colombia', plural: 'pesos', long: 'Colombian pesos', mapIds: ['170'] },
  { code: 'MXN', iso2: 'MX', country: 'Mexico', plural: 'pesos', long: 'Mexican pesos', mapIds: ['484'] },
  { code: 'CLP', iso2: 'CL', country: 'Chile', plural: 'pesos', long: 'Chilean pesos', mapIds: ['152'] },
  { code: 'PEN', iso2: 'PE', country: 'Peru', plural: 'soles', long: 'Peruvian soles', mapIds: ['604'] },
  {
    code: 'GBP',
    iso2: 'GB',
    country: 'United Kingdom',
    plural: 'pounds',
    long: 'British pounds',
    mapIds: ['826'],
  },
  { code: 'EUR', iso2: 'EU', country: 'Euro area', plural: 'euros', long: 'euros', mapIds: EURO_AREA },
  { code: 'USD', iso2: 'US', country: 'United States', plural: 'dollars', long: 'US dollars', mapIds: [] },
  {
    code: 'AED',
    iso2: 'AE',
    country: 'United Arab Emirates',
    plural: 'dirhams',
    long: 'UAE dirhams',
    mapIds: ['784'],
  },
  {
    code: 'AUD',
    iso2: 'AU',
    country: 'Australia',
    plural: 'Australian dollars',
    long: 'Australian dollars',
    mapIds: ['036'],
  },
  {
    code: 'CAD',
    iso2: 'CA',
    country: 'Canada',
    plural: 'Canadian dollars',
    long: 'Canadian dollars',
    mapIds: ['124'],
  },
  {
    code: 'CHF',
    iso2: 'CH',
    country: 'Switzerland',
    plural: 'francs',
    long: 'Swiss francs',
    mapIds: ['756'],
  },
  { code: 'CZK', iso2: 'CZ', country: 'Czechia', plural: 'koruny', long: 'Czech koruny', mapIds: ['203'] },
  {
    code: 'HKD',
    iso2: 'HK',
    country: 'Hong Kong',
    plural: 'Hong Kong dollars',
    long: 'Hong Kong dollars',
    mapIds: ['344'],
  },
  { code: 'PLN', iso2: 'PL', country: 'Poland', plural: 'złoty', long: 'Polish złoty', mapIds: ['616'] },
  {
    code: 'TWD',
    iso2: 'TW',
    country: 'Taiwan',
    plural: 'Taiwan dollars',
    long: 'New Taiwan dollars',
    mapIds: ['158'],
  },
  {
    code: 'NZD',
    iso2: 'NZ',
    country: 'New Zealand',
    plural: 'New Zealand dollars',
    long: 'New Zealand dollars',
    mapIds: ['554'],
  },
  {
    code: 'SGD',
    iso2: 'SG',
    country: 'Singapore',
    plural: 'Singapore dollars',
    long: 'Singapore dollars',
    mapIds: ['702'],
  },
  { code: 'SEK', iso2: 'SE', country: 'Sweden', plural: 'kronor', long: 'Swedish kronor', mapIds: ['752'] },
  { code: 'NOK', iso2: 'NO', country: 'Norway', plural: 'kroner', long: 'Norwegian kroner', mapIds: ['578'] },
  { code: 'DKK', iso2: 'DK', country: 'Denmark', plural: 'kroner', long: 'Danish kroner', mapIds: ['208'] },
  {
    code: 'HUF',
    iso2: 'HU',
    country: 'Hungary',
    plural: 'forints',
    long: 'Hungarian forints',
    mapIds: ['348'],
  },
  { code: 'RON', iso2: 'RO', country: 'Romania', plural: 'lei', long: 'Romanian lei', mapIds: ['642'] },
  { code: 'ILS', iso2: 'IL', country: 'Israel', plural: 'shekels', long: 'Israeli shekels', mapIds: ['376'] },
  {
    code: 'MYR',
    iso2: 'MY',
    country: 'Malaysia',
    plural: 'ringgit',
    long: 'Malaysian ringgit',
    mapIds: ['458'],
  },
  {
    code: 'KZT',
    iso2: 'KZ',
    country: 'Kazakhstan',
    plural: 'tenge',
    long: 'Kazakhstani tenge',
    mapIds: ['398'],
  },
  {
    code: 'BDT',
    iso2: 'BD',
    country: 'Bangladesh',
    plural: 'taka',
    long: 'Bangladeshi taka',
    mapIds: ['050'],
  },
  {
    code: 'SAR',
    iso2: 'SA',
    country: 'Saudi Arabia',
    plural: 'riyals',
    long: 'Saudi riyals',
    mapIds: ['682'],
  },
  { code: 'RUB', iso2: 'RU', country: 'Russia', plural: 'rubles', long: 'Russian rubles', mapIds: ['643'] },
];

export const CURRENCIES: Record<string, CurrencyInfo> = Object.fromEntries(list.map((c) => [c.code, c]));
/** Currency code to its map shapes, for the map generator. */
export const COUNTRY_IDS: Record<string, string[]> = Object.fromEntries(
  list.filter((c) => c.mapIds.length).map((c) => [c.code, c.mapIds]),
);

/** The flag emoji for a currency, from its ISO alpha-2 code. */
export function flag(code: string): string {
  const iso = CURRENCIES[code.toUpperCase()]?.iso2;
  if (!iso || iso.length !== 2) return '';
  return String.fromCodePoint(...[...iso].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export function currency(code: string): CurrencyInfo {
  const c = CURRENCIES[code.toUpperCase()];
  return (
    c ?? {
      code: code.toUpperCase(),
      country: code.toUpperCase(),
      plural: code.toUpperCase(),
      long: code.toUpperCase(),
      iso2: '',
      mapIds: [],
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
