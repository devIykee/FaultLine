'use client';
import {
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getTransactionDecoder,
  type Transaction,
} from '@solana/kit';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { useId, useState } from 'react';
import { AutoHeight, CheckDraw, MorphText, Spinner, Tray } from './Tray';
import { NoWallet, useWalletClient } from './Wallet';

interface Quote {
  transaction: string | null;
  requestId: string;
  outAmount: string;
  minOut: string;
  outDecimals: number;
  priceImpactPct: number | null;
  route: string;
  hops: number;
  feeBps: number | null;
}
type Step =
  | { s: 'idle' }
  | { s: 'quoting' }
  | { s: 'review'; q: Quote }
  | { s: 'signing'; q: Quote }
  | { s: 'sending'; q: Quote }
  | { s: 'done'; signature: string | null; explorer: string | null }
  | { s: 'error'; msg: string; noRoute?: boolean };

const fmtAmount = (raw: string, d: number) => {
  const v = Number(raw) / 10 ** d;
  return v >= 1000
    ? Math.floor(v).toLocaleString('en-US')
    : v.toLocaleString('en-US', { maximumSignificantDigits: 4 });
};

/** Jupiter swap from SOL: order, review, sign, execute, result (B10 "Swap"). */
export function Swap({
  outputMint,
  outputSymbol,
  warnings = [],
  defaultSol = 0.1,
  cta = 'Review swap',
  note,
  dark = false,
}: {
  outputMint: string;
  outputSymbol: string;
  warnings?: string[];
  defaultSol?: number;
  cta?: string;
  note?: string;
  dark?: boolean;
}) {
  const client = useWalletClient();
  const [amount, setAmount] = useState(String(defaultSol));
  const [step, setStep] = useState<Step>({ s: 'idle' });
  return client ? (
    <WithWallet
      {...{ client, amount, setAmount, step, setStep, outputMint, outputSymbol, warnings, cta, note, dark }}
    />
  ) : (
    <Form
      {...{
        amount,
        setAmount,
        step,
        setStep,
        outputMint,
        outputSymbol,
        warnings,
        cta,
        note,
        dark,
        taker: null,
        signer: null,
      }}
    />
  );
}

function WithWallet(
  p: Omit<Parameters<typeof Form>[0], 'taker' | 'signer'> & {
    client: NonNullable<ReturnType<typeof useWalletClient>>;
  },
) {
  const connected = useConnectedWallet(p.client);
  return <Form {...p} taker={connected?.account.address ?? null} signer={connected?.signer ?? null} />;
}

type Signer = NonNullable<NonNullable<ReturnType<typeof useConnectedWallet>>['signer']>;

