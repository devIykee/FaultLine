/** Picks a burst's original token and turns token info into plain-words safety checks (B8 step 8). */
import { safetyConfig } from './config.js';

export interface Member {
  tokenAddress: string;
  createdAt: number;
  receivedAt: number;
}

export function pickOriginal<T extends Member>(members: T[], now: number): T | null {
  const since = now - 24 * 3600_000;
  const pool = members.filter((m) => m.createdAt >= since);
  const list = pool.length ? pool : members;
  let best: T | null = null;
  for (const m of list) {
    if (
      !best ||
      m.createdAt < best.createdAt ||
      (m.createdAt === best.createdAt && m.receivedAt < best.receivedAt)
    )
      best = m;
  }
  return best;
}

export interface TokenSafetyInput {
  isHoneypot: boolean | 'unknown' | null;
  freezeAuthority: string | null;
  mintAuthority: string | null;
  devHoldingPct: number | null;
  top10Pct: number | null;
  gtScore: number | null;
}

export type SafetyLevel = 'block' | 'warn' | 'ok' | 'unknown';
export interface SafetyCheck {
  id: string;
  level: SafetyLevel;
  text: string;
}

export function safetyChecks(
  t: TokenSafetyInput,
  cfg = safetyConfig,
): { checks: SafetyCheck[]; blocked: boolean } {
  const checks: SafetyCheck[] = [];
  if (t.isHoneypot === true) checks.push({ id: 'honeypot', level: 'block', text: 'Flagged as a honeypot' });
  else if (t.isHoneypot === false)
    checks.push({ id: 'honeypot', level: 'ok', text: 'Not flagged as a honeypot' });
  else checks.push({ id: 'honeypot', level: 'unknown', text: 'Honeypot check not available yet' });

  if (t.freezeAuthority)
    checks.push({ id: 'freeze', level: 'block', text: 'The creator can freeze your tokens' });
  else checks.push({ id: 'freeze', level: 'ok', text: 'Nobody can freeze your tokens' });

  if (t.mintAuthority) checks.push({ id: 'mint', level: 'warn', text: 'The creator can still mint more' });
  else checks.push({ id: 'mint', level: 'ok', text: 'No more can be minted' });

  if (t.devHoldingPct == null)
    checks.push({ id: 'dev', level: 'unknown', text: "Creator's holding not known yet" });
  else if (t.devHoldingPct > cfg.devHoldingWarnPct)
    checks.push({
      id: 'dev',
      level: 'warn',
      text: `The creator holds ${fmtPct(t.devHoldingPct)} of the supply`,
    });
  else
    checks.push({
      id: 'dev',
      level: 'ok',
      text: `The creator holds ${fmtPct(t.devHoldingPct)} of the supply`,
    });

  if (t.top10Pct == null) checks.push({ id: 'top10', level: 'unknown', text: 'Holder spread not known yet' });
  else if (t.top10Pct > cfg.top10WarnPct)
    checks.push({ id: 'top10', level: 'warn', text: `The top 10 holders hold ${fmtPct(t.top10Pct)}` });
  else checks.push({ id: 'top10', level: 'ok', text: `The top 10 holders hold ${fmtPct(t.top10Pct)}` });

  if (t.gtScore == null)
    checks.push({ id: 'gt', level: 'unknown', text: 'GeckoTerminal score not available' });
  else if (t.gtScore < cfg.gtScoreWarnBelow)
    checks.push({
      id: 'gt',
      level: 'warn',
      text: `Low GeckoTerminal score (${Math.round(t.gtScore)} of 100)`,
    });
  else checks.push({ id: 'gt', level: 'ok', text: `GeckoTerminal score ${Math.round(t.gtScore)} of 100` });

  return { checks, blocked: checks.some((c) => c.level === 'block') };
}

function fmtPct(n: number): string {
  return `${n < 10 ? n.toFixed(1) : Math.round(n)}%`;
}

export function shortAddress(a: string): string {
  return a.length <= 10 ? a : `${a.slice(0, 4)}…${a.slice(-4)}`;
}
