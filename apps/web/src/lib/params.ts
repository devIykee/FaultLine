import { COINS } from './currencies';

export function coinParam(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return COINS.some((c) => c.id === s) ? s! : 'tether';
}
