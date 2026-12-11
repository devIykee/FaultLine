import type { Metadata } from 'next';
import { AlertsList } from '@/components/Lists';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = { title: 'Alerts' };

export default function Page() {
  return (
    <Shell>
      <h1 className="page-title">Alerts</h1>
      <p className="mt-2 max-w-[640px] t-body text-ink-2">
        Alerts fire in this browser while Faultline is open in a tab. Email and Telegram are coming.
      </p>
      <section className="card card-pad mt-6 max-w-[760px]" aria-label="Alerts">
        <AlertsList />
      </section>
    </Shell>
  );
}
