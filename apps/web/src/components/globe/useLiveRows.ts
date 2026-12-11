'use client';
import { useEffect, useRef, useState } from 'react';
import { coinSymbol } from '@/lib/currencies';
import type { GlobeRow as CurrencyRow } from './rows';

/**
 * Street Rate rows that stay current while the page is open: the same endpoint the table reads,
 * polled every minute while the tab is visible. A rift that opens or closes gives one flare on the
 * globe and one announcement.
 */
export function useLiveRows<T extends CurrencyRow>(initial: T[], coin: string, enabled = true) {
  const [rows, setRows] = useState(initial);
  const [flare, setFlare] = useState<{ fiat: string; n: number } | null>(null);
  const [said, setSaid] = useState('');
  const prev = useRef(new Map(initial.map((r) => [r.fiat, r.rift?.id ?? null])));
  useEffect(() => {
    setRows(initial);
    prev.current = new Map(initial.map((r) => [r.fiat, r.rift?.id ?? null]));
  }, [initial]);
  useEffect(() => {
    if (!enabled) return;
    let n = 0;
    const load = async () => {
      if (document.hidden) return;
      const j = await fetch(`/api/street-rate?coin=${encodeURIComponent(coin)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (!j || !Array.isArray(j.rows)) return;
      const next = j.rows as T[];
      for (const r of next) {
        const was = prev.current.get(r.fiat) ?? null;
        const is = r.rift?.id ?? null;
        if (was !== is) {
          setFlare({ fiat: r.fiat, n: ++n });
          setSaid(
            is
              ? `Rift opened in ${r.country}, ${coinSymbol(coin)} ${r.rawPremium < 0 ? 'minus' : 'plus'} ${(Math.abs(r.rawPremium) * 100).toFixed(1)}%.`
              : `Rift closed in ${r.country}.`,
          );
        }
      }
      prev.current = new Map(next.map((r) => [r.fiat, r.rift?.id ?? null]));
      setRows(next);
    };
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [coin, enabled]);
  return { rows, flare, said };
}
