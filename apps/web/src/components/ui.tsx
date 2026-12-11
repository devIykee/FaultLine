/**
 * Small building blocks shared by every page (UX rebuild, section 7): ConfidenceBadge, PremiumValue,
 * Term (a coined word with its definition), Sparkline, EmptyState, Icon. Server-renderable.
 */
import type { Confidence } from '@faultline/core/confidence';
import { formatPct, MINUS } from '@faultline/core/format';
import type { ReactNode } from 'react';

const GRADE = { high: 'High', medium: 'Medium', low: 'Low' } as const;

export function ConfidenceBadge({ c, showReason = false }: { c: Confidence; showReason?: boolean }) {
  const label = `${GRADE[c.grade]} confidence`;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="tip">
        <span
          className={`badge badge-${c.grade}`}
          // Focusable so keyboard users get the reason too.
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the badge opens its tooltip on focus
          tabIndex={0}
        >
          <GradeIcon grade={c.grade} />
          {GRADE[c.grade]}
          <span className="sr-only"> confidence: {c.reason}</span>
        </span>
        <span role="tooltip">
          <b className="font-medium">{label}.</b> {c.reason}.
        </span>
      </span>
      {showReason && <span className="t-label text-ink-3">{c.reason}</span>}
    </span>
  );
}

function GradeIcon({ grade }: { grade: Confidence['grade'] }) {
  // Three bars, filled by grade: the shape carries the grade without colour.
  const n = grade === 'high' ? 3 : grade === 'medium' ? 2 : 1;
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={i * 3.5}
          y={6 - i * 3}
          width="2.5"
          height={4 + i * 3}
          rx=".6"
          fill="currentColor"
          opacity={i < n ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

/** A premium with its sign always printed, amber above the global price and violet below. */
export function PremiumValue({
  p,
  digits = 1,
  className = '',
}: {
  p: number;
  digits?: number;
  className?: string;
}) {
  const tone = Math.abs(p) < 0.0005 ? 'text-ink-2' : p > 0 ? 'text-up-text' : 'text-down-text';
  return <span className={`num ${tone} ${className}`}>{formatPct(p, { sign: true, digits })}</span>;
}

/** Defined terms (UX rebuild, section 9): each coined word gets one tooltip. */
export const TERMS: Record<string, string> = {
  rift: 'A rift opens when a price gap leaves at least $10 per $1,000 after every cost, three five-minute snapshots in a row. It closes after three under $5.',
  burst:
    'A burst is when many different creators launch tokens on the same joke within minutes, well above that theme’s normal rate.',
  premium: 'How much more (+) or less (−) the coin costs in local money than its global price.',
  kept: 'What your amount leaves after the swap, spread, trading fee, withdrawal, network fees and slippage. Cash-out is separate.',
  magnitude: 'M3 means 10 times the theme’s normal launch rate. Each step is 10 times more: M4 is 100 times.',
  depth:
    'Dollars of selling it takes to move the price 2%. More depth means your trade moves the price less.',
  confidence:
    'High, Medium or Low, from how many exchanges agree, how deep their books are and how fresh the quotes are.',
  receipt:
    'A hash of the call and its scoring rules, written to Solana when the call is made, so neither can change later.',
};

export function Term({ k, children }: { k: keyof typeof TERMS; children: ReactNode }) {
  return (
    <span className="tip">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: focus shows the definition */}
      <span className="term" tabIndex={0}>
        {children}
      </span>
      <span role="tooltip">{TERMS[k]}</span>
    </span>
  );
}

/** A tiny line of the last 24 hours. Decorative: the value beside it carries the meaning. */
export function Sparkline({
  values,
  width = 72,
  height = 24,
  baseline = true,
}: {
  values: number[];
  width?: number;
  height?: number;
  baseline?: boolean;
}) {
  if (values.length < 2)
    return (
      <span className="inline-block t-caption text-ink-3" style={{ width }}>
        {'·'}
      </span>
    );
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const x = (i: number) => (i / (values.length - 1)) * (width - 2) + 1;
  const y = (v: number) => 2 + (1 - (v - lo) / span) * (height - 4);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const last = values[values.length - 1]!;
  const stroke = Math.abs(last) < 0.0025 ? 'var(--text-3)' : last > 0 ? 'var(--up)' : 'var(--down)';
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="block"
    >
      {baseline && <line x1="0" x2={width} y1={y(0)} y2={y(0)} stroke="var(--border)" strokeWidth="1" />}
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Empty state: what would appear here, why it's empty, and one action. */
export function EmptyState({ title, line, action }: { title: string; line: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-[8px] border border-dashed border-rule px-4 py-5">
      <p className="t-small font-medium">{title}</p>
      <p className="t-label text-ink-2">{line}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Icon({ name, size = 16 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

const ICONS = {
  check: <path d="m3.5 8.5 3 3 6-7" />,
  x: <path d="m4 4 8 8M12 4l-8 8" />,
  info: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.25V11M8 5h.01" />
    </>
  ),
  warn: (
    <>
      <path d="M8 2.5 14 13H2L8 2.5Z" />
      <path d="M8 6.5v3M8 11.25h.01" />
    </>
  ),
  bell: (
    <>
      <path d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3L4 11Z" />
      <path d="M6.5 14h3" />
    </>
  ),
  star: <path d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3 4.3 13.3l.8-4.1L2 6.3l4.2-.5L8 2Z" />,
  copy: (
    <>
      <rect x="5" y="5" width="8.5" height="8.5" rx="1.5" />
      <path d="M3 10.5V3.5A1 1 0 0 1 4 2.5h6.5" />
    </>
  ),
  external: <path d="M6.5 3.5H3.5v9h9v-3M9 2.5h4.5V7M13.5 2.5 7.5 8.5" />,
  chevron: <path d="m6 3.5 4.5 4.5L6 12.5" />,
  today: (
    <>
      <rect x="2.5" y="3" width="11" height="10.5" rx="1.5" />
      <path d="M2.5 6.5h11M5.5 1.5v3M10.5 1.5v3" />
    </>
  ),
  globe: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M1.75 8h12.5M8 1.75c2 2 2 10.5 0 12.5M8 1.75c-2 2-2 10.5 0 12.5" />
    </>
  ),
  wave: <path d="M1.5 9h2.5l1.5-4 2.5 8 2.5-10 1.5 6h2.5" />,
  record: (
    <>
      <path d="M3 13.5V2.5h7l3 3v8H3Z" />
      <path d="M5.5 8.5l1.75 1.75L10.5 7" />
    </>
  ),
  menu: <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1" />
    </>
  ),
  moon: <path d="M13.5 9.5A5.5 5.5 0 1 1 6.5 2.5a4.5 4.5 0 0 0 7 7Z" />,
  wallet: (
    <>
      <rect x="1.5" y="3.5" width="13" height="10" rx="1.5" />
      <path d="M11 8.5h.01M1.5 6h13" />
    </>
  ),
  refresh: <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" />,
  search: (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" />
    </>
  ),
  trash: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 9h6l.5-9" />,
} as const;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export { MINUS };
