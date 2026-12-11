'use client';
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from 'react';
import { globeCapability, useGlobePref, whenIdle } from '@/lib/globe';
import type { GlobeLayerProps } from './GlobeLayer';
import type { GlobeRow as CurrencyRow } from './rows';

/**
 * The globe's box: the 2D map (rendered on the server and passed in as `fallback`) holds the space,
 * and the 3D globe replaces it once the box is on screen and the page is idle, on capable devices
 * only. Same size either way, so there is no layout shift. This shell is all a route loads up front;
 * the globe, its tooltip and its data handling come in one lazy chunk.
 */
export function GlobeBox({
  rows,
  coin,
  now,
  fallback,
  focus = null,
  onHover,
  flare = null,
  live = false,
  className = '',
  media,
}: {
  rows: CurrencyRow[];
  coin: string;
  now: number;
  fallback: ReactNode;
  focus?: string | null;
  onHover?: (fiat: string | null) => void;
  flare?: { fiat: string; n: number } | null;
  live?: boolean;
  className?: string;
  /** Load the 3D globe only where this media query matches (Today: not on phones). */
  media?: string;
}) {
  const { pref } = useGlobePref();
  const [Layer, setLayer] = useState<ComponentType<GlobeLayerProps> | null>(null);
  const [want, setWant] = useState(false);
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);
  // Nothing loads until the box is on screen: a hidden box (the phone's closed Map) costs nothing.
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  useEffect(() => {
    // Cheap checks first; the WebGL probe waits for idle time, so page load never pays for it.
    if (pref === 'off' || (media && !matchMedia(media).matches)) {
      setWant(false);
      setReady(false);
      return;
    }
    if (Layer) {
      const ok = globeCapability(pref).ok;
      setWant(ok);
      if (!ok) setReady(false);
      return;
    }
    if (!seen) return;
    return whenIdle(() => {
      if (!globeCapability(pref).ok) return;
      setWant(true);
      import('./GlobeLayer')
        .then((m) => setLayer(() => m.default))
        .catch((e) => {
          setWant(false);
          console.warn('[globe] could not load, showing the 2D map', e);
        });
    });
  }, [pref, Layer, media, seen]);

  const on = want && Layer && !lost;
  return (
    <div ref={box} className={`globe-box ${className}`}>
      <div
        className="globe-flat"
        aria-hidden={on && ready ? true : undefined}
        data-hidden={on && ready ? '' : undefined}
      >
        {fallback}
      </div>
      {want && !lost && !ready && <div className="globe-skeleton skeleton" aria-hidden="true" />}
      {on && (
        <div className="globe-layer" data-ready={ready ? '' : undefined}>
          <Layer
            rows={rows}
            coin={coin}
            now={now}
            focus={focus}
            onHover={onHover}
            flare={flare}
            live={live}
            onReady={() => setReady(true)}
            onLost={() => {
              setLost(true);
              setReady(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
