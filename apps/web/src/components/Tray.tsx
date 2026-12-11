'use client';

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

/**
 * Trays (design/direction-c): one focused step at a time, shown in place over the current context.
 * Each tray has a title and one icon that closes it or goes back a step.
 */
export function Tray({
  title,
  icon = 'close',
  onIcon,
  tone = 'plain',
  children,
}: {
  title: ReactNode;
  icon?: 'close' | 'back';
  onIcon?: () => void;
  tone?: 'plain' | 'warn' | 'ok';
  children: ReactNode;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLElement>(null);
  // Move focus to the tray's title so keyboard and screen reader users land on the new step.
  // When the tray closes, focus goes to the first control of what replaces it, not to the page body.
  useLayoutEffect(() => {
    head.current?.focus({ preventScroll: true });
    const host = box.current?.parentElement;
    return () => {
      requestAnimationFrame(() => {
        const a = document.activeElement;
        if (host?.isConnected && (!a || a === document.body))
          host
            .querySelector<HTMLElement>('button, input, a[href], [tabindex="-1"]')
            ?.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <section ref={box} className={`tray tray-${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 ref={head} tabIndex={-1} className="text-[15px] font-[560] tracking-[-0.01em] outline-none">
          {title}
        </h3>
        {onIcon && (
          <button
            type="button"
            onClick={onIcon}
            className="tray-icon"
            aria-label={icon === 'back' ? 'Back' : 'Close'}
          >
            {icon === 'back' ? (
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M7.5 2.5 4 6l3.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M2 2l6 6M8 2 2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            )}
          </button>
        )}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Animates its own height when the content changes, so each step reads as a new place. */
export function AutoHeight({ children, className = '' }: { children: ReactNode; className?: string }) {
  const inner = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | 'auto'>('auto');
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={`auto-h ${className}`} style={{ height: h }}>
      <div ref={inner}>{children}</div>
    </div>
  );
}

/**
 * A label that changes in place: the part both labels share stays still and only the new ending moves in
 * ("Review swap" to "Confirm in wallet" keeps nothing; "Sending" to "Sent" keeps "Sen").
 */
export function MorphText({ text }: { text: string }) {
  const prev = useRef(text);
  const [from, setFrom] = useState(text);
  if (prev.current !== text) {
    setFrom(prev.current);
    prev.current = text;
  }
  let i = 0;
  while (i < text.length && i < from.length && text[i] === from[i]) i++;
  // Break on a word boundary so a shared prefix like "S" in "Swap"/"Sending" doesn't look odd.
  const cut = i === text.length ? i : text.lastIndexOf(' ', i) + 1;
  return (
    <span className="inline-flex whitespace-pre" aria-live="off">
      <span>{text.slice(0, cut)}</span>
      <span key={text} className="morph-in">
        {text.slice(cut)}
      </span>
    </span>
  );
}

/** A check mark that draws itself once: kept for rare, earned moments (a swap lands, a receipt matches). */
export function CheckDraw({ size = 36, tone = 'green' }: { size?: number; tone?: 'green' | 'ink' }) {
  const c = tone === 'green' ? 'var(--color-green)' : 'var(--color-ink)';
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="check-draw">
      <circle cx="18" cy="18" r="16" fill="none" stroke={c} strokeWidth="2" className="check-ring" />
      <path
        d="M11 18.5l4.6 4.5L25 13.5"
        fill="none"
        stroke={c}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="check-tick"
      />
    </svg>
  );
}

export function Spinner() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="spin">
      <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" />
      <path
        d="M12.5 7A5.5 5.5 0 0 0 7 1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
