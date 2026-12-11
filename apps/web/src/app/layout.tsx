import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import Script from 'next/script';
import type { ReactNode } from 'react';
import { AlertWatcher } from '@/components/AlertWatcher';
import { THEME_SCRIPT, ToastProvider } from '@/components/Chrome';
import { LiveProvider } from '@/components/Live';
import { WalletProvider } from '@/components/Wallet';
import { env } from '@/server/env';
import { streetRateVisible } from '@/server/features';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const street = await streetRateVisible();
  return {
    title: { default: 'Faultline', template: '%s – Faultline' },
    description: `${street ? 'Price gaps and launch bursts' : 'Solana launch bursts, found as they form'}. Each call is written to Solana before its outcome.`,
    metadataBase: new URL(process.env.PUBLIC_URL || 'http://localhost:3000'),
  };
}
export const dynamic = 'force-dynamic';
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F4F1' },
    { media: '(prefers-color-scheme: dark)', color: '#0C0C0D' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // A missing database is a setup problem: say so plainly instead of a generic error (production hides thrown messages).
  const setup = !env.databaseUrl && !env.fixture;
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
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
        {/* Sets the saved theme before first paint, so there is no flash. Through next/script, not a
            raw <script> in <head>: a raw one made streamed metadata land in the body (hydration errors). */}
        <Script id="theme" strategy="beforeInteractive" nonce={nonce}>
          {THEME_SCRIPT}
        </Script>
        <WalletProvider>
          <LiveProvider>
            <ToastProvider>
              {setup ? (
                <main className="app grid min-h-[60vh] place-items-center px-6 py-16 text-center">
                  <div className="max-w-[560px]">
                    <h1 className="page-title">Faultline isn't set up yet</h1>
                    <p className="mt-3 t-body text-ink-2">
                      DATABASE_URL is not set. Set it, or run with FIXTURE_MODE=1 for sample data.
                    </p>
                  </div>
                </main>
              ) : (
                children
              )}
              <AlertWatcher />
            </ToastProvider>
          </LiveProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
