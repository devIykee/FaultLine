import { formatInt } from '@faultline/core/format';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { margin, pctOf } from '@/components/TrackTable';
import { currency } from '@/lib/currencies';
import { getDb } from '@/server/db';
import { streetRateVisible } from '@/server/features';
import { type Rate, trackRecord, vitals } from '@/server/queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Track record',
  description: "How Faultline's calls have turned out, with sample sizes and margins of error.",
};

function Figure({ label, r, note, digits = 0 }: { label: string; r: Rate; note?: string; digits?: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule py-3 last:border-0">
      <span className="text-[14px]">{label}</span>
      <span className="text-right">
        {r.n ? (
          <>
            <b className="num text-[20px] font-medium">{pctOf(r.p, digits)}</b>{' '}
            <span className="text-ink-3">{margin(r)}</span>
            {r.method === 'wilson' && <sup className="text-ink-3">*</sup>}
          </>
        ) : (
          <span className="text-ink-3">Not scored yet</span>
        )}
        <span className="ml-3 text-[12.5px] text-ink-3">n = {formatInt(r.n)}</span>
        {note && <span className="block text-[12.5px] text-ink-3">{note}</span>}
      </span>
    </div>
  );
}

const mins = (m: number | null) =>
  m == null ? '—' : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`;

export default async function TrackRecordPage() {
  const db = await getDb();
  const now = Date.now();
  const [t, v, showStreet] = await Promise.all([trackRecord(db, now), vitals(db, now), streetRateVisible()]);
  const s = t.seismo;
  const r = t.street;
  const magMax = Math.max(1, ...s.magnitudes.map((m) => m.count));
  const anyWilson = [
    s.trended,
    s.graduated,
    s.baseRate,
    ...(showStreet ? [r.stillOpen, r.aboveAfterHour, ...r.perCurrency] : []),
  ].some((x) => x.method === 'wilson');
  return (
    <Shell>
      <h1 className="page-title">Track record</h1>
      <p className="mt-2 max-w-[680px] text-[15px] text-ink-2">
        Every call is scored against rules written into its Solana receipt when it was published. Each figure
        shows its sample size and its margin of error at 95%.
      </p>
      <div className={`mt-6 grid grid-cols-1 gap-5 ${showStreet ? 'min-[1000px]:grid-cols-2' : ''}`}>
        <section className="card px-[22px] py-5" aria-labelledby="s">
          <h2 id="s" className="h2">
            Seismograph
          </h2>
          <p className="sub">{formatInt(s.published)} bursts published.</p>
          <div className="mt-2">
            <Figure label="Trended on GeckoTerminal within 6 hours" r={s.trended} />
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule py-3">
              <span className="text-[14px]">Lead time before trending, median</span>
              <span className="text-right">
                <b className="num text-[20px] font-medium">{mins(s.lead.median)}</b>
                <span className="ml-3 text-[12.5px] text-ink-3">
                  {s.lead.n ? `middle half ${mins(s.lead.q1)} to ${mins(s.lead.q3)}, ` : ''}n = {s.lead.n}
                </span>
              </span>
            </div>
            <Figure label="Originals that graduated within 24 hours" r={s.graduated} digits={1} />
            <Figure
              label="Pump.fun launches from the same hours that graduated"
              r={s.baseRate}
              digits={1}
              note="The base rate, for comparison"
            />
          </div>
          <h3 className="mt-5 text-[13px] font-medium">Magnitudes</h3>
          <ul className="mt-2 flex flex-col gap-1.5" aria-label="Bursts by magnitude">
            {s.magnitudes.map((m) => (
              <li key={m.m} className="grid grid-cols-[52px_1fr_44px] items-center gap-3 text-[13px]">
                <span>M{m.m}</span>
                <span
                  className="h-2.5 rounded-full bg-green"
                  style={{ width: `${(m.count / magMax) * 100}%` }}
                  aria-hidden="true"
                />
                <span className="text-right text-ink-2">{formatInt(m.count)}</span>
              </li>
            ))}
            {s.magnitudes.length === 0 && <li className="text-[13px] text-ink-3">No bursts yet.</li>}
          </ul>
        </section>

        {showStreet && (
          <section className="card px-[22px] py-5" aria-labelledby="r">
            <h2 id="r" className="h2">
              Street Rate
            </h2>
            <p className="sub">
              {formatInt(r.snapshots)} premium snapshots from {formatInt(r.observations)} exchange prices.
            </p>
            <div className="mt-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule py-3">
                <span className="text-[14px]">Rifts opened and closed</span>
                <span>
                  <b className="num text-[20px] font-medium">
                    {formatInt(r.opened)} and {formatInt(r.closed)}
                  </b>
                  <span className="ml-3 text-[12.5px] text-ink-3">
                    {formatInt(r.persistent)} lasted over a day
                  </span>
                </span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule py-3">
                <span className="text-[14px]">How long closed rifts lasted, median</span>
                <span>
                  <b className="num text-[20px] font-medium">{mins(r.medianDuration.median)}</b>
                  <span className="ml-3 text-[12.5px] text-ink-3">
                    {r.medianDuration.n
                      ? `middle half ${mins(r.medianDuration.q1)} to ${mins(r.medianDuration.q3)}, `
                      : ''}
                    n = {r.medianDuration.n}
                  </span>
                </span>
              </div>
              <Figure label="Rifts still open" r={r.stillOpen} />
              <Figure label="Still over $10 net an hour after opening" r={r.aboveAfterHour} />
            </div>
            <h3 className="mt-5 text-[13px] font-medium">Snapshots with over $10 net on $1,000, USDT</h3>
            <div className="scroll-x mt-2">
              <table className="tbl min-w-[380px]">
                <thead>
                  <tr>
                    <th>Currency</th>
                    <th className="r">Share</th>
                    <th className="r">Sample</th>
                  </tr>
                </thead>
                <tbody>
                  {r.perCurrency.map((x) => (
                    <tr key={x.fiat}>
                      <td>
                        {currency(x.fiat).country} <span className="text-ink-3">{x.fiat}</span>
                      </td>
                      <td className="r">
                        {pctOf(x.p)} <span className="text-ink-3">{margin(x)}</span>
                      </td>
                      <td className="r text-ink-3">n = {formatInt(x.n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      <section className="card mt-5 px-[22px] py-5" aria-labelledby="rc">
        <h2 id="rc" className="h2">
          Receipts
        </h2>
        <p className="sub">{formatInt(t.receipts.total)} recorded on Solana. The latest 20:</p>
        <div className="scroll-x mt-3">
          <table className="tbl min-w-[520px]">
            <thead>
              <tr>
                <th>Call</th>
                <th>Status</th>
                <th>When</th>
                <th className="r">Check</th>
              </tr>
            </thead>
            <tbody>
              {t.receipts.last
                .filter((x) => showStreet || x.kind === 'burst')
                .map((x) => (
                  <tr key={x.id}>
                    <td>
                      {x.kind === 'burst' ? (
                        <Link className="link" href={`/seismograph/${x.refId}`}>
                          Burst
                        </Link>
                      ) : (
                        'Rift'
                      )}
                    </td>
                    <td className="text-ink-2">
                      {x.cluster === 'sample'
                        ? 'Sample'
                        : x.status === 'confirmed'
                          ? `Confirmed on ${x.cluster}`
                          : x.status}
                    </td>
                    <td className="text-ink-2">
                      <Time ms={x.at} mode="datetime" />
                    </td>
                    <td className="r">
                      <Link className="link" href={`/receipts/${x.id}`}>
                        Verify
                      </Link>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-5 max-w-[760px] text-[13px] text-ink-2" aria-label="How these figures work">
        <p>
          Margins of error are at 95%: ±1.96·√(p(1−p)/n). That is about ±10 points at n = 100 and ±3 at n =
          1,000.
          {anyWilson
            ? ' * Where n is under 100, or the share is near 0% or 100%, the Wilson interval is used instead.'
            : ''}
        </p>
        <p className="mt-2">
          Logging began when the production worker first ran
          {t.loggingSince ? (
            <>
              , on <Time ms={t.loggingSince} mode="date" />
            </>
          ) : (
            ''
          )}
          . Calls younger than their horizon (6 hours for trending, 24 hours for graduation
          {showStreet ? ', 1 hour for rifts' : ''}) are left out until they can be scored.
        </p>
      </section>
    </Shell>
  );
}
