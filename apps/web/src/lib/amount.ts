'use client';
import { useCallback, useEffect, useState } from 'react';

/** "Your amount" in USD (UX rebuild, section 4): one value for every net figure, kept in this browser. */
const KEY = 'faultline.amount.v1';
const EVT = 'faultline:amount';
export const DEFAULT_AMOUNT = 1000;
export const MIN_AMOUNT = 10;
export const MAX_AMOUNT = 1_000_000;

export function readAmount(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v >= MIN_AMOUNT && v <= MAX_AMOUNT ? v : DEFAULT_AMOUNT;
  } catch {
    return DEFAULT_AMOUNT;
  }
}

export function writeAmount(v: number) {
  const n = Math.round(Math.min(MAX_AMOUNT, Math.max(MIN_AMOUNT, v)));
  try {
    localStorage.setItem(KEY, String(n));
  } catch {}
  window.dispatchEvent(new Event(EVT));
}

/**
 * The amount, starting at the default on the server and on first paint, then the saved value.
 * `ready` is false until the saved value is read, so figures can avoid a flash of the default.
 */
export function useAmount() {
  const [amount, setAmount] = useState(DEFAULT_AMOUNT);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = () => setAmount(readAmount());
    load();
    setReady(true);
    window.addEventListener(EVT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(EVT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  const set = useCallback((v: number) => writeAmount(v), []);
  return { amount, setAmount: set, ready };
}

export const amountLabel = (v: number) => `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
