'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';
import { useWatchlist } from '@/lib/watchlist';
import { useToast } from './Chrome';
import { Time } from './Time';
import { EmptyState, Icon } from './ui';

/** /watchlist: everything starred in this browser. */
/** Where an empty list sends people: Street Rate, or the Seismograph while Street Rate is switched off. */
function Browse({ streetRate }: { streetRate: boolean }) {
  return streetRate ? (
    <Link className="btn btn-outline btn-sm" href="/street-rate">
      Browse Street Rate
    </Link>
  ) : (
    <Link className="btn btn-outline btn-sm" href="/seismograph">
      Open the Seismograph
    </Link>
  );
}

const visible = (href: string | undefined, streetRate: boolean) =>
  streetRate || !href?.startsWith('/street-rate');

export function WatchlistList({ streetRate = true }: { streetRate?: boolean }) {
  const { list: all, toggle } = useWatchlist();
  const list = all.filter((i) => visible(i.href, streetRate));
  const toast = useToast();
  if (!list.length)
    return (
      <EmptyState
        title="Nothing watched yet"
        line={`Star ${streetRate ? 'a country, an exchange or a burst' : 'a burst'} and it shows up here, in this browser only.`}
        action={<Browse streetRate={streetRate} />}
      />
    );
  return (
    <ul>
      {list.map((i) => (
        <li
          key={i.key}
          className="flex min-h-[52px] items-center justify-between gap-3 border-b border-rule last:border-0"
        >
          <span className="min-w-0">
            <Link className="t-small font-medium hover:underline" href={i.href}>
              {i.label}
            </Link>
            <span className="block t-caption text-ink-3">
              Added <Time ms={i.addedAt} mode="ago" />
            </span>
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Stop watching ${i.label}`}
            onClick={() => {
              toggle(i);
              toast(`Removed ${i.label} from your watchlist`, () => toggle(i));
            }}
          >
            <Icon name="trash" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** /alerts: every alert set in this browser. */
export function AlertsList({ streetRate = true }: { streetRate?: boolean }) {
  const [all, setList] = useState<AlertRule[]>([]);
  const list = all.filter((a) => visible(a.href, streetRate));
  const toast = useToast();
  useEffect(() => {
    const load = () => setList(readAlerts());
    load();
    window.addEventListener('faultline:alerts', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('faultline:alerts', load);
      window.removeEventListener('storage', load);
    };
  }, []);
  if (!list.length)
    return (
      <EmptyState
        title="No alerts set"
        line={`Open ${streetRate ? 'an exchange or a burst' : 'a burst'} and choose Alert. Alerts fire in this browser while Faultline is open.`}
        action={<Browse streetRate={streetRate} />}
      />
    );
  return (
    <ul>
      {list.map((a) => (
        <li
          key={a.id}
          className="flex min-h-[52px] items-center justify-between gap-3 border-b border-rule last:border-0"
        >
          <span className="min-w-0">
            {a.href ? (
              <Link className="t-small font-medium hover:underline" href={a.href}>
                {a.label}
              </Link>
            ) : (
              <span className="t-small font-medium">{a.label}</span>
            )}
            <span className="block t-caption text-ink-3">
              This browser. Set <Time ms={a.createdAt} mode="ago" />
            </span>
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Delete alert: ${a.label}`}
            onClick={() => {
              saveAlerts(readAlerts().filter((x) => x.id !== a.id));
              toast('Alert deleted', () => saveAlerts([...readAlerts(), a]));
            }}
          >
            <Icon name="trash" />
          </button>
        </li>
      ))}
    </ul>
  );
}
