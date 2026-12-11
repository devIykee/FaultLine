'use client';
import { createClient } from '@solana/kit';
import { walletWithoutSigner } from '@solana/kit-plugin-wallet';
import { useConnect, useConnectedWallet, useDisconnect, useWallets } from '@solana/kit-plugin-wallet/react';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

type WalletClient = ReturnType<typeof makeClient>;
const makeClient = () =>
  createClient().use(walletWithoutSigner({ chain: 'solana:mainnet', autoConnect: true }));

const Ctx = createContext<WalletClient | null>(null);

/** Wallet Standard wallets through the Kit wallet plugin (B10 "Wallet"). Created in the browser only. */
export function WalletProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<WalletClient | null>(null);
  useEffect(() => {
    const c = makeClient();
    setClient(c);
    return () => {
      (c as unknown as Disposable)[Symbol.dispose]?.();
    };
  }, []);
  return <Ctx.Provider value={client}>{children}</Ctx.Provider>;
}

export const useWalletClient = () => useContext(Ctx);

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function Inner({ client }: { client: WalletClient }) {
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const connect = useConnect(client);
  const disconnect = useDisconnect(client);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // Focus moves into the menu when it opens; Escape closes it and returns focus to the button.
    menu.current?.querySelector<HTMLElement>('button, a[href]')?.focus();
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        setOpen(false);
        trigger.current?.focus();
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const solana = wallets.filter((w) => w.chains.some((c) => c.startsWith('solana:')));
  return (
    <div className="relative" ref={ref}>
      <button
        ref={trigger}
        type="button"
        className={connected ? 'btn btn-ghost' : 'btn btn-dark'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {connected ? short(connected.account.address) : 'Connect wallet'}
      </button>
      {open && (
        <div
          ref={menu}
          className="card absolute right-0 z-30 mt-2 w-72 p-4 !bg-white"
          role="dialog"
          aria-label="Wallet"
        >
          {connected ? (
            <>
              <p className="text-[13px] text-ink-2">Connected as</p>
              <p className="mt-1 font-medium">{short(connected.account.address)}</p>
              <button
                type="button"
                className="btn btn-ghost mt-3 w-full"
                onClick={() => {
                  void disconnect.dispatch();
                  setOpen(false);
                }}
              >
                Disconnect
              </button>
            </>
          ) : solana.length ? (
            <ul className="flex flex-col gap-2">
              {solana.map((w) => (
                <li key={w.name}>
                  <button
                    type="button"
                    className="btn btn-ghost w-full !justify-start"
                    onClick={() => {
                      void connect.dispatch(w);
                      setOpen(false);
                    }}
                  >
                    {/* biome-ignore lint/performance/noImgElement: wallet icons are data URLs */}
                    <img src={w.icon} alt="" width={20} height={20} />
                    {w.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <NoWallet />
          )}
        </div>
      )}
    </div>
  );
}

export function NoWallet() {
  return (
    <div className="text-[13px] text-ink-2">
      <p className="font-medium text-ink">No Solana wallet found in this browser</p>
      <p className="mt-1">
        Install{' '}
        <a className="link" href="https://phantom.com" target="_blank" rel="noreferrer">
          Phantom
        </a>
        ,{' '}
        <a className="link" href="https://solflare.com" target="_blank" rel="noreferrer">
          Solflare
        </a>{' '}
        or{' '}
        <a className="link" href="https://backpack.app" target="_blank" rel="noreferrer">
          Backpack
        </a>
        , then reload this page.
      </p>
    </div>
  );
}

export function ConnectWallet() {
  const client = useWalletClient();
  if (!client)
    return (
      <button type="button" className="btn btn-dark" disabled>
        Connect wallet
      </button>
    );
  return <Inner client={client} />;
}
