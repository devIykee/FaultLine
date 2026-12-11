import type { Metadata } from 'next';
import { WatchlistList } from '@/components/Lists';
import { Shell } from '@/components/Shell';
import { streetRateVisible } from '@/server/features';

export const metadata: Metadata = { title: 'Watchlist' };

export const dynamic = 'force-dynamic';

export default async function Page() {
  const streetRate = await streetRateVisible();
  return (
    <Shell>
      <h1 className="page-title">Watchlist</h1>
      <p className="mt-2 max-w-[640px] t-body text-ink-2">
        Countries, exchanges and bursts you starred. Stored in this browser only.
      </p>
      <section className="card card-pad mt-6 max-w-[760px]" aria-label="Watchlist">
        <WatchlistList streetRate={streetRate} />
      </section>
    </Shell>
  );
}
