import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

const config: NextConfig = {
  outputFileTracingRoot: root,
  transpilePackages: ['@faultline/core', '@faultline/db', '@faultline/coingecko', '@faultline/solana'],
  serverExternalPackages: ['@electric-sql/pglite', 'postgres', 'pino', 'ws'],
  // The workspace typechecks with `tsc -b` (pnpm check:fast); skip Next's second pass.
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  // The workspace packages are TypeScript sources imported with .js specifiers (NodeNext style).
  webpack(cfg) {
    cfg.resolve ??= {};
    cfg.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'], '.mjs': ['.mts', '.mjs'] };
    return cfg;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default config;
