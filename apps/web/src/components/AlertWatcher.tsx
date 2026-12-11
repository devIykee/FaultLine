'use client';
import { type CostBreakdown, rescaleCosts } from '@faultline/core/premium';
import { useEffect } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';
import { useToast } from './Chrome';

/** The fields the alert checks read from the API responses it polls. */
type J = {
  market?: { priceUsd?: number | null; graduationPct?: number | null };
  token?: { graduatedAt?: number | string | null };
  burst?: { gtTrendingAt?: number | string | null };
  venue?: { rawPremium?: number | null; costs?: CostBreakdown | null; depthDownUsd?: number | null };
  rift?: { id?: string | null; closedAt?: number | string | null } | null;
};

type Check = { fire: boolean; patch?: Partial<AlertRule> };

/** Fires when the value moves from under the line to at or over it since the last check. */
function crossing(prev: number | null | undefined, now: number | null | undefined, line: number): Check {
  if (now == null) return { fire: false };
  return { fire: prev != null && prev < line && now >= line, patch: { last: now } };
}

export function check(a: AlertRule, j: J): Check {
  switch (a.kind) {
    case 'price_move': {
      const p = j.market?.priceUsd;
      return { fire: a.base != null && p != null && Math.abs(p / a.base - 1) >= (a.threshold ?? 0.2) };
    }
    case 'graduates':
      return { fire: Boolean(j.token?.graduatedAt) || (j.market?.graduationPct ?? 0) >= 100 };
    case 'theme_trends':
      return { fire: j.burst?.gtTrendingAt != null };
    case 'gap_above':
      // The gap at creation is the first "last" value.
      return crossing(a.last ?? a.base, j.venue?.rawPremium, a.threshold ?? 0.05);
    case 'net_above': {
      // Measured on the amount the alert was set for, not on $1,000.
      const c = j.venue?.costs;
      const net = c ? rescaleCosts(c, a.size ?? 1000, j.venue?.depthDownUsd ?? null).net : null;
      return crossing(a.last, net, a.threshold ?? 50);
    }
    case 'rift_closes': {
      const r = j.rift;
      const open = r?.id && r.closedAt == null ? r.id : null;
      // Remember the first open rift seen; fire once it is no longer the open one.
      if (!a.riftId) return { fire: false, patch: open ? { riftId: open } : undefined };
      return { fire: open !== a.riftId };
    }
  }
}

/** Checks saved alerts every minute while the tab is open and fires a notification once. */
export function AlertWatcher() {
  const toast = useToast();
  useEffect(() => {
    const run = async () => {
      const list = readAlerts();
      if (!list.length) return;
      const fired = new Set<string>();
      const patches = new Map<string, Partial<AlertRule>>();
      for (const a of list) {
        const j = await fetch(a.source)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (!j) continue;
        const c = check(a, j);
        if (c.patch) patches.set(a.id, c.patch);
        if (c.fire) {
          fired.add(a.id);
          const text = `Alert: ${a.label}.`;
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden)
            new Notification('Faultline', { body: text });
          else toast(text);
        }
      }
      // Read again: alerts set while the checks ran are kept.
      saveAlerts(
        readAlerts()
          .filter((a) => !fired.has(a.id))
          .map((a) => ({ ...a, ...patches.get(a.id) })),
      );
    };
    void run();
    const t = setInterval(run, 60_000);
    return () => clearInterval(t);
  }, [toast]);
  return null;
}
