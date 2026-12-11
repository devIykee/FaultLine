/** Receipt payloads, canonical JSON, hashes and memo text (B10). */
import { createHash } from 'node:crypto';

export const MEMO_PREFIX = 'faultline/v1';

export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('canonicalJson: non-finite number');
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function sha256Hex(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

export function hashPayload(p: unknown): string {
  return sha256Hex(canonicalJson(p));
}

export type ReceiptKind = 'burst' | 'rift';

export function memoText(kind: ReceiptKind, id: string, hash: string): string {
  const m = `${MEMO_PREFIX} ${kind} ${id} ${hash}`;
  if (Buffer.byteLength(m, 'utf8') >= 160) throw new Error('memo too long');
  return m;
}

export function parseMemo(text: string): { kind: ReceiptKind; id: string; hash: string } | null {
  const m = /^faultline\/v1 (burst|rift) ([0-9a-fA-F-]{8,64}) ([0-9a-f]{64})$/.exec(text.trim());
  if (!m) return null;
  return { kind: m[1] as ReceiptKind, id: m[2]!, hash: m[3]! };
}

/**
 * Finds our memo in transaction log lines. The Memo program has logged it two ways:
 * `Program log: Memo (len 120): "faultline/v1 …"` on one line, and (current) `Program log: Memo (len 120)`
 * followed by `Program log: faultline/v1 …` on the next line.
 */
export function memoFromLogs(logs: readonly string[] | null | undefined): string | null {
  const lines = logs ?? [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const quoted = /Memo \(len \d+\): "(.*)"$/.exec(l);
    if (quoted?.[1]?.startsWith(MEMO_PREFIX)) return quoted[1];
    if (/Memo \(len \d+\)$/.test(l)) {
      const text = /^Program log: (.*)$/.exec(lines[i + 1] ?? '')?.[1];
      if (text?.startsWith(MEMO_PREFIX)) return text;
    }
  }
  return null;
}

export const burstScoring = {
  checks: [
    { id: 'original_graduates', withinHours: 24 },
    { id: 'theme_trends_geckoterminal', withinHours: 6 },
  ],
  baseRate: 'launchpad_new tokens from the same hours that graduate within 24 hours',
} as const;

export const riftScoring = {
  closesWhen: { netUnder: 5, onSize: 1000, snapshotsInARow: 3 },
  tracked: ['duration', 'peakNet'],
} as const;

export interface BurstPayload {
  kind: 'burst';
  id: string;
  detectedAt: string;
  theme: string;
  magnitude: number;
  tokenCount: number;
  distinctCreators: number;
  originalAddress: string;
  firstLaunchAt: string;
  scoring: typeof burstScoring;
}

export interface RiftPayload {
  kind: 'rift';
  id: string;
  openedAt: string;
  coin: string;
  fiat: string;
  rawPremium: number;
  netOn1000: number;
  bestExchange: string;
  scoring: typeof riftScoring;
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

export function burstPayload(p: Omit<BurstPayload, 'kind' | 'scoring'>): BurstPayload {
  return { kind: 'burst', ...p, magnitude: round(p.magnitude, 2), scoring: burstScoring };
}

export function riftPayload(p: Omit<RiftPayload, 'kind' | 'scoring'>): RiftPayload {
  return {
    kind: 'rift',
    ...p,
    rawPremium: round(p.rawPremium, 6),
    netOn1000: round(p.netOn1000, 2),
    scoring: riftScoring,
  };
}
