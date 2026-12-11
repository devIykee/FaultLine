'use client';

import { useState } from 'react';
import { CheckDraw, MorphText, Spinner } from './Tray';

type Result =
  | {
      status: 'match' | 'mismatch' | 'not_found' | 'no_memo';
      onChainMemo: string | null;
      expectedHash: string;
      onChainHash: string | null;
      slot: number | null;
      blockTime: number | null;
      explorer: string;
    }
  | { status: 'sample' | 'not_sent' }
  | { error: string };

const TEXT: Record<string, string> = {
  match: 'Match. The memo on Solana carries the hash of the payload above.',
  mismatch: "Mismatch. The memo on Solana doesn't match the payload above.",
  not_found: 'The transaction was not found on this cluster yet.',
  no_memo: 'The transaction has no Faultline memo.',
  sample: 'This is a sample receipt. Nothing was sent to Solana.',
  not_sent: 'Not sent to Solana yet. It is in the queue.',
};

/** Runs the server's check against the chain and shows the result. */
export function VerifyReceipt({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<Result | null>(null);
  async function go() {
    setBusy(true);
    try {
      const res = await fetch(`/api/receipts/${id}/verify`, { cache: 'no-store' });
      setR((await res.json()) as Result);
    } catch {
      setR({ error: "Couldn't reach Faultline. Try again in a minute." });
    } finally {
      setBusy(false);
    }
  }
  const ok = r && 'status' in r && r.status === 'match';
  return (
    <div>
      <button type="button" className="btn btn-dark h-11 px-5" onClick={go} disabled={busy}>
        {busy && <Spinner />}
        <MorphText
          text={busy ? 'Checking Solana' : r && 'status' in r ? 'Check again' : 'Check it on Solana'}
        />
      </button>
      <div aria-live="polite" className="mt-3 text-[13.5px]">
        {r && 'error' in r && <p className="callout">{r.error}</p>}
        {r && 'status' in r && (
          <>
            <div className="flex items-center gap-3">
              {ok && <CheckDraw size={30} />}
              <p className={ok ? 'font-[560] text-green-ink' : 'text-ink'}>{TEXT[r.status]}</p>
            </div>
            {'onChainMemo' in r && (
              <dl className="mt-3 grid grid-cols-[120px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
                <dt className="text-ink-3">On-chain memo</dt>
                <dd className="break-all font-mono text-[12px]">{r.onChainMemo ?? '—'}</dd>
                <dt className="text-ink-3">Slot</dt>
                <dd>{r.slot ?? '—'}</dd>
                <dt className="text-ink-3">Transaction</dt>
                <dd>
                  <a className="link" href={r.explorer} target="_blank" rel="noreferrer">
                    Open in Solscan
                  </a>
                </dd>
              </dl>
            )}
          </>
        )}
      </div>
    </div>
  );
}
