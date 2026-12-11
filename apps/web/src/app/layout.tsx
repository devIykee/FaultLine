import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AlertWatcher } from '@/components/AlertWatcher';
import { LiveProvider } from '@/components/Live';
import { WalletProvider } from '@/components/Wallet';
import { env } from '@/server/env';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Faultline', template: '%s – Faultline' },
  description:
    'Launch bursts on Solana and local price rifts for stablecoins, each recorded on Solana before the outcome.',
  metadataBase: new URL(process.env.PUBLIC_URL || 'http://localhost:3000'),
};
export const dynamic = 'force-dynamic';
export const viewport: Viewport = { themeColor: '#F4F4F2', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  // A missing database is a setup problem: say so plainly instead of a generic error (production hides thrown messages).
  const setup = !env.databaseUrl && !env.fixture;
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/Satoshi-Variable.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <WalletProvider>
          <LiveProvider>
            {setup ? (
              <main className="app grid min-h-[60vh] place-items-center px-6 py-16 text-center">
                <div className="max-w-[560px]">
                  <h1 className="page-title">Faultline isn't set up yet</h1>
                  <p className="mt-3 text-[15px] text-ink-2">
                    DATABASE_URL is not set. Set it, or run with FIXTURE_MODE=1 for sample data.
                  </p>
                </div>
              </main>
            ) : (
              children
            )}
            <AlertWatcher />
          </LiveProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
