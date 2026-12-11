'use client';
import Link from 'next/link';
import { useWatchlist } from '@/lib/watchlist';
import type { FeedItem } from '@/server/types';
import { Time } from './Time';
import { WatchButton } from './Watch';

const KIND = {
  burst: { label: 'Launch burst', pill: 'pill-green', dot: 'bg-green', cta: 'See the burst' },
  rift: { label: 'Price rift', pill: 'pill-coral', dot: 'bg-coral', cta: 'See the rift' },
  lasting: { label: 'Lasting rift', pill: 'pill-coral', dot: 'bg-coral', cta: 'See the rift' },
} as const;

export function ReceiptLine({ receipt, kind }: { receipt: FeedItem['receipt']; kind: string }) {
  if (!receipt) return null;
  return (
    <div className="mt-3.5 flex items-center gap-1.5 border-t border-rule pt-3 text-[12px] text-ink-3">
      <span className={`dot ${receipt.status === 'confirmed' ? 'bg-green' : 'bg-bars'}`} />
      {receipt.status === 'confirmed' && receipt.confirmedAt ? (
        <Link href={`/receipts/${receipt.id}`} className="hover:underline">
          Recorded on Solana at{' '}
          <Time
            ms={receipt.confirmedAt}
            mode={Date.now() - receipt.confirmedAt > 86_400_000 ? 'datetime' : 'clock'}
          />
        </Link>
      ) : (
        <span>Recording on Solana</span>
      )}
      <span className="sr-only"> ({kind})</span>
    </div>
  );
}

function Card({ it, watched }: { it: FeedItem; watched: boolean }) {
  const k = KIND[it.kind];
  return (
    <article className="card p-5" data-testid="worth-card" data-key={it.key}>
      <div className="flex items-center justify-between">
        <span className={`pill ${k.pill}`}>
          <span className={`dot ${k.dot}`} />
          {k.label}
        </span>
        <span className="text-[12.5px] text-ink-3">
          {watched ? 'Watching, ' : ''}
          <Time ms={it.at} mode="ago" />
        </span>
      </div>
      <h3 className="mt-3.5 text-[20px] font-medium tracking-[-0.02em]">{it.title}</h3>
      <div className="my-2.5 flex items-baseline gap-2.5">
        <b className="num text-[52px]">{it.value}</b>
        {it.unit && <span className="text-ink-3">{it.unit}</span>}
      </div>
      <p className="text-[13.5px] text-ink-2">{it.why}</p>
      <div className="mt-4 flex items-center gap-2">
        <Link className="btn btn-dark !min-h-[42px] !px-4 !text-[13px]" href={it.href}>
          {k.cta}
        </Link>
        <WatchButton
          item={{ key: it.key, label: it.title, href: it.href }}
          className="btn btn-ghost !min-h-[42px] !px-4 !text-[13px]"
        />
      </div>
      <ReceiptLine receipt={it.receipt} kind={k.label} />
    </article>
  );
}

/** "Worth a look": newest first from both apps, with watched items pinned on top (B12). */
export function WorthALook({ items, emptyText }: { items: FeedItem[]; emptyText: string }) {
  const { list } = useWatchlist();
  const watchedKeys = new Set(list.map((w) => w.key));
  // Watched markets (token or exchange) pin their signal too.
  const watchedHrefs = list.map((w) => w.href);
  const isWatched = (it: FeedItem) =>
    watchedKeys.has(it.key) || watchedHrefs.some((h) => h.startsWith(it.href.split('?')[0]!));
  const sorted = [...items].sort((a, b) => Number(isWatched(b)) - Number(isWatched(a)));
  const missing = list.filter(
    (w) =>
      !items.some((it) => it.key === w.key) && !items.some((it) => w.href.startsWith(it.href.split('?')[0]!)),
  );
  return (
    <div className="flex flex-col gap-4">
      {missing.length > 0 && (
        <article className="card p-5">
          <h3 className="text-[13px] font-semibold">Your watchlist</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-[13.5px]">
            {missing.map((w) => (
              <li key={w.key}>
                <Link className="link" href={w.href}>
                  {w.label}
                </Link>
              </li>
            ))}
          </ul>
        </article>
      )}
      {sorted.map((it) => (
        <Card key={it.key} it={it} watched={isWatched(it)} />
      ))}
      {!items.length && <p className="card p-5 text-ink-2">{emptyText}</p>}
    </div>
  );
}
