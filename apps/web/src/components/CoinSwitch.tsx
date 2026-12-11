import Link from 'next/link';
import { COINS } from '@/lib/currencies';

/** Coin segmented control: USDT, USDC, BTC, SOL. */
export function CoinSwitch({ coin, base, extra = '' }: { coin: string; base: string; extra?: string }) {
  return (
    <nav className="seg" aria-label="Coin">
      {COINS.map((c) => (
        <Link
          key={c.id}
          href={`${base}?coin=${c.id}${extra}`}
          aria-current={c.id === coin ? 'true' : undefined}
          scroll={false}
        >
          {c.label}
        </Link>
      ))}
    </nav>
  );
}
