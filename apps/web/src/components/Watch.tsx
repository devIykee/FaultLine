'use client';
import { useState } from 'react';
import { useWatchlist } from '@/lib/watchlist';

/** "Watch" on home cards and "Watch this burst/rift" on signal pages. */
export function WatchButton({
  item,
  label = 'Watch',
  className = 'btn btn-ghost',
  icon = false,
}: {
  item: { key: string; label: string; href: string };
  label?: string;
  className?: string;
  icon?: boolean;
}) {
  const { has, toggle } = useWatchlist();
  const on = has(item.key);
  const text = on ? 'Watching' : label;
  return (
    <button type="button" className={className} aria-pressed={on} onClick={() => toggle(item)} aria-label={icon ? (on ? `Stop watching ${item.label}` : `${label}: ${item.label}`) : undefined}>
      {icon ? <EyeIcon on={on} /> : text}
      {icon ? <span className="sr-only">{text}</span> : null}
    </button>
  );
}

function EyeIcon({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M1.5 9S4.2 3.8 9 3.8 16.5 9 16.5 9 13.8 14.2 9 14.2 1.5 9 1.5 9Z" stroke="#fff" strokeWidth="1.5" fill={on ? 'rgba(255,255,255,.25)' : 'none'} />
      <circle cx="9" cy="9" r="2.3" stroke="#fff" strokeWidth="1.5" fill={on ? '#fff' : 'none'} />
    </svg>
  );
}

/** The Watch tab in "What you can do". */
export function WatchPanel({ item }: { item: { key: string; label: string; href: string } }) {
  const { has, toggle } = useWatchlist();
  const [msg, setMsg] = useState('');
  const on = has(item.key);
  return (
    <div>
      <p className="text-[13.5px] opacity-90">Keep {item.label} at the top of “Worth a look” on the home page.</p>
      <button
        type="button"
        className="btn btn-dark mt-4 h-12 w-full"
        onClick={() => {
          const added = toggle(item);
          setMsg(added ? 'Added. Your watchlist lives in this browser.' : 'Removed from your watchlist.');
        }}
      >
        {on ? 'Remove from watchlist' : 'Add to watchlist'}
      </button>
      <p className="mt-3 text-[13px]" role="status">
        {msg}
      </p>
    </div>
  );
}
