'use client';
/**
 * Client parts of the app frame (UX rebuild, section 5): the status strip, alert and watchlist counts,
 * the header menu with the theme toggle, the phone tab bar, and toasts.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { readAlerts } from '@/lib/alerts';
import { amountLabel, useAmount } from '@/lib/amount';
import { useGlobePref } from '@/lib/globe';
import { useWatchlist } from '@/lib/watchlist';
import { AmountInput } from './Money';
import { Icon } from './ui';

export const NAV = [
  { href: '/', label: 'Today', icon: 'today' },
  { href: '/street-rate', label: 'Street Rate', icon: 'globe' },
  { href: '/seismograph', label: 'Seismograph', icon: 'wave' },
  { href: '/track-record', label: 'Track record', icon: 'record' },
] as const;

const isCurrent = (path: string, href: string) =>
  href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);

/** The sections a visitor sees: Street Rate drops out while an admin has it switched off. */
const navFor = (streetRate: boolean) => NAV.filter((n) => streetRate || n.href !== '/street-rate');

export function TopNav({ streetRate = true }: { streetRate?: boolean }) {
  const path = usePathname() ?? '/';
  return (
    <nav className="topnav hidden items-center min-[640px]:flex" aria-label="Sections">
      {navFor(streetRate).map((n) => (
        <Link key={n.href} href={n.href} aria-current={isCurrent(path, n.href) ? 'page' : undefined}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav({ streetRate = true }: { streetRate?: boolean }) {
  const path = usePathname() ?? '/';
  return (
    <nav className="bottomnav min-[640px]:hidden" aria-label="Sections">
      {navFor(streetRate).map((n) => (
        <Link key={n.href} href={n.href} aria-current={isCurrent(path, n.href) ? 'page' : undefined}>
          <Icon name={n.icon} size={20} />
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

/** Alerts (bell) and Watchlist (star) with counts. */
export function HeaderCounts() {
  const { list } = useWatchlist();
  const [alerts, setAlerts] = useState(0);
  useEffect(() => {
    const load = () => setAlerts(readAlerts().length);
    load();
    window.addEventListener('faultline:alerts', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('faultline:alerts', load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return (
    <>
      <Link href="/alerts" className="icon-btn" aria-label={`Alerts, ${alerts} active`}>
        <Icon name="bell" size={18} />
        {alerts > 0 && (
          <span className="count" aria-hidden="true">
            {alerts}
          </span>
        )}
      </Link>
      <Link href="/watchlist" className="icon-btn" aria-label={`Watchlist, ${list.length} items`}>
        <Icon name="star" size={18} />
        {list.length > 0 && (
          <span className="count" aria-hidden="true">
            {list.length}
          </span>
        )}
      </Link>
    </>
  );
}

type Theme = 'system' | 'light' | 'dark';
const THEME_KEY = 'faultline.theme';

/** The inline script that sets the theme before first paint (no flash). */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

function useTheme() {
  const [theme, setTheme] = useState<Theme>('system');
  useEffect(() => {
    const t = localStorage.getItem(THEME_KEY);
    setTheme(t === 'light' || t === 'dark' ? t : 'system');
  }, []);
  const set = (t: Theme) => {
    setTheme(t);
    try {
      if (t === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, t);
    } catch {}
    if (t === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  };
  return { theme, set };
}

/** Header menu: theme, How it works, and the wallet on phones. */
export function HeaderMenu({ wallet, streetRate = true }: { wallet: ReactNode; streetRate?: boolean }) {
  const [open, setOpen] = useState(false);
  const { theme, set } = useTheme();
  const globe = useGlobePref();
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') {
          setOpen(false);
          btn.current?.focus();
        }
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        ref={btn}
        type="button"
        className="icon-btn"
        aria-expanded={open}
        aria-controls="header-menu"
        aria-label="Menu"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="menu" size={18} />
      </button>
      {open && (
        <div id="header-menu" className="card absolute top-[calc(100%+6px)] right-0 z-50 w-[260px] p-3">
          <fieldset>
            <legend className="t-caption mb-2 text-ink-3">Theme</legend>
            <div className="seg w-full">
              {(['system', 'light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className="flex-1"
                  aria-pressed={theme === t}
                  onClick={() => set(t)}
                >
                  {t === 'system' ? 'System' : t === 'light' ? 'Light' : 'Dark'}
                </button>
              ))}
            </div>
          </fieldset>
          {streetRate && (
            <fieldset className="mt-3">
              <legend className="t-caption mb-2 text-ink-3">Globe</legend>
              <div className="seg w-full">
                {(['auto', 'on', 'off'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    className="flex-1"
                    aria-pressed={globe.pref === g}
                    onClick={() => globe.setPref(g)}
                  >
                    {g === 'auto' ? 'Auto' : g === 'on' ? 'On' : 'Off'}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 t-caption text-ink-3">
                Auto shows the 3D globe on devices that run it smoothly.
              </p>
            </fieldset>
          )}
          <div className="hr mt-3 flex flex-col pt-2">
            <Link
              href="/about"
              className="flex min-h-[44px] items-center t-small hover:underline"
              onClick={() => setOpen(false)}
            >
              How it works
            </Link>
            <Link
              href="/alerts"
              className="flex min-h-[44px] items-center t-small hover:underline"
              onClick={() => setOpen(false)}
            >
              Alerts
            </Link>
            <Link
              href="/watchlist"
              className="flex min-h-[44px] items-center t-small hover:underline"
              onClick={() => setOpen(false)}
            >
              Watchlist
            </Link>
          </div>
          <div className="hr mt-2 pt-3 min-[640px]:hidden">{wallet}</div>
        </div>
      )}
    </div>
  );
}

const ago = (s: number) =>
  s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;

/**
 * "Live, updated 32 s ago" (section 5): polls every 30 s while the tab is visible. The dot turns amber
 * after 2 minutes without new data and red after 10, with a banner.
 */
export function StatusStrip({ sample }: { sample: boolean }) {
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [skew, setSkew] = useState(0);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [tz, setTz] = useState('');
  const { amount } = useAmount();
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' '));
    let timer: ReturnType<typeof setInterval> | null = null;
    const load = async () => {
      try {
        const r = await fetch('/api/status', { cache: 'no-store' });
        if (!r.ok) throw new Error();
        const j = (await r.json()) as { updatedAt: number | null; now: number };
        setUpdatedAt(j.updatedAt);
        setSkew(Date.now() - j.now);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    const start = () => {
      void load();
      timer ??= setInterval(load, 30_000);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const vis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', vis);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => {
      stop();
      clearInterval(tick);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);

  const age =
    updatedAt != null && now != null ? Math.max(0, Math.round((now - skew - updatedAt) / 1000)) : null;
  const state = failed || (age != null && age > 600) ? 'down' : age != null && age > 120 ? 'stale' : 'live';
  const text =
    age == null
      ? failed
        ? "Can't reach Faultline. Retrying."
        : 'Checking for live data'
      : `${state === 'live' ? (sample ? 'Sample data' : 'Live') : 'Data'}, updated ${ago(age)}`;
  return (
    <>
      <div className="border-b border-rule">
        <div className="app !pb-0">
          <div className="flex h-8 items-center gap-4 t-caption text-ink-3" role="status">
            <span className="flex items-center gap-2">
              <span
                className="live-dot"
                data-state={age == null && !failed ? 'stale' : state}
                aria-hidden="true"
              />
              <span>{text}</span>
            </span>
            <span className="hidden items-center gap-1 min-[640px]:flex">
              <span aria-hidden="true">·</span>
              <button
                type="button"
                className="inline-flex min-h-[32px] items-center rounded-[4px] px-1 hover:text-ink"
                aria-expanded={editing}
                onClick={() => setEditing((e) => !e)}
              >
                Your amount: <b className="ml-1 font-medium text-ink-2">{amountLabel(amount)}</b>
              </button>
            </span>
            {tz && (
              <span className="hidden min-[640px]:inline">
                <span aria-hidden="true">·</span> Times in {tz}
              </span>
            )}
          </div>
          {editing && (
            <div className="pb-3">
              <AmountInput />
            </div>
          )}
        </div>
      </div>
      {state !== 'live' && age != null && (
        <div className="note-warn note !rounded-none !border-x-0 justify-center" role="alert">
          <Icon name="warn" size={14} />
          Data is {Math.round(age / 60)} min old. Retrying.
        </div>
      )}
    </>
  );
}

type ToastMsg = { id: number; text: string; undo?: () => void };
const ToastCtx = createContext<(text: string, undo?: () => void) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/** Toasts for watch, alert created, copied hash; with Undo on destructive actions. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const show = useCallback((text: string, undo?: () => void) => setMsg({ id: Date.now(), text, undo }), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.undo ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [msg]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="sr-only">
        {msg?.text}
      </div>
      {msg && (
        <div className="toast" key={msg.id}>
          <span>{msg.text}</span>
          {msg.undo && (
            <button
              type="button"
              onClick={() => {
                msg.undo?.();
                setMsg(null);
              }}
            >
              Undo
            </button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => setMsg(null)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
    </ToastCtx.Provider>
  );
}
