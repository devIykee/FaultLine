import Link from 'next/link';
import type { ReceiptInfo } from '@/server/types';
import { Time } from './Time';

/** "Burst recorded on Solana at 17:19:41. View receipt" (or "Recording on Solana" before it confirms). */
export function ReceiptNote({ receipt, what, light = false }: { receipt: ReceiptInfo | null; what: string; light?: boolean }) {
  if (!receipt) return null;
  const cls = light ? 'text-[12.5px] opacity-85' : 'text-[12.5px] text-ink-3';
  if (receipt.status !== 'confirmed' || !receipt.confirmedAt)
    return (
      <p className={cls}>
        <span className="dot mr-1.5 bg-bars" />
        Recording on Solana.{' '}
        <Link className="link" href={`/receipts/${receipt.id}`}>
          View receipt
        </Link>
      </p>
    );
  return (
    <p className={cls}>
      <span className={`dot mr-1.5 ${light ? 'bg-white' : 'bg-green'}`} />
      {what} recorded on Solana at <Time ms={receipt.confirmedAt} mode={Date.now() - receipt.confirmedAt > 86_400_000 ? 'datetime' : 'seconds'} />.{' '}
      <Link className="link" href={`/receipts/${receipt.id}`}>
        View receipt
      </Link>
    </p>
  );
}
