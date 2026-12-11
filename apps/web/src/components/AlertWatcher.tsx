'use client';
import { useEffect, useState } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';

/** The fields the alert checks read from the API responses it polls. */
type J = {
  market?: { priceUsd?: number | null; graduationPct?: number | null };
  token?: { graduatedAt?: number | string | null };
  burst?: { gtTrendingAt?: number | string | null };
  venue?: { rawPremium?: number | null; costs?: { net?: number | null } };
  rift?: { closedAt?: number | string | null };
};

function crossed(a: AlertRule, j: J): boolean {
  switch (a.kind) {
    case 'price_move': {
      const p = j.market?.priceUsd;
      return a.base != null && p != null && Math.abs(p / a.base - 1) >= 0.2;
    }
    case 'graduates':
      return Boolean(j.token?.graduatedAt) || (j.market?.graduationPct ?? 0) >= 100;
    case 'theme_trends':
      return j.burst?.gtTrendingAt != null;
    case 'gap_above':
      return (j.venue?.rawPremium ?? 0) >= 0.05;
    case 'net_above':
      return (j.venue?.costs?.net ?? 0) >= 50;
    case 'rift_closes':
      return j.rift?.closedAt != null;
  }
}

/** Checks saved alerts every minute while the tab is open and fires a notification once. */
export function AlertWatcher() {
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    const run = async () => {
      const list = readAlerts();
      if (!list.length) return;
      const keep: AlertRule[] = [];
      for (const a of list) {
        const j = await fetch(a.source)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (j && crossed(a, j)) {
          const text = `Faultline alert: ${a.label}.`;
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted')
            new Notification('Faultline', { body: text });
          else setShown(text);
        } else keep.push(a);
      }
      saveAlerts(keep);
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
