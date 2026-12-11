import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { Time } from '@/components/Time';
import { VerifyReceipt } from '@/components/VerifyReceipt';
import { getDb } from '@/server/db';
import { streetRateVisible } from '@/server/features';
import { receiptPage, vitals } from '@/server/queries';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Receipt' };

/** Canonical JSON with sorted keys, indented for reading. The hash is over the compact form. */
function pretty(v: unknown, d = 0): string {
  const pad = '  '.repeat(d + 1);
  if (Array.isArray(v))
    return v.length ? `[\n${v.map((x) => pad + pretty(x, d + 1)).join(',\n')}\n${'  '.repeat(d)}]` : '[]';
  if (v && typeof v === 'object') {
    const ks = Object.keys(v).sort();
    return ks.length
      ? `{\n${ks.map((k) => `${pad}${JSON.stringify(k)}: ${pretty((v as Record<string, unknown>)[k], d + 1)}`).join(',\n')}\n${'  '.repeat(d)}}`
      : '{}';
  }
  return JSON.stringify(v);
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const db = await getDb();
  const [r, v, showStreet] = await Promise.all([receiptPage(db, id), vitals(db), streetRateVisible()]);
  if (!r) notFound();
  const p = r.payload ?? {};
  const back =
    r.kind === 'burst' ? (
      <Link className="link" href={`/seismograph/${r.refId}`}>
        See the burst
      </Link>
    ) : showStreet && typeof p.fiat === 'string' ? (
      <Link
        className="link"
        href={`/street-rate/${p.fiat.toLowerCase()}${p.coin && p.coin !== 'tether' ? `?coin=${String(p.coin)}` : ''}`}
      >
        See the rift
      </Link>
    ) : null;
  return (
    <Shell>
      <h1 className="page-title">{r.kind === 'burst' ? 'Burst receipt' : 'Rift receipt'}</h1>
      <p className="mt-2 max-w-[680px] text-[15px] text-ink-2">
        When Faultline publishes a call it writes a memo to Solana with the SHA-256 hash of the payload below,
        scoring rules included, so the call and its rules can't be changed afterwards. {back}
      </p>
      <div className="mt-6 grid grid-cols-1 gap-5 min-[1000px]:grid-cols-[minmax(0,1fr)_380px]">
        <section className="card min-w-0 px-[22px] py-5" aria-labelledby="pl">
          <h2 id="pl" className="h2">
            Payload
          </h2>
          <pre className="scroll-x mt-3 rounded-2xl bg-fill p-4 font-mono text-[12px] leading-relaxed">
            {pretty(p)}
          </pre>
          <dl className="mt-4 grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-[13px]">
            <dt className="text-ink-3">SHA-256</dt>
            <dd className="break-all font-mono text-[12px]">{r.hash}</dd>
            <dt className="text-ink-3">Memo</dt>
            <dd className="break-all font-mono text-[12px]">{r.memo}</dd>
            <dt className="text-ink-3">Cluster</dt>
            <dd>{r.cluster === 'sample' ? 'None, sample data' : r.cluster}</dd>
            <dt className="text-ink-3">Recorded</dt>
            <dd>
              {r.confirmedAt ? (
                <Time ms={r.confirmedAt} mode="datetime" />
              ) : r.status === 'failed' ? (
                'Failed, will retry'
              ) : (
                'In the queue'
              )}
            </dd>
          </dl>
        </section>
        <section className="card px-[22px] py-5" aria-labelledby="vf">
          <h2 id="vf" className="h2">
            Verify
          </h2>
          <p className="sub mb-4">
            Faultline reads the transaction from Solana, finds the memo and recomputes the hash from the
            payload.
          </p>
          <VerifyReceipt id={r.id} />
        </section>
      </div>
    </Shell>
  );
}
