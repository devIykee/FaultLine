'use client';
import { useEffect, useState } from 'react';

/** Globe setting from the header menu. Auto uses the capability check; On skips its device limits. */
export type GlobePref = 'auto' | 'on' | 'off';
const KEY = 'faultline.globe.v1';
const EVT = 'faultline:globe';

export function readGlobePref(): GlobePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'on' || v === 'off' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function useGlobePref() {
  const [pref, setPref] = useState<GlobePref>('auto');
  useEffect(() => {
    const load = () => setPref(readGlobePref());
    load();
    window.addEventListener(EVT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(EVT, load);
      window.removeEventListener('storage', load);
    };
  }, []);
  const save = (v: GlobePref) => {
    try {
      localStorage.setItem(KEY, v);
    } catch {}
    window.dispatchEvent(new Event(EVT));
  };
  return { pref, setPref: save };
}

export type Capability = { ok: true } | { ok: false; reason: string };

/**
 * Whether this device gets the 3D globe. Reduced motion and no WebGL2 always mean 2D, whatever the
 * setting; On skips the memory, CPU and Save-Data limits; Off is always 2D.
 */
export function globeCapability(pref: GlobePref): Capability {
  if (pref === 'off') return { ok: false, reason: 'off' };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return { ok: false, reason: 'reduced-motion' };
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return { ok: false, reason: 'no-webgl2' };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    return { ok: false, reason: 'no-webgl2' };
  }
  if (pref === 'on') return { ok: true };
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if ((nav.deviceMemory ?? 4) < 4) return { ok: false, reason: 'low-memory' };
  if ((nav.hardwareConcurrency ?? 4) < 4) return { ok: false, reason: 'low-cpu' };
  if (nav.connection?.saveData) return { ok: false, reason: 'save-data' };
  return { ok: true };
}

/** Runs once the page is idle, or 1.5 s after load where requestIdleCallback is missing. */
export function whenIdle(fn: () => void): () => void {
  let cancelled = false;
  let id: number | undefined;
  let t: ReturnType<typeof setTimeout> | undefined;
  const run = () => !cancelled && fn();
  const start = () => {
    if ('requestIdleCallback' in window) id = window.requestIdleCallback(run, { timeout: 4000 });
    else t = setTimeout(run, 1500);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  return () => {
    cancelled = true;
    if (id != null) window.cancelIdleCallback(id);
    if (t) clearTimeout(t);
    window.removeEventListener('load', start);
  };
}

/** Where to look when nothing is open: the user's region, from their time zone. */
export function homeRegion(): [number, number] {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  if (tz.startsWith('America/Argentina') || /Sao_Paulo|Santiago|Lima|Bogota|Caracas/.test(tz))
    return [-15, -60];
  if (tz.startsWith('America')) return [35, -95];
  if (tz.startsWith('Europe')) return [48, 12];
  if (tz.startsWith('Africa')) return [5, 15];
  if (/Asia\/(Dubai|Riyadh|Tehran|Karachi|Kolkata|Calcutta|Dhaka)/.test(tz)) return [24, 65];
  if (tz.startsWith('Asia')) return [25, 110];
  if (tz.startsWith('Australia') || tz.startsWith('Pacific')) return [-25, 140];
  return [20, 10];
}
