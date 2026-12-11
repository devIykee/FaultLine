import { type NextRequest, NextResponse } from 'next/server';

/** The public RPC host, so a browser wallet flow can reach it. Nothing else outside the site is allowed. */
function rpcSources(): string {
  const raw = process.env.NEXT_PUBLIC_SOLANA_RPC_URL;
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return ` https://${u.host} wss://${u.host}`;
  } catch {
    return '';
  }
}

/**
 * Content-Security-Policy with a fresh nonce per request (Next.js applies it to its own scripts).
 * Style attributes need 'unsafe-inline': nonces don't cover them, and charts size themselves with them.
 * CSP_REPORT_ONLY=1 ships the same policy as Report-Only, if it ever breaks a wallet.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${rpcSources()}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  const header =
    process.env.CSP_REPORT_ONLY === '1' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy';
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  // Next.js reads the nonce from this request header while rendering, whichever header ships.
  requestHeaders.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(header, policy);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|fonts|favicon.ico|icon|apple-icon).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
