import 'server-only';
import { ImageResponse } from 'next/og';
import type { ReactNode } from 'react';
import { env } from './env';

const INK = '#111111';
const INK3 = '#6e6e6a';
const RULE = '#e9e9e6';

/**
 * Share images in the direction C style: off-white canvas, one hairline white card, big numbers.
 * `square` gives the 600 x 600 Blink icon; otherwise the 1200 x 630 link preview.
 */
export function shareImage({
  kicker,
  dot,
  title,
  value,
  lines,
  square,
}: {
  kicker: string;
  dot: string;
  title: string;
  value: string;
  lines: string[];
  square: boolean;
}) {
  const [w, h] = square ? [600, 600] : [1200, 630];
  const pad = square ? 32 : 48;
  const row = (children: ReactNode) => (
    <div style={{ display: 'flex', alignItems: 'center' }}>{children}</div>
  );
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#f4f4f2', padding: pad }}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          background: '#ffffff',
          border: `2px solid ${RULE}`,
          borderRadius: 28,
          padding: square ? 32 : 48,
          color: INK,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {row(
            <>
              <div style={{ width: 16, height: 16, borderRadius: 4, background: dot, marginRight: 14 }} />
              <div style={{ fontSize: square ? 24 : 28, color: INK3 }}>{kicker}</div>
            </>,
          )}
          <div style={{ fontSize: square ? 40 : 54, marginTop: 14, letterSpacing: -1.5 }}>{title}</div>
          <div style={{ fontSize: square ? 108 : 128, marginTop: 2, letterSpacing: -5, lineHeight: 1 }}>
            {value}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {lines.map((l) => (
            <div key={l} style={{ fontSize: square ? 21 : 26, color: INK3, marginTop: 4 }}>
              {l}
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              flexDirection: square ? 'column' : 'row',
              justifyContent: 'space-between',
              borderTop: `2px solid ${RULE}`,
              marginTop: 18,
              paddingTop: 14,
              fontSize: square ? 20 : 24,
            }}
          >
            <div style={{ display: 'flex', fontWeight: 700 }}>Faultline</div>
            <div style={{ display: 'flex', color: INK3 }}>
              {env.fixture ? 'Sample data. ' : ''}Data by CoinGecko API
            </div>
          </div>
        </div>
      </div>
    </div>,
    { width: w, height: h, headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
