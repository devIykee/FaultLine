import type { ReactNode } from 'react';
import { env } from '@/server/env';
import { BottomNav } from './Chrome';
import { Footer, Header } from './Header';

/** The page frame: header with status strip, main content, footer, and the phone tab bar. */
export function Shell({ children }: { children: ReactNode }) {
  // One wrapping element: Next streams late metadata tags beside the page, and a bare fragment
  // here lets them land where React expects the skip link (an intermittent hydration error).
  return (
    <div className="contents">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-[6px] focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Header sample={env.fixture} />
      <div className="app">
        <main id="main" className="page-fade pt-6 min-[640px]:pt-8">
          {children}
        </main>
        <Footer sample={env.fixture} />
      </div>
      <BottomNav />
    </div>
  );
}
