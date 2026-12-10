/** Number, time and copy helpers shared by the web app and the worker. */
export const MINUS = '−';

export function formatPct(x: number, o: { sign?: boolean; digits?: number } = {}): string {
  const digits = o.digits ?? 1;
  const v = Math.abs(x * 100);
  const body = `${v.toFixed(digits)}%`;
  if (o.sign === false) return body;
  if (Math.round(v * 10 ** digits) === 0) return body;
  return `${x < 0 ? MINUS : '+'}${body}`;
}

export function formatUsd(x: number, o: { sign?: boolean; digits?: number } = {}): string {
  const digits = o.digits ?? 2;
  const body = `$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  // An amount that rounds to zero carries no sign ("$0.00", not "+$0.00").
  if (Math.round(Math.abs(x) * 10 ** digits) === 0) return body;
  if (o.sign) return `${x < 0 ? MINUS : '+'}${body}`;
  return x < 0 ? `${MINUS}${body}` : body;
}

export function formatCompactUsd(x: number): string {
  const a = Math.abs(x);
  const s =
    a >= 1e9
      ? `${(a / 1e9).toFixed(1)}B`
      : a >= 1e6
        ? `${(a / 1e6).toFixed(1)}M`
        : a >= 1e3
          ? `${(a / 1e3).toFixed(1)}K`
          : a.toFixed(0);
  return `${x < 0 ? MINUS : ''}$${s}`;
}

export function formatPrice(x: number): string {
  if (x === 0) return '$0';
  if (x >= 1) return `$${x.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
  const digits = Math.min(10, Math.max(2, 1 - Math.floor(Math.log10(x)) + 2));
  return `$${x.toFixed(digits)}`;
}

export function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function formatClock(ms: number, tz?: string): string {
  return new Date(ms).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: tz,
  });
}

export function formatDuration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 48) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} days`;
}

export function timeAgo(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'just now';
  return `${formatDuration(now - ms)} ago`;
}

export function signed(n: number, digits = 1): string {
  const v = Math.abs(n).toFixed(digits);
  return `${n < 0 ? MINUS : '+'}${v}`;
}
