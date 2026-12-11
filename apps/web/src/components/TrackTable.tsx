import Link from 'next/link';
import type { Rate } from '@/server/queries';

export const pctOf = (p: number | null, d = 0) => (p == null ? '—' : `${(p * 100).toFixed(d)}%`);
/** Margin of error in percentage points; one decimal when it's under a point. */
export const margin = (r: Rate) => {
  if (r.p == null || r.lo == null || r.hi == null) return '';
  const m = Math.max(r.p - r.lo, r.hi - r.p) * 100;
  return `±${m < 1 ? m.toFixed(1) : Math.round(m)}`;
};

export function TrackRow({
  call,
  r,
  compared,
  digits = 0,
}: {
  call: string;
  r: Rate;
  compared: string;
  digits?: number;
}) {
  return (
    <tr>
      <td>{call}</td>
      <td>
        {r.n ? (
          <>
            <b>{pctOf(r.p, digits)}</b> <span className="text-ink-3">{margin(r)}</span>
          </>
        ) : (
          <span className="text-ink-3">Not scored yet</span>
        )}
      </td>
      <td className="text-ink-3">{compared}</td>
      <td className="text-ink-3">n = {r.n}</td>
    </tr>
  );
}

export function TrackRecordCard({
  rows,
}: {
  rows: { call: string; r: Rate; compared: string; digits?: number }[];
}) {
  return (
    <article className="card px-[22px] py-5" aria-labelledby="tr">
      <div className="h2row">
        <div>
          <h2 id="tr" className="h2">
            Track record so far
          </h2>
          <p className="sub">Scored against rules fixed on Solana before the outcome. Margins at 95%.</p>
        </div>
        <Link className="link text-[12.5px] text-ink-3" href="/track-record">
          See the track record
        </Link>
      </div>
      <div className="scroll-x mt-3.5">
        <table className="tbl min-w-[520px]">
          <thead>
            <tr>
              <th>Call</th>
              <th>Result</th>
              <th>Compared with</th>
              <th>Sample</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <TrackRow key={x.call} {...x} />
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

/** Narrow version for a sidebar: one call per row, result first, no horizontal scroll. */
export function TrackRecordList({
  rows,
}: {
  rows: { call: string; r: Rate; compared: string; digits?: number }[];
}) {
  return (
    <section aria-labelledby="trl">
      <h2 id="trl" className="h2">
        Track record so far
      </h2>
      <p className="sub">Scored against rules fixed on Solana before the outcome. Margins at 95%.</p>
      <ul className="mt-3">
        {rows.map((x) => (
          <li key={x.call} className="border-b border-rule py-3 last:border-b-0">
            <p className="text-[14px] text-ink-2">{x.call}</p>
            <p className="mt-0.5 flex items-baseline gap-2">
              {x.r.n ? (
                <>
                  <b className="num text-[20px] font-[650]">{pctOf(x.r.p, x.digits ?? 0)}</b>
                  <span className="text-[13px] text-ink-3">{margin(x.r)}</span>
                </>
              ) : (
                <span className="text-[13px] text-ink-3">Not scored yet</span>
              )}
              <span className="ml-auto text-[12.5px] text-ink-3">n = {x.r.n}</span>
            </p>
            <p className="text-[12.5px] text-ink-3">vs {x.compared}</p>
          </li>
        ))}
      </ul>
      <Link className="link mt-2 inline-block text-[13.5px] text-ink" href="/track-record">
        See the full track record
      </Link>
    </section>
  );
}
