import Link from 'next/link';
import { HeaderCounts, HeaderMenu, StatusStrip, TopNav } from './Chrome';
import { Logo } from './Logo';
import { ConnectWallet } from './Wallet';

/**
 * Global header (UX rebuild, section 5): sticky, 56 px on desktop and 52 px on phones. Logo left,
 * sections in the middle (a bottom tab bar on phones), alerts, watchlist and menu on the right. The
 * wallet is a secondary button: only the Route action needs it.
 */
export function Header({ sample, streetRate = true }: { sample: boolean; streetRate?: boolean }) {
  return (
    <header className="topbar">
      <div className="app !pb-0">
        <div className="flex h-[52px] items-center justify-between gap-3 min-[640px]:h-14">
          <Link href="/" className="flex min-h-[44px] items-center gap-2.5" aria-label="Faultline, Today">
            <Logo />
            <b className="text-[18px] leading-none font-medium tracking-[-0.02em] max-[379px]:sr-only">
              Faultline
            </b>
          </Link>
          <TopNav streetRate={streetRate} />
          <div className="flex items-center gap-1">
            {sample && (
              <span
                className="badge badge-warn mr-1"
                title="FIXTURE_MODE=1: recorded and generated data, not live"
              >
                Sample data
              </span>
            )}
            <HeaderCounts />
            <span className="ml-1 hidden min-[640px]:inline-flex">
              <ConnectWallet />
            </span>
            <HeaderMenu wallet={<ConnectWallet />} streetRate={streetRate} />
          </div>
        </div>
      </div>
      <StatusStrip sample={sample} />
    </header>
  );
}

export function Footer({ sample }: { sample: boolean }) {
  return (
    <footer className="mt-16 flex flex-col justify-between gap-2 border-t border-rule pt-6 t-label text-ink-3 min-[720px]:flex-row">
      <span>
        <a
          className="link text-ink-2"
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
        >
          Data by CoinGecko API
        </a>
        . Every call is recorded on Solana before its outcome.{' '}
        <Link className="link text-ink-2" href="/about">
          How it works
        </Link>
      </span>
      <span>
        {sample ? 'Sample data. ' : ''}Faultline shows data and estimates. It isn't financial advice.
      </span>
    </footer>
  );
}

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 t-label text-ink-3">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">/</span>}
            {it.href ? (
              <Link href={it.href} className="link text-ink-2">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
