import type { Metadata } from 'next';
import Link from 'next/link';
import { Shell } from '@/components/Shell';
import { ATTENTION, GAPS, type Study } from '@/lib/research';
import { streetRateVisible } from '@/server/features';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'About',
  description: 'What Faultline does, how it works, the research behind it and its limits.',
};

function Studies({ id, title, rows }: { id: string; title: string; rows: Study[] }) {
  return (
    <section className="card mt-5 px-[22px] py-5" aria-labelledby={id}>
      <h2 id={id} className="h2">
        {title}
      </h2>
      <div className="scroll-x mt-3">
        <table className="tbl min-w-[760px]">
          <thead>
            <tr>
              <th className="w-[28%]">Source</th>
              <th className="w-[24%]">Sample</th>
              <th>Finding</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.source} className="align-top">
                <td>
                  <a className="link" href={r.href} target="_blank" rel="noreferrer">
                    {r.source}
                  </a>
                </td>
                <td className="text-ink-2">{r.sample}</td>
                <td>{r.finding}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function AboutPage() {
  const showStreet = await streetRateVisible();
  return (
    <Shell>
      <h1 className="page-title">About Faultline</h1>
      <div className="mt-3 max-w-[720px] text-[15px] leading-relaxed text-ink-2">
        <p>
          {showStreet
            ? 'Faultline watches two kinds of stress in crypto markets. The Seismograph spots bursts of Solana token launches that share a joke or a name, finds the original among the copycats and scores what happens next. Street Rate maps what a dollar coin costs in local currencies against the global price, after every cost, and names the gaps that stay open.'
            : 'Faultline’s Seismograph spots bursts of Solana token launches that share a joke or a name, finds the original among the copycats and scores what happens next.'}
        </p>
        <p className="mt-3">
          Every call is written to Solana when it's made, with the rules it will be scored by, and the track
          record shows how the calls turned out.
        </p>
      </div>

      <div className={`mt-6 grid grid-cols-1 gap-5 ${showStreet ? 'min-[1000px]:grid-cols-2' : ''}`}>
        <section className="card px-[22px] py-5" aria-labelledby="m1">
          <h2 id="m1" className="h2">
            How the Seismograph works
          </h2>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[14px]">
            <li>
              Every new Pump.fun pool arrives from CoinGecko's on-chain stream and is counted in 10-second
              bins.
            </li>
            <li>
              Names are normalised and grouped into themes. Kleinberg's burst model flags a theme whose launch
              rate jumps well above its normal share.
            </li>
            <li>
              A burst is published only with enough tokens from enough different creators. Its magnitude is
              size times surprise: each step up is ten times more.
            </li>
            <li>
              The original is the first launch in the theme. Its market shows price, liquidity, buyers against
              sellers and safety checks.
            </li>
          </ul>
        </section>
        {showStreet && (
          <section className="card px-[22px] py-5" aria-labelledby="m2">
            <h2 id="m2" className="h2">
              How Street Rate works
            </h2>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[14px]">
              <li>
                Every five minutes, exchange prices for USDT, USDC, BTC and SOL in each local currency come
                from CoinGecko tickers.
              </li>
              <li>
                The local price is the volume-weighted middle of exchanges that pass the checks. The premium
                is that price against the global price.
              </li>
              <li>
                Costs on $1,000 at the best exchange cover the Jupiter swap, spread, trading and withdrawal
                fees, Solana fees and slippage.
              </li>
              <li>
                A rift opens when $1,000 nets $10 or more for three snapshots in a row, and closes after three
                under $5.
              </li>
            </ul>
          </section>
        )}
      </div>

      <Studies id="r1" title="Research basis: attention and launches" rows={ATTENTION} />
      {showStreet && <Studies id="r2" title="Research basis: price gaps" rows={GAPS} />}

      <div className="mt-5 grid grid-cols-1 gap-5 min-[1000px]:grid-cols-2">
        <section className="card px-[22px] py-5" aria-labelledby="lim">
          <h2 id="lim" className="h2">
            Limitations
          </h2>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[14px]">
            {showStreet && (
              <>
                {' '}
                <li>
                  Local prices are converted at CoinGecko's reference rate, which can differ from the rate
                  people actually get.
                </li>
                <li>
                  There is no peer-to-peer market data, where much of the street rate is set in some
                  countries.
                </li>
                <li>
                  Trading fees are estimates unless an exchange's fee is listed. Withdrawal fees use a
                  default.
                </li>
                <li>
                  Many gaps last because of capital controls. Part of a gap may not be yours to take. Check
                  local rules before you trade.
                </li>
              </>
            )}
            <li>Holder counts and holder shares come from CoinGecko data that is still in beta.</li>
            <li>Nothing here is financial advice.</li>
          </ul>
        </section>
        <section className="card px-[22px] py-5" aria-labelledby="rc">
          <h2 id="rc" className="h2">
            How receipts work
          </h2>
          <p className="mt-3 text-[14px]">
            When a burst or rift is published, Faultline writes a memo to Solana:{' '}
            <code className="font-mono text-[12.5px]">faultline/v1 kind id hash</code>. The hash is SHA-256 of
            the call's payload, including the rules it will be scored by. Anyone can open a receipt, read the
            memo from the chain and check the hash against the payload.
          </p>
          <p className="mt-3 text-[14px]">
            <Link className="link" href="/track-record">
              See the track record
            </Link>
          </p>
        </section>
      </div>
    </Shell>
  );
}
