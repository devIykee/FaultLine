import Link from 'next/link';
import type { VerifyOutcome } from '@/server/verify';
import { Icon } from './ui';

/**
 * "Recorded on Solana, verified" with a check, or "Not verified" in amber, or a red failure.
 * The verdict comes from the shared verifier, the same one the receipt page and Track record use.
 */
export function ReceiptChip({
  id,
  verdict,
  cluster,
}: {
  id: string;
  verdict: VerifyOutcome | null | undefined;
  cluster?: string;
}) {
  const s = verdict?.state ?? 'unchecked';
  const net = cluster === 'devnet' ? ' devnet' : '';
  const body =
    s === 'verified' ? (
      <span className="badge badge-gain">
        <Icon name="check" size={12} />
        Recorded on Solana{net}, verified
      </span>
    ) : s === 'failed' ? (
      <span className="badge badge-loss">
        <Icon name="x" size={12} />
        Could not verify
      </span>
    ) : s === 'sample' ? (
      <span className="badge badge-muted">Sample receipt</span>
    ) : s === 'pending' ? (
      <span className="badge badge-warn">
        <Icon name="info" size={12} />
        Recording on Solana
      </span>
    ) : (
      <span className="badge badge-warn">
        <Icon name="info" size={12} />
        Not verified yet
      </span>
    );
  return (
    <Link
      href={`/receipts/${id}`}
      className="inline-flex min-h-[32px] items-center rounded-[6px] hover:opacity-80"
      title={verdict?.reason ?? 'Open the receipt'}
    >
      {body}
      <span className="sr-only">. Open the receipt.</span>
    </Link>
  );
}
