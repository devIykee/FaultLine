import Link from 'next/link';
import type { ReactNode } from 'react';
import { JourneyBar, type JourneyProps } from './Journey';
import { Logo } from './Logo';
import { ConnectWallet } from './Wallet';

export interface Vital {
  label: string;
  value: ReactNode;
  unit?: string;
}

export function Header({
  vitals,
  section,
  journey,
  sample,
}: {
  vitals: Vital[];
  section: 'home' | 'seismograph' | 'street-rate' | 'other';
  journey?: JourneyProps;
  sample: boolean;
}) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-7 gap-y-4 min-[1100px]:grid min-[1100px]:grid-cols-[240px_1fr_auto]">
        <Link href="/" className="flex items-center gap-3" aria-label="Faultline home">
          <Logo />
          <span>
            <b className="block text-[19px] leading-[1.1] font-semibold tracking-[-0.02em]">Faultline</b>
            <small className="text-[10.5px] tracking-[0.06em] text-ink-3">Signals on Solana</small>
          </span>
        </Link>
        <dl
          className="order-3 grid w-full grid-cols-2 gap-x-6 gap-y-3 min-[720px]:flex min-[720px]:gap-11 min-[1100px]:order-none min-[1100px]:w-auto"
          aria-label="Right now"
        >
          {vitals.map((v) => (
            <div key={v.label} className="min-w-0 shrink-0">
              <dt className="mb-1.5 text-[12px] text-ink-3">{v.label}</dt>
              <dd className="flex items-baseline">
                <b className="num text-[26px] min-[720px]:text-[34px]">{v.value}</b>
                {v.unit && <span className="ml-1 text-[12px] text-ink-3">{v.unit}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center gap-2.5">
          {sample && (
            <span className="pill pill-sample" title="FIXTURE_MODE=1: recorded and generated data, not live">
              Sample data
            </span>
          )}
          <ConnectWallet />
        </div>
      </header>
      <div className="my-6 flex flex-col gap-4 min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:justify-between">
        <nav className="seg max-w-full overflow-x-auto" aria-label="Sections">
          <Link href="/" aria-current={section === 'home' ? 'page' : undefined}>
            Everything
          </Link>
          <Link href="/seismograph" aria-current={section === 'seismograph' ? 'page' : undefined}>
            Seismograph
          </Link>
          <Link href="/street-rate" aria-current={section === 'street-rate' ? 'page' : undefined}>
            Street Rate
          </Link>
        </nav>
        {journey && <JourneyBar {...journey} />}
      </div>
    </>
  );
}

export function Footer({ sample, extra }: { sample: boolean; extra?: string }) {
  return (
    <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-rule pt-5 text-[12.5px] text-ink-3 min-[720px]:flex-row">
      <span>
        <a
          className="link text-ink-2"
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
        >
          Data by CoinGecko API
        </a>
        . Every signal and its outcome is recorded on Solana.{' '}
        <Link className="link text-ink-2" href="/track-record">
          Track record
        </Link>
        <span aria-hidden="true">{'  '}</span>{' '}
        <Link className="link text-ink-2" href="/about">
          How it works
        </Link>
      </span>
      <span>
        {sample ? `Sample data.${extra ? ` ${extra}` : ''} ` : ''}Faultline shows data and estimates. It isn't
        financial advice.
      </span>
    </footer>
  );
}
