import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';

/**
 * Admin sign-in. The password is ADMIN_PASSWORD (a Railway variable, never NEXT_PUBLIC_). With no
 * password set, /admin answers 404. A session is a signed cookie: "<expiry>.<HMAC of the expiry>",
 * keyed on the password, so changing the password signs everyone out.
 */
export const ADMIN_COOKIE = 'fl_admin';
export const SESSION_MS = 12 * 3600_000;

const password = () => process.env.ADMIN_PASSWORD || '';
export const adminEnabled = () => password().length > 0;

const sign = (exp: number, pw = password()) =>
  createHmac('sha256', pw).update(`faultline-admin:${exp}`).digest('base64url');

export function makeToken(now = Date.now(), pw = password()): string {
  const exp = now + SESSION_MS;
  return `${exp}.${sign(exp, pw)}`;
}

export function tokenValid(token: string | undefined, now = Date.now(), pw = password()): boolean {
  if (!pw || !token) return false;
  const [e, mac] = token.split('.');
  const exp = Number(e);
  if (!Number.isFinite(exp) || exp < now || !mac) return false;
  const a = Buffer.from(mac);
  const b = Buffer.from(sign(exp, pw));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function passwordMatches(given: string, pw = password()): boolean {
  if (!pw) return false;
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(given), h(pw));
}

export async function isAdmin(): Promise<boolean> {
  return tokenValid((await cookies()).get(ADMIN_COOKIE)?.value);
}

/** Five tries per address per 10 minutes, in this server process. */
const tries = new Map<string, number[]>();
export async function loginAllowed(now = Date.now()): Promise<boolean> {
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'local';
  const recent = (tries.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 5) return false;
  recent.push(now);
  tries.set(ip, recent);
  if (tries.size > 5000) tries.clear();
  return true;
}
