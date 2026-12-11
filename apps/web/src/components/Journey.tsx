import Link from 'next/link';

export const STEPS = [
  { n: 1, name: 'Discover', hint: "Spot what's unusual" },
  { n: 2, name: 'Investigate', hint: 'See what happened' },
  { n: 3, name: 'Connect', hint: 'Find where it trades' },
  { n: 4, name: 'Evaluate', hint: 'Judge the market' },
  { n: 5, name: 'Act', hint: 'Trade, watch or set an alert' },
] as const;

export interface JourneyProps {
  /** Current steps, e.g. [2, 3]. */
  current: number[];
  /** Where each done or current step links: done steps link back, current steps link to their section. */
  links?: Partial<Record<number, string>>;
}

const PHONE: Record<string, string> = {
  '1': 'Step 1 of 5: spot what’s unusual',
  '2,3': 'Steps 2 and 3 of 5: investigate, then see where it trades',
  '4,5': 'Steps 4 and 5 of 5: judge the market, then act',
};

/** The five-step journey bar (B12 "Wayfinding"). */
export function JourneyBar({ current, links = {} }: JourneyProps) {
  const first = Math.min(...current);
  return (
    <nav aria-label="Your journey" className="min-w-0">
      <ol className="seg hidden !gap-1 !px-1.5 min-[1100px]:!flex" style={{ display: undefined }}>
        {STEPS.map((s, i) => {
          const isNow = current.includes(s.n);
          const done = s.n < first;
          const href = links[s.n];
          const body = (
            <>
              <i
                className={`grid h-6 w-6 place-items-center rounded-md border text-[11.5px] font-semibold not-italic ${isNow ? 'border-ink bg-ink text-white' : done ? 'border-ink-3 bg-white text-ink' : 'border-rule bg-white'}`}
              >
                {s.n}
              </i>
              <span>{s.name}</span>
              <span className="sr-only">
                : {s.hint}
                {isNow ? ' (current step)' : done ? ' (done)' : ''}
              </span>
            </>
          );
          const cls = `flex h-9 items-center gap-2 rounded-[10px] border pr-3 pl-1.5 text-[13px] ${isNow ? 'border-rule bg-white font-semibold text-ink shadow-[0_1px_2px_rgba(17,17,17,.04)]' : 'border-transparent'} ${isNow ? '' : done ? 'text-ink-2' : 'text-ink-3'}`;
          return (
            <li key={s.n} className="flex items-center gap-1" aria-current={isNow ? 'step' : undefined}>
              {i > 0 && <span className="h-px w-3.5 bg-rule" aria-hidden="true" />}
              {(isNow || done) && href ? (
                <Link href={href} className={cls} title={s.hint}>
                  {body}
                </Link>
              ) : (
                <span className={cls} title={s.hint}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="min-[1100px]:hidden">
        <p className="text-[13px] font-medium text-ink-2">
          {PHONE[current.join(',')] ?? `Step ${first} of 5`}
        </p>
        <div className="mt-2 grid grid-cols-5 gap-1" aria-hidden="true">
          {STEPS.map((s) => (
            <span
              key={s.n}
              className={`h-1 rounded-full ${current.includes(s.n) ? 'bg-ink' : s.n < first ? 'bg-ink-3' : 'bg-rule'}`}
            />
          ))}
        </div>
      </div>
    </nav>
  );
}

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-ink-3">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">/</span>}
            {it.href ? (
              <a href={it.href} className="link text-ink-2">
                {it.label}
              </a>
            ) : (
              <span aria-current="page" className="text-ink">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
