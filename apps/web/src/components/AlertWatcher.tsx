'use client';
import { useEffect, useState } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';

/** The fields the alert checks read from the API responses it polls. */
type J = {
  market?: { priceUsd?: number | null; graduationPct?: number | null };
  token?: { graduatedAt?: number | string | null };
  burst?: { gtTrendingAt?: number | string | null };
  venue?: { rawPremium?: number | null; costs?: { net?: number | null } };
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
      return { fire: a.base != null && p != null && Math.abs(p / a.base - 1) >= 0.2 };
    }
    case 'graduates':
      return { fire: Boolean(j.token?.graduatedAt) || (j.market?.graduationPct ?? 0) >= 100 };
    case 'theme_trends':
      return { fire: j.burst?.gtTrendingAt != null };
    case 'gap_above':
      // The gap at creation is the first "last" value.
      return crossing(a.last ?? a.base, j.venue?.rawPremium, 0.05);
    case 'net_above':
      return crossing(a.last, j.venue?.costs?.net, 50);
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
  const [shown, setShown] = useState<string | null>(null);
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
          const text = `Faultline alert: ${a.label}.`;
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted')
            new Notification('Faultline', { body: text });
          else setShown(text);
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
  }, []);
  if (!shown) return null;
  return (
    <div
      role="alert"
      className="card fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-3 !bg-white p-4"
    >
      <p className="text-[13.5px]">{shown}</p>
      <button type="button" className="btn btn-ghost !min-h-9" onClick={() => setShown(null)}>
        Close
      </button>
    </div>
  );
}
