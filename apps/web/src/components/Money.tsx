'use client';
/**
 * Money math on "Your amount" (UX rebuild, section 4). Every net figure is computed here in the
 * browser from the stored breakdown on $1,000, so changing the amount updates the whole app at once.
 */
import { streetRateDiffers } from '@faultline/core/config';
import { formatUsd } from '@faultline/core/format';
import { type CostBreakdown, rescaleCosts } from '@faultline/core/premium';
import { useEffect, useId, useRef, useState } from 'react';
import { amountLabel, MAX_AMOUNT, MIN_AMOUNT, useAmount } from '@/lib/amount';
import { currency } from '@/lib/currencies';
import { Icon } from './ui';

/** Dollars, rounded to whole dollars when any input is an estimate (no false precision). */
export function usd(x: number, estimated: boolean, sign = false) {
  return formatUsd(x, { sign, digits: estimated ? 0 : 2 });
}

export function useCosts(costs: CostBreakdown | null, depthUsd: number | null) {
  const { amount, ready } = useAmount();
  return { c: costs ? rescaleCosts(costs, amount, depthUsd) : null, amount, ready };
}

/** "Kept before cash-out" on Your amount, with a flash when the value changes. */
export function Kept({
  costs,
  depthUsd,
  estimated,
  className = '',
  sign = true,
}: {
  costs: CostBreakdown | null;
  depthUsd: number | null;
  estimated: boolean;
  className?: string;
  sign?: boolean;
}) {
  const { c, ready } = useCosts(costs, depthUsd);
  const v = c?.net ?? null;
  const flash = useFlash(v);
  if (v == null) return <span className={`text-ink-3 ${className}`}>—</span>;
  return (
    <span
      className={`num ${v > 0 ? 'text-gain' : v < 0 ? 'text-loss' : 'text-ink-2'} ${flash} ${ready ? '' : 'opacity-60'} ${className}`}
    >
      {usd(v, estimated, sign)}
    </span>
  );
}

/** Flash the cell gain or loss when a number changes (section 12), but not on first render. */
export function useFlash(v: number | null) {
  const prev = useRef(v);
  const [cls, setCls] = useState('');
  useEffect(() => {
    if (prev.current != null && v != null && v !== prev.current) {
      setCls(v > prev.current ? 'flash-up fade-num' : 'flash-down fade-num');
      const t = setTimeout(() => setCls(''), 650);
      prev.current = v;
      return () => clearTimeout(t);
    }
    prev.current = v;
  }, [v]);
  return cls;
}

export function AmountLabel() {
  const { amount } = useAmount();
  return <>{amountLabel(amount)}</>;
}

/** The "Your amount" input. Saves on blur or Enter; every figure in the app follows. */
export function AmountInput({
  compact = false,
  label = 'Your amount',
}: {
  compact?: boolean;
  label?: string;
}) {
  const { amount, setAmount } = useAmount();
  const [text, setText] = useState(String(amount));
  const id = useId();
  useEffect(() => setText(String(amount)), [amount]);
  const commit = () => {
    const n = Number(text.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(n) && n > 0) setAmount(n);
    else setText(String(amount));
  };
  return (
    <div className={`flex items-center gap-2 ${compact ? '' : 'flex-wrap'}`}>
      <label htmlFor={id} className="t-label text-ink-2">
        {label}
      </label>
      <span className="relative inline-flex items-center">
        <span className="pointer-events-none absolute left-3 text-ink-3" aria-hidden="true">
          $
        </span>
        <input
          id={id}
          className="input w-[120px] pl-6"
          inputMode="decimal"
          value={text}
          aria-describedby={`${id}-h`}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit();
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </span>
      <span id={`${id}-h`} className="sr-only">
        In US dollars, from {amountLabel(MIN_AMOUNT)} to {amountLabel(MAX_AMOUNT)}. Every kept figure updates.
      </span>
    </div>
  );
}

/** The cash-out step: estimated where Faultline can, said plainly where it can't. */
export function cashOutNote(fiat: string): { known: boolean; text: string } {
  const c = currency(fiat);
  if (streetRateDiffers[fiat.toUpperCase()])
    return {
      known: false,
      text: `Converting ${c.plural} back to dollars usually costs about as much as this gap. Only take this if you need ${c.plural}.`,
    };
  return {
    known: false,
    text: `Not included. Turning ${c.plural} back into dollars costs whatever your bank or exchange charges, and Faultline can't see that.`,
  };
}

