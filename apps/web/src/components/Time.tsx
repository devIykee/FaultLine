'use client';
import { useEffect, useState } from 'react';

type Mode = 'clock' | 'seconds' | 'ago' | 'datetime' | 'date';

function fmt(ms: number, mode: Mode, now: number): string {
  const d = new Date(ms);
  if (mode === 'clock') return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (mode === 'seconds')
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (mode === 'date')
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  if (mode === 'datetime')
    return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  const min = Math.max(0, Math.round((now - ms) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

/** Absolute times in the viewer's time zone (B12 copy rules). The server renders UTC first; the browser corrects it. */
export function Time({ ms, mode = 'clock', serverNow }: { ms: number; mode?: Mode; serverNow?: number }) {
  const [now, setNow] = useState(serverNow ?? ms);
  const [client, setClient] = useState(false);
  useEffect(() => {
    setClient(true);
    setNow(Date.now());
    if (mode !== 'ago') return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [mode]);
  const text = client ? fmt(ms, mode, now) : fmtUtc(ms, mode, now);
  return (
    <time dateTime={new Date(ms).toISOString()} suppressHydrationWarning>
      {text}
    </time>
  );
}

function fmtUtc(ms: number, mode: Mode, now: number) {
  if (mode === 'ago') return fmt(ms, mode, now);
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  const clock = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  if (mode === 'clock') return clock;
  if (mode === 'seconds') return `${clock}:${p(d.getUTCSeconds())}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const date = `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return mode === 'date' ? date : `${date}, ${clock}`;
}
