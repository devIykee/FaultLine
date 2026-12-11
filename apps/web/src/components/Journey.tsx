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

/**
 * The five-step journey bar (B12 "Wayfinding"): a slim progress line. Done steps link back,
 * current steps link to their section, and the line under it says what comes next.
 */
export function JourneyBar({ current, links = {} }: JourneyProps) {
  const first = Math.min(...current);
  const last = Math.max(...current);
  const next = STEPS.find((s) => s.n === last + 1);
  return (
    <nav aria-label="Your journey" className="min-w-0">
      <ol className="hidden grid-cols-5 gap-2 min-[900px]:grid">
        {STEPS.map((s) => {
          const isNow = current.includes(s.n);
          const done = s.n < first;
          const href = links[s.n];
          const body = (
            <>
              <span
                aria-hidden="true"
                className={`block h-[3px] rounded-full ${isNow ? 'bg-ink' : done ? 'bg-ink-3' : 'bg-rule'}`}
              />
              <span className="mt-2 block text-[13px]">
                <span className={isNow ? 'font-[650] text-ink' : done ? 'text-ink-2' : 'text-ink-3'}>
                  {s.n} {s.name}
                </span>
                <span className="sr-only">
                  : {s.hint}
                  {isNow ? ' (current step)' : done ? ' (done)' : ''}
                </span>
                <span className="block text-[12px] text-ink-3" aria-hidden="true">
                  {s.hint}
                </span>
              </span>
            </>
          );
          return (
            <li key={s.n} aria-current={isNow ? 'step' : undefined}>
              {(isNow || done) && href ? (
                <Link href={href} className="block rounded-[4px] hover:[&_span]:text-ink" title={s.hint}>
                  {body}
                </Link>
              ) : (
                <span className="block cursor-default" title={s.hint}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="min-[900px]:hidden">
        <p className="text-[13px] font-[560] text-ink-2">
          {PHONE[current.join(',')] ?? `Step ${first} of 5`}
        </p>
        <div className="mt-2 grid grid-cols-5 gap-1" aria-hidden="true">
          {STEPS.map((s) => (
            <span
              key={s.n}
              className={`h-[3px] rounded-full ${current.includes(s.n) ? 'bg-ink' : s.n < first ? 'bg-ink-3' : 'bg-rule'}`}
            />
          ))}
        </div>
      </div>
      {next && (
        <p className="mt-2.5 text-[13px] text-ink-3">
          Next: <span className="text-ink-2">{next.hint.toLowerCase()}</span>
          {links[next.n] ? (
            <>
              {' '}
              <Link className="link text-ink" href={links[next.n]!}>
                Go there
              </Link>{' '}
              or pick one below.
            </>
          ) : (
            ' below.'
          )}
        </p>
      )}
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
