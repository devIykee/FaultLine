'use client';
import { useCallback, useEffect, useState } from 'react';

/** The watchlist lives in this browser only (B10 "Watch"). Keys look like "burst:{id}", "market:{pool}", "rift:ARS", "exchange:ARS:tango". */
const KEY = 'faultline.watchlist.v1';
const EVT = 'faultline:watchlist';

export interface WatchItem {
  key: string;
  label: string;
  href: string;
  addedAt: number;
}

export function readWatchlist(): WatchItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as WatchItem[]) : [];
  } catch {
    return [];
  }
}

function write(list: WatchItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private mode or storage full: the watchlist just doesn't persist.
  }
  window.dispatchEvent(new Event(EVT));
}

export function useWatchlist() {
  const [list, setList] = useState<WatchItem[]>([]);
  useEffect(() => {
    const load = () => setList(readWatchlist());
    load();
    window.addEventListener(EVT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(EVT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  const has = useCallback((key: string) => list.some((i) => i.key === key), [list]);
  const toggle = useCallback((item: Omit<WatchItem, 'addedAt'>) => {
    const cur = readWatchlist();
    const next = cur.some((i) => i.key === item.key)
      ? cur.filter((i) => i.key !== item.key)
      : [{ ...item, addedAt: Date.now() }, ...cur];
    write(next);
    return next.some((i) => i.key === item.key);
  }, []);
  return { list, has, toggle };
}
