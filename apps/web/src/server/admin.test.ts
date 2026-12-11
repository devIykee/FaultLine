import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: vi.fn(), headers: vi.fn() }));
const { makeToken, passwordMatches, SESSION_MS, tokenValid } = await import('./admin');

describe('admin session', () => {
  const pw = 'correct horse';
  it('accepts its own token until it expires', () => {
    const t = makeToken(1000, pw);
    expect(tokenValid(t, 2000, pw)).toBe(true);
    expect(tokenValid(t, 1000 + SESSION_MS + 1, pw)).toBe(false);
  });
  it('rejects a token signed with another password, a tampered expiry, or junk', () => {
    const t = makeToken(1000, pw);
    expect(tokenValid(t, 2000, 'other')).toBe(false);
    const [, mac] = t.split('.');
    expect(tokenValid(`${9e15}.${mac}`, 2000, pw)).toBe(false);
    expect(tokenValid('junk', 2000, pw)).toBe(false);
    expect(tokenValid(undefined, 2000, pw)).toBe(false);
  });
  it('never signs in when no password is set', () => {
    expect(passwordMatches('', '')).toBe(false);
    expect(tokenValid(makeToken(1000, 'x'), 2000, '')).toBe(false);
    expect(passwordMatches(pw, pw)).toBe(true);
    expect(passwordMatches('nope', pw)).toBe(false);
  });
});
