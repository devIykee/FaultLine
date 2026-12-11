import type { ReactNode } from 'react';
import { env } from '@/server/env';
import { Footer, Header, type Vital } from './Header';
import type { JourneyProps } from './Journey';

export function Shell({
  children,
  vitals,
  section,
  journey,
  footerNote,
}: {
  children: ReactNode;
  vitals: Vital[];
  section: 'home' | 'seismograph' | 'street-rate' | 'track-record' | 'other';
  journey?: JourneyProps;
  footerNote?: string;
}) {
  return (
    <div className="app">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded-full focus:bg-white focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Header vitals={vitals} section={section} journey={journey} sample={env.fixture} />
      <main id="main">{children}</main>
      <Footer sample={env.fixture} extra={footerNote} />
    </div>
  );
}
