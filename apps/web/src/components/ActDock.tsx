'use client';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Icon } from './ui';

/**
 * The action panel's home: a sticky right column on desktop; on a phone, a bar above the tab bar
 * that opens the same panel as a bottom sheet (section 10). The panel is mounted once, so a swap in
 * flight survives opening and closing the sheet.
 */
export function ActDock({
  summary,
  cta,
  children,
}: {
  summary: ReactNode;
  cta: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = '';
      opener.current?.focus();
    };
  }, [open]);
  useEffect(() => {
    // Deep links such as ?tab=alert#act open the sheet on a phone.
    if (location.hash === '#act' && matchMedia('(max-width: 1023px)').matches) setOpen(true);
  }, []);
  return (
    <>
      {open && (
        <div className="sheet-backdrop act-only-phone" aria-hidden="true" onClick={() => setOpen(false)} />
      )}
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: the role is dialog whenever aria-modal is set */}
      <div
        className="act-dock"
        data-open={open ? '' : undefined}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? 'What you can do' : undefined}
      >
        <div className="act-only-phone flex justify-end px-3 pt-1">
          <button
            ref={close}
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
      <div className="act-bar">
        <div className="min-w-0 flex-1">{summary}</div>
        <button ref={opener} type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
          {cta}
        </button>
      </div>
      <div className="act-spacer" aria-hidden="true" />
    </>
  );
}
