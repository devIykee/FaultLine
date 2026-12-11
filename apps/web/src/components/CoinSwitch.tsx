import Link from 'next/link';
import { COINS } from '@/lib/currencies';

export function CoinSwitch({ coin, base }: { coin: string; base: string }) {
  return (
    <nav className="coins" aria-label="Coin">
      {COINS.map((c) => (
        <Link
          key={c.id}
          href={`${base}?coin=${c.id}`}
          aria-current={c.id === coin ? 'true' : undefined}
          scroll={false}
        >
          {c.label}
        </Link>
      ))}
    </nav>
  );
}
