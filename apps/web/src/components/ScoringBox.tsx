import type { ReactNode } from 'react';

/** "How this call will be scored": rendered from the scoring rules in the hashed receipt payload. */
export function ScoringBox({
  intro,
  head,
  rows,
  foot,
}: {
  intro: ReactNode;
  head: string[];
  rows: ReactNode[][];
  foot: ReactNode;
}) {
  return (
    <section className="card px-[22px] py-5" aria-labelledby="score">
      <h2 id="score" className="h2">
        How this call will be scored
      </h2>
      <p className="sub max-w-[640px]">{intro}</p>
      {/* Phones: one block per check, so no column hides off screen. */}
      <ul className="mt-3 flex flex-col sm:hidden">
        {rows.map((r, i) => (
          <li key={i} className="border-t border-rule py-3 first:border-t-0">
            <p className="font-medium">{r[0]}</p>
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              {r.slice(1).map((c, j) => (
                <div key={j} className="contents">
                  <dt className="text-ink-3">{head[j + 1]}</dt>
                  <dd className={j === r.length - 2 ? 'font-medium' : 'text-ink-2'}>{c}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="scroll-x mt-3 hidden sm:block">
        <table className="tbl min-w-[520px]">
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={j === r.length - 1 ? 'font-medium' : ''}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[13px] text-ink-2">{foot}</p>
    </section>
  );
}
