/** Status of each scoring rule now, for the "How this call will be scored" box. */
export type CheckStatus = 'pending' | 'met' | 'missed';

export interface ScoredCheck {
  id: string;
  label: string;
  deadline: number;
  status: CheckStatus;
  detail: string;
}

export function burstChecks(i: {
  detectedAt: number;
  now: number;
  graduatedAt: number | null;
  bondingProgressPct: number | null;
  gtTrendingAt: number | null;
}): ScoredCheck[] {
  const g24 = i.detectedAt + 24 * 3600_000;
  const t6 = i.detectedAt + 6 * 3600_000;
  const grad: ScoredCheck = {
    id: 'original_graduates',
    label: 'The original graduates from its launchpad within 24 hours',
    deadline: g24,
    status: i.graduatedAt && i.graduatedAt <= g24 ? 'met' : i.now > g24 ? 'missed' : 'pending',
    detail: '',
  };
  grad.detail =
    grad.status === 'met'
      ? 'Graduated'
      : grad.status === 'missed'
        ? 'Did not graduate in time'
        : i.bondingProgressPct != null
          ? `Pending, ${Math.round(i.bondingProgressPct)}% filled`
          : 'Not yet';
  const trend: ScoredCheck = {
    id: 'theme_trends_geckoterminal',
    label: 'The theme trends on GeckoTerminal within 6 hours',
    deadline: t6,
    status: i.gtTrendingAt && i.gtTrendingAt <= t6 ? 'met' : i.now > t6 ? 'missed' : 'pending',
    detail: '',
  };
  trend.detail =
    trend.status === 'met' ? 'Trended' : trend.status === 'missed' ? 'Did not trend in time' : 'Not yet';
  return [grad, trend];
}

export function riftCheck(i: {
  openedAt: number;
  closedAt: number | null;
  now: number;
  netNow: number | null;
}): {
  status: 'open' | 'closed';
  durationMs: number;
  detail: string;
} {
  const end = i.closedAt ?? i.now;
  return {
    status: i.closedAt ? 'closed' : 'open',
    durationMs: end - i.openedAt,
    detail: i.closedAt
      ? 'Closed after three snapshots under $5 net'
      : 'Open. Closes after three snapshots in a row under $5 net.',
  };
}
