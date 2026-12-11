import { formatInt } from '@faultline/core/format';
import type { Settings } from '@faultline/db';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { Time } from '@/components/Time';
import { adminEnabled, isAdmin } from '@/server/admin';
import { adminOverview } from '@/server/adminData';
import { getDb } from '@/server/db';
import { logout, setSetting } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };

const SWITCHES: { key: keyof Settings; title: string; on: string; off: string }[] = [
  {
    key: 'streetRateVisible',
    title: 'Street Rate on the site',
    on: 'Visitors see Street Rate: the nav tab, its pages and API, rifts and the globe on Today, its track record and About sections.',
    off: 'Hidden. Street Rate pages and API answer 404, links and Today cards are gone, and Today leads with the Seismograph. Receipts stay verifiable.',
  },
  {
    key: 'streetRateCollect',
    title: 'Street Rate data collection',
    on: 'The worker fetches prices, FX and snapshots and opens rifts. This costs CoinGecko credits.',
    off: 'Paused. The worker skips every Street Rate job within 30 s; the Seismograph keeps running.',
  },
];

const ago = (now: number, t: number | null) => {
  if (t == null) return 'never';
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 90
    ? `${s} s ago`
    : s < 5400
      ? `${Math.round(s / 60)} min ago`
      : `${(s / 3600).toFixed(1)} h ago`;
};

