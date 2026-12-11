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
      <div className="scroll-x mt-3">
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