function Form({
  amount,
  setAmount,
  step,
  setStep,
  outputMint,
  outputSymbol,
  warnings,
  cta,
  note,
  dark,
  taker,
  signer,
}: {
  amount: string;
  setAmount: (v: string) => void;
  step: Step;
  setStep: (s: Step) => void;
  outputMint: string;
  outputSymbol: string;
  warnings: string[];
  cta: string;
  note?: string;
  dark: boolean;
  taker: string | null;
  signer: Signer | null;
}) {
  const pay = useId();
  const sol = Number(amount);
  const valid = Number.isFinite(sol) && sol > 0 && sol <= 5;
  const box = dark ? 'bg-ink text-white border-ink' : 'bg-white border-rule';

  async function review() {
    setStep({ s: 'quoting' });
    const r = await fetch('/api/swap/order', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ outputMint, amountSol: sol, ...(taker ? { taker } : {}) }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) {
      if (j.error === 'no_route')
        return setStep({
          s: 'error',
          noRoute: true,
          msg: 'No route for this token yet. Try again in a minute or open it on Jupiter.',
        });
      if (j.error === 'busy')
        return setStep({ s: 'error', msg: 'Jupiter is busy right now. Try again in a few seconds.' });
      return setStep({
        s: 'error',
        msg: j.error ?? 'Could not get a quote. Check your connection and try again.',
      });
    }
    setStep({ s: 'review', q: j as Quote });
  }

  async function confirm(q: Quote) {
    if (!signer || !q.transaction) return;
    setStep({ s: 'signing', q });
    try {
      const tx = getTransactionDecoder().decode(getBase64Encoder().encode(q.transaction)) as Transaction;
      let signed: Transaction;
      const s = signer as unknown as {
        modifyAndSignTransactions?: (t: Transaction[]) => Promise<Transaction[]>;
        signTransactions?: (t: Transaction[]) => Promise<Record<string, Uint8Array>[]>;
      };
      if (s.modifyAndSignTransactions) [signed] = (await s.modifyAndSignTransactions([tx])) as [Transaction];
      else {
        const [sigs] = await s.signTransactions!([tx]);
        signed = { ...tx, signatures: { ...tx.signatures, ...sigs } } as Transaction;
      }
      setStep({ s: 'sending', q });
      const wire = getBase64EncodedWireTransaction(
        signed as Parameters<typeof getBase64EncodedWireTransaction>[0],
      );
      const r = await fetch('/api/swap/execute', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ signedTransaction: wire, requestId: q.requestId }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.status === 'Success') setStep({ s: 'done', signature: j.signature, explorer: j.explorer });
      else
        setStep({
          s: 'error',
          msg:
            j.error ??
            'The swap did not go through. Nothing was taken from your wallet unless your wallet history shows it.',
        });
    } catch (e) {
      const msg = (e as Error).message ?? '';
      setStep({
        s: 'error',
        msg: /reject|denied|cancel/i.test(msg)
          ? 'You cancelled in your wallet. Nothing was sent.'
          : 'Signing failed in your wallet. Try again.',
      });
    }
  }

  const q = step.s === 'review' || step.s === 'signing' || step.s === 'sending' ? step.q : null;
  const back = () => setStep({ s: 'idle' });
  const busy = step.s === 'quoting' || step.s === 'signing' || step.s === 'sending';
  const label =
    step.s === 'quoting'
      ? 'Getting a quote'
      : step.s === 'signing'
        ? 'Waiting for your wallet'
        : step.s === 'sending'
          ? 'Sending'
          : q
            ? 'Confirm in wallet'
            : cta;

  return (
    <AutoHeight>
      {step.s === 'done' ? (
        <Tray title="Swap sent" tone="ok" onIcon={back}>
          <div role="status" className="flex items-center gap-3">
            <CheckDraw />
            <p className="text-[13.5px] text-ink-2">
              Your {outputSymbol} is on its way to your wallet.{' '}
              {step.explorer && (
                <a className="link text-ink" href={step.explorer} target="_blank" rel="noreferrer">
                  See it on Solscan
                </a>
              )}
            </p>
          </div>
          <button type="button" className="btn btn-ghost mt-4 h-11 w-full" onClick={back}>
            Start a new swap
          </button>
        </Tray>
      ) : step.s === 'error' ? (
        <Tray title={step.noRoute ? 'No route yet' : "Couldn't swap"} tone="warn" icon="back" onIcon={back}>
          <p className="text-[13.5px] text-ink-2" role="alert">
            {step.msg}{' '}
            {step.noRoute && (
              <a className="link text-ink" href="https://jup.ag" target="_blank" rel="noreferrer">
                Open Jupiter
              </a>
            )}
          </p>
          <button type="button" className="btn btn-ghost mt-4 h-11 w-full" onClick={back}>
            Try again
          </button>
        </Tray>
      ) : q ? (
        <Tray title="Review swap" onIcon={busy ? undefined : back}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13.5px]">
            <dt className="text-ink-3">You pay</dt>
            <dd className="text-right font-[560]">{amount} SOL</dd>
            <dt className="text-ink-3">You get at least</dt>
            <dd className="text-right font-[560]">
              {fmtAmount(q.minOut, q.outDecimals)} {outputSymbol}
            </dd>
            <dt className="text-ink-3">Price impact</dt>
            <dd className="text-right">
              {q.priceImpactPct == null ? 'Not given' : `about ${q.priceImpactPct.toFixed(1)}%`}
            </dd>
            <dt className="text-ink-3">Fees</dt>
            <dd className="text-right">
              {q.feeBps != null ? `${(q.feeBps / 100).toFixed(2)}% Jupiter fee` : 'In the quote'}, plus a
              network fee
            </dd>
            <dt className="text-ink-3">Route</dt>
            <dd className="text-right">
              {q.route}, {q.hops === 1 ? 'one hop' : `${q.hops} hops`}
            </dd>
          </dl>
          {warnings.length > 0 && (
            <p className="callout mt-3 !text-[12.5px]">
              {warnings.length} safety warning{warnings.length === 1 ? '' : 's'}: {warnings.join('; ')}.
            </p>
          )}
          {taker && signer && q.transaction ? (
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
              <button
                type="button"
                className="btn btn-ghost h-11"
                onClick={() => !busy && back()}
                aria-disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-green h-11"
                // aria-disabled keeps focus on the button while the wallet works.
                aria-disabled={step.s !== 'review'}
                onClick={() => step.s === 'review' && confirm(q)}
              >
                {busy && <Spinner />}
                <MorphText text={label} />
              </button>
            </div>
          ) : (
            <p className="mt-4 rounded-[10px] bg-fill p-3 text-[13px] text-ink-2">
              Connect a wallet with “Connect wallet” at the top of the page to confirm this swap.
            </p>
          )}
        </Tray>
      ) : (
        <div>
          <label className="block text-[12.5px] text-ink-3" htmlFor={pay}>
            You pay
          </label>
          <div
            className={`mt-1.5 flex h-12 items-center rounded-xl border px-4 focus-within:border-ink ${box}`}
          >
            <input
              id={pay}
              inputMode="decimal"
              className="w-full bg-transparent text-[18px] font-[500] outline-none"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              aria-describedby={`${pay}-help`}
              aria-invalid={!valid}
            />
            <span className="ml-2 font-[560] text-ink-3">SOL</span>
          </div>
          <p id={`${pay}-help`} className={`mt-1.5 text-[12px] ${sol > 5 ? 'text-coral-ink' : 'text-ink-3'}`}>
            {sol > 5 ? 'Faultline caps a swap at 5 SOL. Start smaller.' : 'Up to 5 SOL.'}
          </p>
          {note && <p className="mt-3 text-[13px] text-ink-2">{note}</p>}
          {warnings.length > 0 && (
            <p className="callout mt-3 !text-[12.5px]">
              {warnings.length} safety warning{warnings.length === 1 ? '' : 's'}: {warnings.join('; ')}.
            </p>
          )}
          <button
            type="button"
            className="btn btn-green mt-4 h-11 w-full"
            aria-disabled={!valid || busy}
            onClick={() => valid && !busy && review()}
          >
            {busy && <Spinner />}
            <MorphText text={label} />
          </button>
        </div>
      )}
    </AutoHeight>
  );
}

export { NoWallet };