function Health({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="live-dot"
        data-state={ok == null ? 'stale' : ok ? 'live' : 'down'}
        aria-hidden="true"
      />
      <span className="sr-only">{ok == null ? 'Unknown: ' : ok ? 'OK: ' : 'Problem: '}</span>
      {children}
    </span>
  );
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule py-2.5 last:border-0">
      <span className="t-small text-ink-2">{label}</span>
      <span className="text-right">
        <b className="num t-small font-medium">{value}</b>
        {note && <span className="block t-caption text-ink-3">{note}</span>}
      </span>
    </div>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  if (!adminEnabled()) notFound();
  if (!(await isAdmin())) redirect('/admin/login');
  const { saved } = await searchParams;
  const o = await adminOverview(await getDb());
  const main = o.workers.find((w) => w.name === 'main') ?? o.workers[0];
  const ws = main?.status;
  const workerOk = main ? o.now - main.beatAt < 60_000 : false;
  const launchesOk = o.seismo.lastBin != null && o.now - o.seismo.lastBin < 5 * 60_000;
  const today = o.credits.days[0];
  const failingJobs = (ws?.jobs ?? []).filter((j) => j.lastError);
  const savedSwitch = SWITCHES.find((s) => s.key === saved);

  return (
    <div className="app">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-4">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="t-h2">Faultline admin</span>
          {o.env.fixture && <span className="badge badge-warn">Sample data</span>}
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn btn-outline btn-sm" href="/">
            Open the site
          </Link>
          <form action={logout}>
            <button type="submit" className="btn btn-outline btn-sm">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main id="main" className="pt-6">
        <h1 className="page-title">Admin</h1>
        <p className="mt-1 t-small text-ink-2">
          Updated <Time ms={o.now} mode="clock" />. Reload for fresh figures.
        </p>
        {savedSwitch && (
          <p className="note mt-4" role="status">
            Saved: {savedSwitch.title} is now {o.settings[savedSwitch.key] ? 'on' : 'off'}.
          </p>
        )}

        <section className="card card-pad mt-6" aria-labelledby="features">
          <h2 id="features" className="h2">
            Features
          </h2>
          <ul className="mt-2">
            {SWITCHES.map((s) => {
              const on = o.settings[s.key];
              return (
                <li
                  key={s.key}
                  className="flex flex-wrap items-center justify-between gap-4 border-b border-rule py-4 last:border-0"
                >
                  <div className="min-w-0 max-w-[620px]">
                    <h3 className="t-small font-medium">
                      {s.title}{' '}
                      <span className={`badge ml-1 ${on ? 'badge-high' : 'badge-muted'}`}>
                        {on ? 'On' : 'Off'}
                      </span>
                    </h3>
                    <p className="mt-1 t-caption text-ink-2">{on ? s.on : s.off}</p>
                  </div>
                  <form action={setSetting}>
                    <input type="hidden" name="key" value={s.key} />
                    <input type="hidden" name="value" value={on ? '0' : '1'} />
                    <button type="submit" className={`btn btn-sm ${on ? 'btn-outline' : 'btn-primary'}`}>
                      {on ? 'Turn off' : 'Turn on'}
                      <span className="sr-only">: {s.title}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
          {o.log.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer t-label text-ink-2">Recent changes</summary>
              <ul className="mt-2">
                {o.log.slice(0, 10).map((l) => (
                  <li key={`${l.at}-${l.key}`} className="t-caption text-ink-2">
                    <Time ms={l.at} mode="datetime" />:{' '}
                    {SWITCHES.find((s) => s.key === l.key)?.title ?? l.key} turned {l.value ? 'on' : 'off'}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <div className="mt-4 grid grid-cols-1 gap-4 min-[1000px]:grid-cols-2">
          <section className="card card-pad" aria-labelledby="health">
            <h2 id="health" className="h2">
              System health
            </h2>
            <div className="mt-2">
              <Stat
                label="Worker heartbeat"
                value={
                  <Health ok={main ? workerOk : false}>
                    {main ? ago(o.now, main.beatAt) : 'no worker yet'}
                  </Health>
                }
              />
              <Stat
                label="Launch stream"
                value={
                  <Health ok={ws?.socket ? ws.socket === 'open' : null}>{ws?.socket ?? 'unknown'}</Health>
                }
                note={ws?.g4Messages != null ? `${formatInt(ws.g4Messages)} messages since start` : undefined}
              />
              <Stat
                label="Last launches counted"
                value={<Health ok={launchesOk}>{ago(o.now, o.seismo.lastBin)}</Health>}
              />
              <Stat
                label="Street Rate snapshot"
                value={ago(o.now, o.street.lastSnapshot)}
                note={
                  ws?.streetRateCollect === false || !o.settings.streetRateCollect
                    ? 'Collection paused'
                    : 'Every 5 minutes'
                }
              />
              <Stat label="Rifts open" value={formatInt(o.street.riftsOpen)} />
              <Stat
                label="Polling slowdown"
                value={ws?.slowdown ? `×${ws.slowdown.factor}` : '—'}
                note={ws?.slowdown?.reasons.join('; ') || undefined}
              />
              <Stat
                label="REST queue, token-info queue"
                value={`${ws?.restQueue ?? '—'}, ${ws?.infoQueue ?? '—'}`}
              />
            </div>
            {failingJobs.length > 0 && (
              <div className="mt-3">
                <h3 className="t-label text-warn">Jobs with errors</h3>
                <ul className="mt-1">
                  {failingJobs.map((j) => (
                    <li key={j.name} className="t-caption text-ink-2">
                      <b className="font-medium">{j.name}</b>: {j.lastError}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {ws?.jobs && ws.jobs.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer t-label text-ink-2">All {ws.jobs.length} jobs</summary>
                <table className="tbl mt-2">
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th className="r">Last success</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ws.jobs.map((j) => (
                      <tr key={j.name}>
                        <td>{j.name}</td>
                        <td className="r text-ink-2">{ago(o.now, j.lastOkAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
          </section>

          <section className="card card-pad" aria-labelledby="seismo">
            <h2 id="seismo" className="h2">
              Seismograph
            </h2>
            <div className="mt-2">
              <Stat label="Launches, last hour" value={formatInt(o.seismo.launches1h)} />
              <Stat label="Launches, last 24 h" value={formatInt(o.seismo.launches24h)} />
              <Stat label="Bursts active now" value={formatInt(o.seismo.burstsActive)} />
              <Stat
                label="Bursts, 24 h and 7 days"
                value={`${formatInt(o.seismo.bursts24h)} and ${formatInt(o.seismo.bursts7d)}`}
              />
              <Stat label="Last burst" value={ago(o.now, o.seismo.lastBurst)} />
            </div>
            {o.bursts.length > 0 && (
              <div className="scroll-x mt-3">
                <table className="tbl min-w-[420px]">
                  <thead>
                    <tr>
                      <th>Recent bursts</th>
                      <th className="r">M</th>
                      <th className="r">Tokens, creators</th>
                      <th className="r">Detected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.bursts.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <Link className="link" href={`/seismograph/${b.id}`}>
                            {b.label}
                          </Link>{' '}
                          <span className="t-caption text-ink-3">{b.status}</span>
                        </td>
                        <td className="r num">{b.magnitude.toFixed(1)}</td>
                        <td className="r num">
                          {b.tokens}, {b.creators}
                        </td>
                        <td className="r text-ink-2">{ago(o.now, b.at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card card-pad" aria-labelledby="credits">
            <h2 id="credits" className="h2">
              CoinGecko usage
            </h2>
            <div className="mt-2">
              <Stat
                label="Today"
                value={today ? `${formatInt(today.credits)} credits` : '—'}
                note={
                  today
                    ? `${formatInt(today.rest)} REST calls, ${formatInt(today.ws)} stream messages`
                    : undefined
                }
              />
              <Stat
                label="Monthly calls left"
                value={o.credits.monthlyRemaining != null ? formatInt(o.credits.monthlyRemaining) : '—'}
                note={
                  [
                    o.credits.plan,
                    o.credits.monthlyLimit != null ? `of ${formatInt(o.credits.monthlyLimit)}` : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || undefined
                }
              />
            </div>
            {o.credits.days.length > 1 && (
              <table className="tbl mt-3">
                <thead>
                  <tr>
                    <th>Day (UTC)</th>
                    <th className="r">Credits</th>
                    <th className="r">REST</th>
                    <th className="r">Stream</th>
                  </tr>
                </thead>
                <tbody>
                  {o.credits.days.map((d) => (
                    <tr key={d.day}>
                      <td>{d.day}</td>
                      <td className="r num">{formatInt(d.credits)}</td>
                      <td className="r num">{formatInt(d.rest)}</td>
                      <td className="r num">{formatInt(d.ws)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="card card-pad" aria-labelledby="receipts">
            <h2 id="receipts" className="h2">
              Receipts
            </h2>
            <div className="mt-2">
              <Stat label="Recorded" value={formatInt(o.receipts.total)} />
              <Stat
                label="Waiting to send"
                value={<Health ok={o.receipts.pending < 5}>{formatInt(o.receipts.pending)}</Health>}
              />
              <Stat
                label="Failed"
                value={<Health ok={o.receipts.failed === 0}>{formatInt(o.receipts.failed)}</Health>}
              />
              <Stat
                label="Signer"
                value={ws?.receipts?.enabled ? 'Enabled' : 'Disabled'}
                note={ws?.receipts?.lastError ?? `Cluster: ${o.env.receiptsCluster}`}
              />
            </div>
            {o.receipts.recent.length > 0 && (
              <div className="scroll-x mt-3">
                <table className="tbl min-w-[420px]">
                  <thead>
                    <tr>
                      <th>Latest</th>
                      <th>Status</th>
                      <th className="r">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.receipts.recent.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <Link className="link" href={`/receipts/${r.id}`}>
                            {r.kind === 'burst' ? 'Burst' : 'Rift'}
                          </Link>
                        </td>
                        <td className="text-ink-2">
                          {r.status}
                          {r.attempts > 1 ? `, ${r.attempts} tries` : ''}
                          {r.error && <span className="block t-caption text-warn">{r.error}</span>}
                        </td>
                        <td className="r text-ink-2">{ago(o.now, r.at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <section className="card card-pad mt-4" aria-labelledby="config">
          <h2 id="config" className="h2">
            Configuration
          </h2>
          <p className="sub">Whether each variable is set. Values are never shown.</p>
          <div className="mt-2 grid grid-cols-1 gap-x-8 min-[720px]:grid-cols-2">
            <Stat label="Mode" value={o.env.fixture ? 'Sample data (FIXTURE_MODE=1)' : 'Live'} />
            <Stat label="Public URL" value={o.env.publicUrl} />
            <Stat label="Receipts cluster" value={o.env.receiptsCluster} />
            <Stat label="ATTESTOR_ADDRESS" value={o.env.attestorSet ? 'Set' : 'Not set'} />
            <Stat label="COINGECKO_API_KEY (web)" value={o.env.coingeckoKeySet ? 'Set' : 'Not set'} />
            <Stat label="JUPITER_API_KEY (web)" value={o.env.jupiterKeySet ? 'Set' : 'Not set'} />
          </div>
        </section>
      </main>
    </div>
  );
}
