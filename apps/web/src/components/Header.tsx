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
  section: 'home' | 'seismograph' | 'street-rate' | 'track-record' | 'other';
  journey?: JourneyProps;
  sample: boolean;
}) {
  return (
    <>
      <header className="topbar">
        <div className="flex h-[60px] items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Faultline home">
            <Logo />
            <b className="text-[22px] leading-none font-bold tracking-[-0.04em] max-[400px]:hidden">
              Faultline
            </b>
          </Link>
          <div className="flex items-center gap-3">
            {sample && (
              <span
                className="pill pill-sample"
                title="FIXTURE_MODE=1: recorded and generated data, not live"
              >
                Sample data
              </span>
            )}
            <Link href="/about" className="hidden text-[14px] text-ink-3 hover:text-ink min-[720px]:inline">
              How it works
            </Link>
            <ConnectWallet />
          </div>
        </div>
      </header>
      <nav className="tabs mt-2" aria-label="Sections">
        <Link href="/" aria-current={section === 'home' ? 'page' : undefined}>
          For you
        </Link>
        <Link href="/seismograph" aria-current={section === 'seismograph' ? 'page' : undefined}>
          Seismograph
        </Link>
        <Link href="/street-rate" aria-current={section === 'street-rate' ? 'page' : undefined}>
          Street Rate
        </Link>
        <Link href="/track-record" aria-current={section === 'track-record' ? 'page' : undefined}>
          Track record
        </Link>
      </nav>
      {vitals.length > 0 && (
        <dl
          className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13.5px] text-ink-3"
          aria-label="Right now"
        >
          {vitals.map((v, i) => (
            <div key={v.label} className="flex items-baseline gap-1.5">
              {i > 0 && (
                <span aria-hidden="true" className="mr-0.5">
                  ·
                </span>
              )}
              <dd className="font-semibold text-ink tabular-nums">
                {v.value}
                {v.unit && <span className="ml-0.5 font-normal text-ink-3">{v.unit}</span>}
              </dd>
              <dt>{v.label.toLowerCase()}</dt>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-5 mb-9">{journey && <JourneyBar {...journey} />}</div>
    </>
  );
}

export function Footer({ sample, extra }: { sample: boolean; extra?: string }) {
  return (
    <footer className="mt-16 flex flex-col justify-between gap-2 border-t border-rule pt-6 text-[13px] text-ink-3 min-[720px]:flex-row">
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