/**
 * Wise-style ladder (section 6.4): you start with, the gap, each cost, kept before cash-out, the
 * cash-out step, what you'd keep. Every line is traceable; estimates are tagged and rounded.
 */
export function CostLadder({
  costs,
  depthUsd,
  premium,
  fiat,
  coinSymbol,
  spreadNote,
  tradingEstimated,
  estimated,
  swapLabel,
}: {
  costs: CostBreakdown;
  depthUsd: number | null;
  premium: number;
  fiat: string;
  coinSymbol: string;
  spreadNote: string;
  tradingEstimated: boolean;
  /** Any fee is a default: totals round to the dollar. */
  estimated: boolean;
  swapLabel: string;
}) {
  const { c, amount } = useCosts(costs, depthUsd);
  const k = c!;
  const est = estimated;
  const cash = cashOutNote(fiat);
  const lines: { label: string; note: string; v: number; estimated?: boolean }[] = [
    { label: 'Swap on Jupiter', note: swapLabel, v: k.swap },
    { label: 'Exchange spread', note: spreadNote, v: k.spread },
    {
      label: 'Trading fee',
      note: tradingEstimated
        ? 'Default 0.35%, the exchange lists none we could check'
        : 'Listed by the exchange',
      v: k.tradingFee,
      estimated: tradingEstimated,
    },
    { label: 'Withdrawal fee', note: 'Default $0.50', v: k.withdrawal, estimated: true },
    { label: 'Solana network fees', note: 'Rounded up', v: k.network },
    {
      label: 'Slippage',
      note: k.slippage > 0 ? 'Your amount is large against this book' : 'The book is deep enough',
      v: k.slippage,
    },
  ];
  const pct = `${(Math.abs(premium) * 100).toFixed(1)}%`;
  return (
    <div>
      <ol className="flex flex-col" aria-label={`Costs on ${amountLabel(amount)}`}>
        <Rung
          label="You start with"
          note={`${amountLabel(amount)} in SOL or ${coinSymbol}`}
          value={amountLabel(amount)}
          strong
        />
        <Rung
          label={`Gap of ${premium < 0 ? '−' : '+'}${pct}`}
          note="Selling at the local price instead of the global one"
          value={usd(k.gross, est, true)}
          tone={k.gross >= 0 ? 'gain' : 'loss'}
        />
        {lines.map((l) => (
          <Rung
            key={l.label}
            label={l.label}
            note={l.note}
            value={usd(-l.v, est, true)}
            estimated={l.estimated}
            indent
          />
        ))}
        <Rung
          label="Kept before cash-out"
          note="What the gap leaves after every cost above"
          value={usd(k.net, est, true)}
          tone={k.net > 0 ? 'gain' : 'loss'}
          strong
          rule
        />
        <Rung label="Cash-out step" note={cash.text} value="Not included" muted />
        <Rung
          label="What you'd keep"
          note={
            cash.known
              ? 'After cash-out'
              : `Up to ${usd(k.net, est, true)}, less the cash-out cost. You do this step yourself.`
          }
          value={k.net > 0 ? `≤ ${usd(k.net, est, true)}` : usd(k.net, est, true)}
          strong
        />
      </ol>
      <p className="mt-3 t-caption text-ink-3">
        Amounts with an “Estimated” tag use default fees, so totals are rounded to the dollar.
      </p>
    </div>
  );
}

function Rung({
  label,
  note,
  value,
  tone,
  strong,
  indent,
  rule,
  muted,
  estimated,
}: {
  label: string;
  note: string;
  value: string;
  tone?: 'gain' | 'loss';
  strong?: boolean;
  indent?: boolean;
  rule?: boolean;
  muted?: boolean;
  estimated?: boolean;
}) {
  return (
    <li
      className={`flex items-start justify-between gap-4 py-2.5 ${rule ? 'mt-1 border-t border-rule pt-3.5' : ''} ${indent ? 'pl-4' : ''}`}
    >
      <span className="min-w-0">
        <span className={`t-small ${strong ? 'font-medium' : ''} ${muted ? 'text-ink-2' : ''}`}>{label}</span>
        {estimated && (
          <span className="badge badge-warn ml-2 align-[1px]">
            <Icon name="info" size={11} />
            Estimated
          </span>
        )}
        <span className="block t-caption text-ink-3">{note}</span>
      </span>
      <span
        className={`num shrink-0 t-small ${strong ? 'font-medium' : ''} ${tone === 'gain' ? 'text-gain' : tone === 'loss' ? 'text-loss' : muted ? 'text-ink-3' : 'text-ink-2'}`}
      >
        {value}
      </span>
    </li>
  );
}
