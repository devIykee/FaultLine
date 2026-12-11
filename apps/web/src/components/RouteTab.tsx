'use client';
import { useEffect, useId, useState } from 'react';
import { amountLabel, useAmount } from '@/lib/amount';
import { Swap } from './Swap';
import { Icon } from './ui';

/** Route tab: your amount in SOL, the four steps as a checklist, and the swap for step 1. */
export function RouteTab({
  steps,
  solPriceUsd,
  outputMint,
  outputSymbol,
  storageKey,
  blocked,
}: {
  steps: { title: string; note: string }[];
  solPriceUsd: number;
  outputMint: string | null;
  outputSymbol: string;
  storageKey: string;
  /** Why there is no swap here, when there isn't one. */
  blocked: string | null;
}) {
  const { amount, ready } = useAmount();
  const sol = solPriceUsd > 0 ? amount / solPriceUsd : null;
  const solText = sol == null ? null : sol >= 10 ? sol.toFixed(1) : sol.toFixed(2);
  const [done, setDone] = useState<boolean[]>(() => steps.map(() => false));
  const uid = useId();
  const key = `faultline.route.${storageKey}`;
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(key) ?? '[]');
      if (Array.isArray(v)) setDone(steps.map((_, i) => Boolean(v[i])));
    } catch {}
  }, [key, steps]);
  const flip = (i: number) =>
    setDone((d) => {
      const n = d.map((x, j) => (j === i ? !x : x));
      try {
        sessionStorage.setItem(key, JSON.stringify(n));
      } catch {}
      return n;
    });
  return (
    <div>
      <p className="t-small text-ink-2">
        Your amount: <b className="num font-medium text-ink">{amountLabel(amount)}</b>
        {solText && (
          <>
            {' '}
            is about <b className="num font-medium text-ink">{solText} SOL</b> at ${solPriceUsd.toFixed(2)}.
          </>
        )}
      </p>
      <ol className="mt-3 flex flex-col">
        {steps.map((s, i) => (
          <li key={s.title} className="border-b border-rule last:border-0">
            <label
              className="flex min-h-[44px] cursor-pointer items-start gap-3 py-2.5"
              htmlFor={`${uid}-${i}`}
            >
              <input
                id={`${uid}-${i}`}
                type="checkbox"
                className="mt-1 size-4 accent-[var(--text-1)]"
                checked={done[i] ?? false}
                onChange={() => flip(i)}
              />
              <span className="min-w-0">
                <span className={`t-small font-medium ${done[i] ? 'text-ink-3 line-through' : ''}`}>
                  {i + 1}. {s.title}
                </span>
                <span className="block t-caption text-ink-3">{s.note}</span>
              </span>
            </label>
          </li>
        ))}
      </ol>
      <div className="mt-4">
        {outputMint && !blocked ? (
          <Swap
            key={ready ? `${amount}` : 'default'}
            outputMint={outputMint}
            outputSymbol={outputSymbol}
            defaultSol={sol != null ? Math.min(5, +sol.toFixed(sol >= 10 ? 1 : 2)) : 0.1}
            cta="Swap with my wallet"
            note={`Step 1, SOL to ${outputSymbol}. Steps 2 to 4 happen on the exchange, not in Faultline.`}
          />
        ) : (
          <p className="note">
            <Icon name="info" size={14} />
            {blocked}
          </p>
        )}
      </div>
    </div>
  );
}
