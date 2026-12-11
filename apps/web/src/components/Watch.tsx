'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useWatchlist } from '@/lib/watchlist';
import { useToast } from './Chrome';
import { Icon } from './ui';

type Item = { key: string; label: string; href: string };

function useWatch(item: Item) {
  const { has, toggle } = useWatchlist();
  const toast = useToast();
  const on = has(item.key);
  const flip = () => {
    const added = toggle(item);
    toast(added ? `Watching ${item.label}` : `Removed ${item.label} from your watchlist`, () => toggle(item));
    return added;
  };
  return { on, flip };
}

/** "Watch" as a text button. */
export function WatchButton({
  item,
  label = 'Watch',
  className = 'btn btn-outline',
}: {
  item: Item;
  label?: string;
  className?: string;
  icon?: boolean;
}) {
  const { on, flip } = useWatch(item);
  return (
    <button type="button" className={className} aria-pressed={on} onClick={flip}>
      <StarIcon on={on} />
      {on ? 'Watching' : label}
    </button>
  );
}

/** The star in rows: fills with a short pop when added. */
export function WatchStar({ item }: { item: Item }) {
  const { on, flip } = useWatch(item);
  const [pop, setPop] = useState(0);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-pressed={on}
      aria-label={on ? `Stop watching ${item.label}` : `Watch ${item.label}`}
      onClick={(e) => {
        e.stopPropagation();
        flip();
        setPop((p) => p + 1);
      }}
    >
      <span key={pop} className={pop ? 'star-pop inline-flex' : 'inline-flex'}>
        <StarIcon on={on} />
      </span>
    </button>
  );
}

function StarIcon({ on }: { on: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3 4.3 13.3l.8-4.1L2 6.3l4.2-.5L8 2Z"
        fill={on ? 'var(--accent)' : 'none'}
        stroke={on ? 'var(--accent)' : 'currentColor'}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The Watch tab in the action panel: what it does, and where the list lives. */
export function WatchPanel({ item }: { item: Item }) {
  const { on, flip } = useWatch(item);
  return (
    <div>
      <p className="t-small text-ink-2">
        Add {item.label} to your watchlist. Watched signals sit at the top of Today, and the list lives on the{' '}
        <Link className="link" href="/watchlist">
          Watchlist
        </Link>{' '}
        page, in this browser only.
      </p>
      <button
        type="button"
        className={`btn mt-4 w-full ${on ? 'btn-outline' : 'btn-primary'}`}
        onClick={flip}
      >
        <StarIcon on={on} />
        {on ? 'Remove from watchlist' : `Add ${item.label} to your watchlist`}
      </button>
    </div>
  );
}

export function WatchIcon() {
  return <Icon name="star" />;
}
