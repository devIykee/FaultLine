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
    <div className="mt-3 flex items-center gap-1.5 text-[12.5px] text-ink-3">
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
    <article className="feed-item" data-testid="worth-card" data-key={it.key}>
      <div className="flex items-center gap-2 text-[13px] text-ink-3">
        <span className={`dot ${k.dot}`} />
        <span className="font-[560] text-ink-2">{k.label}</span>
        <span aria-hidden>·</span>
        <Time ms={it.at} mode="ago" />
        {watched && (
          <>
            <span aria-hidden>·</span>
            <span>Watching</span>
          </>
        )}
      </div>
      <h3 className="mt-2 text-[22px] leading-[1.25] font-bold tracking-[-0.02em]">
        <Link href={it.href} className="hover:underline">
          {it.title}{' '}
          <span className="num font-[560] text-ink-3">
            {it.value}
            {it.unit ? ` ${it.unit}` : ''}
          </span>
        </Link>
      </h3>
      <p className="mt-1.5 text-[16px] leading-[1.55] text-ink-2">{it.why}</p>
      <div className="next-step mt-4">
        <div className="min-w-0">
          <p className="text-[12px] font-[560] tracking-[0.04em] text-ink-3 uppercase">Next step</p>
          <p className="mt-0.5 text-[15px] font-[560]">{it.next.action}</p>
          <p className="mt-1 text-[13.5px] text-ink-3">
            <span className="text-ink-2">What to expect:</span> {it.next.expect}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link className="btn btn-green !min-h-[40px] !px-4 !text-[13.5px]" href={it.href}>
            {k.cta}
          </Link>
          <WatchButton
            item={{ key: it.key, label: it.title, href: it.href }}
            className="btn btn-ghost !min-h-[40px] !px-4 !text-[13.5px]"
          />
        </div>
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
    <div className="flex flex-col">
      {missing.length > 0 && (
        <article className="feed-item">
          <h3 className="text-[13px] font-[560] text-ink-2">Your watchlist</h3>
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
      {!items.length && <p className="feed-item text-ink-2">{emptyText}</p>}
    </div>
  );
}
