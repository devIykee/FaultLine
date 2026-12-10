'use client';
import { getBase64EncodedWireTransaction, getBase64Encoder, getTransactionDecoder, type Transaction } from '@solana/kit';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { useState } from 'react';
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
  return v >= 1000 ? Math.floor(v).toLocaleString('en-US') : v.toLocaleString('en-US', { maximumSignificantDigits: 4 });
};

/** Jupiter swap from SOL: order, review, sign, execute, result (B10 "Swap"). */
export function Swap({
  outputMint,
  outputSymbol,
  warnings = [],
  defaultSol = 0.1,
  cta = 'Review swap',
  note,
  dark = true,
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
    <WithWallet {...{ client, amount, setAmount, step, setStep, outputMint, outputSymbol, warnings, cta, note, dark }} />
  ) : (
    <Form {...{ amount, setAmount, step, setStep, outputMint, outputSymbol, warnings, cta, note, dark, taker: null, signer: null }} />
  );
}

function WithWallet(p: Omit<Parameters<typeof Form>[0], 'taker' | 'signer'> & { client: NonNullable<ReturnType<typeof useWalletClient>> }) {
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
  const sol = Number(amount);
  const valid = Number.isFinite(sol) && sol > 0 && sol <= 5;
  const box = dark ? 'bg-white/12 border-white/30 text-white placeholder:text-white/60' : 'bg-white border-rule';

  async function review() {
    setStep({ s: 'quoting' });
    const r = await fetch('/api/swap/order', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ outputMint, amountSol: sol, ...(taker ? { taker } : {}) }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      if (j.error === 'no_route') return setStep({ s: 'error', noRoute: true, msg: 'No route for this token yet. Try again in a minute or open it on Jupiter.' });
      if (j.error === 'busy') return setStep({ s: 'error', msg: 'Jupiter is busy right now. Try again in a few seconds.' });
      return setStep({ s: 'error', msg: j.error ?? 'Could not get a quote. Check your connection and try again.' });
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
      const wire = getBase64EncodedWireTransaction(signed as Parameters<typeof getBase64EncodedWireTransaction>[0]);
      const r = await fetch('/api/swap/execute', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signedTransaction: wire, requestId: q.requestId }) });
      const j = await r.json().catch(() => ({}));
      if (j.status === 'Success') setStep({ s: 'done', signature: j.signature, explorer: j.explorer });
      else setStep({ s: 'error', msg: j.error ?? 'The swap did not go through. Nothing was taken from your wallet unless your wallet history shows it.' });
    } catch (e) {
      const msg = (e as Error).message ?? '';
      setStep({ s: 'error', msg: /reject|denied|cancel/i.test(msg) ? 'You cancelled in your wallet. Nothing was sent.' : 'Signing failed in your wallet. Try again.' });
    }
  }

  if (step.s === 'done')
    return (
      <div role="status">
        <p className="text-[15px] font-medium">Swap done.</p>
        {step.explorer && (
          <a className="link mt-1 inline-block text-[13.5px]" href={step.explorer} target="_blank" rel="noreferrer">
            See it on Solscan
          </a>
        )}
        <button type="button" className="btn btn-dark mt-4 h-12 w-full" onClick={() => setStep({ s: 'idle' })}>
          Start a new swap
        </button>
      </div>
    );

  const q = step.s === 'review' || step.s === 'signing' || step.s === 'sending' ? step.q : null;
  return (
    <div>
      <label className="block text-[12.5px] opacity-85" htmlFor="pay">
        You pay
      </label>
      <div className={`mt-1.5 flex h-12 items-center rounded-full border px-4 ${box}`}>
        <input
          id="pay"
          inputMode="decimal"
          className="w-full bg-transparent text-[18px] outline-none"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^0-9.]/g, ''));
            if (step.s !== 'idle') setStep({ s: 'idle' });
          }}
          aria-describedby="pay-help"
        />
        <span className="ml-2 font-medium">SOL</span>
      </div>
      <p id="pay-help" className="mt-1.5 text-[12px] opacity-75">
        Up to 5 SOL.
      </p>
      {q ? (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">
          <dt className="opacity-75">You get at least</dt>
          <dd className="text-right font-medium">
            {fmtAmount(q.minOut, q.outDecimals)} {outputSymbol}
          </dd>
          <dt className="opacity-75">Price impact</dt>
          <dd className="text-right">{q.priceImpactPct == null ? 'Not given' : `about ${q.priceImpactPct.toFixed(1)}%`}</dd>
          <dt className="opacity-75">Fees</dt>
          <dd className="text-right">{q.feeBps != null ? `${(q.feeBps / 100).toFixed(2)}% Jupiter fee` : 'Included in the quote'}, plus a network fee</dd>
          <dt className="opacity-75">Route</dt>
          <dd className="text-right">
            {q.route}, {q.hops === 1 ? 'one hop' : `${q.hops} hops`}
          </dd>
        </dl>
      ) : (
        note && <p className="mt-3 text-[13px] opacity-85">{note}</p>
      )}
      {warnings.length > 0 && (
        <p className="mt-3 rounded-2xl bg-white/90 px-3.5 py-2.5 text-[12.5px] text-coral-ink">
          {warnings.length} safety warning{warnings.length === 1 ? '' : 's'}: {warnings.join('; ')}.
        </p>
      )}
      {step.s === 'error' && (
        <p className="mt-3 text-[13px]" role="alert">
          {step.msg}{' '}
          {step.noRoute && (
            <a className="link" href="https://jup.ag" target="_blank" rel="noreferrer">
              Open Jupiter
            </a>
          )}
        </p>
      )}
      {q ? (
        taker && signer && q.transaction ? (
          <button type="button" className="btn btn-dark mt-4 h-12 w-full" disabled={step.s !== 'review'} onClick={() => confirm(q)}>
            {step.s === 'signing' ? 'Waiting for your wallet' : step.s === 'sending' ? 'Sending' : 'Confirm in wallet'}
          </button>
        ) : (
          <div className={`mt-4 rounded-2xl p-3.5 ${dark ? 'bg-white text-ink' : 'border border-rule bg-white'}`}>
            <p className="text-[13px]">Connect a wallet to confirm this swap.</p>
            <div className="mt-2">
              <NoWalletOrConnect />
            </div>
          </div>
        )
      ) : (
        <button type="button" className="btn btn-dark mt-4 h-12 w-full" disabled={!valid || step.s === 'quoting'} onClick={review}>
          {step.s === 'quoting' ? 'Getting a quote' : cta}
        </button>
      )}
    </div>
  );
}

function NoWalletOrConnect() {
  return <p className="text-[12.5px] text-ink-2">Use “Connect wallet” at the top of the page. If nothing is listed there:</p>;
}
export { NoWallet };
