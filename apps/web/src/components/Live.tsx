'use client';
import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';

export interface BinEvent {
  binStart: number;
  total: number;
}
type BinListener = (b: BinEvent) => void;
type FeedListener = (e: { kind: string; refId: string; payload: Record<string, unknown> | null }) => void;

const Ctx = createContext<{ onBin: (l: BinListener) => () => void; onFeed: (l: FeedListener) => () => void }>(
  {
    onBin: () => () => {},
    onFeed: () => () => {},
  },
);

const ANNOUNCE: Record<string, (p: Record<string, unknown>) => string> = {
  burst_detected: (p) =>
    `New launch burst: ${p.label ?? 'a theme'} at M${Number(p.magnitude ?? 0).toFixed(1)}.`,
  rift_opened: (p) => `New price rift in ${p.fiat ?? 'a currency'}.`,
  rift_closed: (p) => `The ${p.fiat ?? ''} rift closed.`,
  burst_ended: (p) => `The ${p.label ?? ''} burst ended.`,
};

/**
 * One EventSource per page (B11). Bins extend the band in place; feed events refresh the server
 * components (at most every 10 s) and are announced in a polite live region, at most one every 10 s.
 */
export function LiveProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const bins = useRef(new Set<BinListener>());
  const feeds = useRef(new Set<FeedListener>());
  const [message, setMessage] = useState('');
  const lastAnnounce = useRef(0);
  const lastRefresh = useRef(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(() => {
    const wait = Math.max(0, lastRefresh.current + 10_000 - Date.now());
    if (refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      lastRefresh.current = Date.now();
      router.refresh();
    }, wait);
  }, [router]);

  useEffect(() => {
    const es = new EventSource('/api/stream');
    es.addEventListener('bin', (e) => {
      const b = JSON.parse((e as MessageEvent).data) as BinEvent;
      for (const l of bins.current) l(b);
    });
    es.addEventListener('feed', (e) => {
      const ev = JSON.parse((e as MessageEvent).data) as {
        kind: string;
        refId: string;
        payload: Record<string, unknown> | null;
      };
      for (const l of feeds.current) l(ev);
      const say = ANNOUNCE[ev.kind];
      if (say && Date.now() - lastAnnounce.current >= 10_000) {
        lastAnnounce.current = Date.now();
        setMessage(say(ev.payload ?? {}));
      }
      refresh();
    });
    return () => {
      es.close();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [refresh]);

  const onBin = useCallback((l: BinListener) => {
    bins.current.add(l);
    return () => void bins.current.delete(l);
  }, []);
  const onFeed = useCallback((l: FeedListener) => {
    feeds.current.add(l);
    return () => void feeds.current.delete(l);
  }, []);
  return (
    <Ctx.Provider value={{ onBin, onFeed }}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {message}
      </div>
    </Ctx.Provider>
  );
}

export const useLive = () => useContext(Ctx);
