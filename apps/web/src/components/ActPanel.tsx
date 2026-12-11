'use client';
import Link from 'next/link';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';
import { amountLabel, useAmount } from '@/lib/amount';
import { useToast } from './Chrome';
import { AutoHeight } from './Tray';
import { Icon } from './ui';
import { WatchPanel } from './Watch';

export type Tab = 'first' | 'watch' | 'alert';

/** A choice in the Alert tab. With `unit`, the line is editable and starts at `start`. */
export interface AlertChoice {
  kind: AlertRule['kind'];
  /** Label with the line in it, e.g. (v) => `The gap passes ${v}`. */
  label: string;
  unit?: 'pct' | 'usd';
  /** Starting line: a fraction for pct, dollars for usd. */
  start?: number;
}

/** "What you can do": Route, Watch and Alert in one panel (section 6.4). */
export function ActPanel({
  firstLabel,
  first,
  watch,
  alerts,
  footer,
  initial = 'first',
}: {
  firstLabel: 'Trade' | 'Route';
  first: ReactNode;
  watch: { key: string; label: string; href: string };
  alerts: { choices: AlertChoice[]; source: string; base: number | null; href: string; name: string };
  footer?: ReactNode;
  initial?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initial);
  const tabs: [Tab, string][] = [
    ['first', firstLabel],
    ['watch', 'Watch'],
    ['alert', 'Alert'],
  ];
  return (
    <section id="act" className="panel" aria-labelledby="act-h">
      <h2 id="act-h" className="t-h3">
        What you can do
      </h2>
      <div role="tablist" aria-label="What you can do" className="seg mt-3 grid w-full grid-cols-3">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              const i = tabs.findIndex(([t]) => t === tab);
              const j =
                e.key === 'ArrowRight'
                  ? (i + 1) % tabs.length
                  : e.key === 'ArrowLeft'
                    ? (i + tabs.length - 1) % tabs.length
                    : e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                        ? tabs.length - 1
                        : -1;
              if (j < 0) return;
              e.preventDefault();
              const next = tabs[j]![0];
              setTab(next);
              document.getElementById(`tab-${next}`)?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <AutoHeight className="mt-4">
        {/* Every panel stays mounted, so a swap in flight keeps its state when another tab opens. */}
        {(
          [
            ['first', first],
            ['watch', <WatchPanel key="w" item={watch} />],
            ['alert', <AlertPanel key="a" {...alerts} />],
          ] as const
        ).map(([id, body]) => (
          <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={tab !== id}>
            {body}
          </div>
        ))}
      </AutoHeight>
      {footer && <div className="mt-5 border-t border-rule pt-4">{footer}</div>}
    </section>
  );
}

const fmtLine = (unit: 'pct' | 'usd' | undefined, v: number) =>
  unit === 'pct'
    ? `${+(v * 100).toFixed(1)}%`
    : unit === 'usd'
      ? `$${Math.round(v).toLocaleString('en-US')}`
      : '';

export function alertLabel(c: AlertChoice, v: number | null, size?: number) {
  if (v == null || !c.unit) return c.label;
  return `${c.label} ${fmtLine(c.unit, v)}${c.kind === 'net_above' && size ? ` on ${amountLabel(size)}` : ''}`;
}

function useAlertsFor(source: string) {
  const [list, setList] = useState<AlertRule[]>([]);
  useEffect(() => {
    const load = () => setList(readAlerts().filter((a) => a.source === source));
    load();
    window.addEventListener('faultline:alerts', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('faultline:alerts', load);
      window.removeEventListener('storage', load);
    };
  }, [source]);
  return list;
}

function AlertPanel({
  choices,
  source,
  base,
  href,
  name,
}: {
  choices: AlertChoice[];
  source: string;
  base: number | null;
  href: string;
  name: string;
}) {
  const uid = useId();
  const toast = useToast();
  const { amount } = useAmount();
  const [kind, setKind] = useState(choices[0]!.kind);
  const [lines, setLines] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      choices
        .filter((c) => c.unit && c.start != null)
        .map((c) => [
          c.kind,
          c.unit === 'pct' ? String(+(c.start! * 100).toFixed(1)) : String(Math.round(c.start!)),
        ]),
    ),
  );
  const [perm, setPerm] = useState<string>('default');
  useEffect(() => setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission), []);
  const active = useAlertsFor(source);
  const choice = choices.find((c) => c.kind === kind)!;
  const raw = Number(lines[kind]);
  const valid = !choice.unit || (Number.isFinite(raw) && lines[kind] !== '');
  const threshold = choice.unit ? (choice.unit === 'pct' ? raw / 100 : raw) : null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'default')
      setPerm(await Notification.requestPermission());
    const size = kind === 'net_above' ? amount : null;
    const rule: AlertRule = {
      id: `${Date.now()}`,
      kind,
      label: `${name}: ${alertLabel(choice, threshold, size ?? undefined).toLowerCase()}`,
      threshold,
      size,
      channel: 'browser',
      href,
      source,
      base,
      createdAt: Date.now(),
    };
    saveAlerts([...readAlerts(), rule]);
    toast(`Alert set: ${alertLabel(choice, threshold, size ?? undefined).toLowerCase()}`, () =>
      saveAlerts(readAlerts().filter((a) => a.id !== rule.id)),
    );
  }

  return (
    <div>
      <form onSubmit={create}>
        <fieldset>
          <legend className="t-small text-ink-2">Tell me when</legend>
          <div className="mt-2 flex flex-col gap-2">
            {choices.map((c) => (
              <label key={c.kind} className="choice">
                <input
                  type="radio"
                  name={`${uid}-kind`}
                  value={c.kind}
                  checked={kind === c.kind}
                  onChange={() => setKind(c.kind)}
                />
                <span className="flex flex-1 flex-wrap items-center gap-2">
                  {c.label}
                  {c.unit && (
                    <span className="relative inline-flex items-center">
                      {c.unit === 'usd' && (
                        <span className="pointer-events-none absolute left-2.5 text-ink-3" aria-hidden="true">
                          $
                        </span>
                      )}
                      <input
                        className={`input input-sm w-[84px] ${c.unit === 'usd' ? 'pl-5' : 'pr-6'}`}
                        inputMode="decimal"
                        aria-label={`${c.label}, ${c.unit === 'pct' ? 'percent' : 'dollars'}`}
                        value={lines[c.kind] ?? ''}
                        onFocus={() => setKind(c.kind)}
                        onChange={(e) =>
                          setLines((l) => ({ ...l, [c.kind]: e.target.value.replace(/[^0-9.-]/g, '') }))
                        }
                      />
                      {c.unit === 'pct' && (
                        <span
                          className="pointer-events-none absolute right-2.5 text-ink-3"
                          aria-hidden="true"
                        >
                          %
                        </span>
                      )}
                    </span>
                  )}
                  {c.kind === 'net_above' && (
                    <span className="t-caption text-ink-3">on {amountLabel(amount)}</span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-4">
          <legend className="t-small text-ink-2">Send it to</legend>
          <div className="mt-2 flex flex-col gap-2">
            <label className="choice">
              <input type="radio" name={`${uid}-ch`} defaultChecked />
              <span className="flex-1">This browser</span>
            </label>
            {['Email', 'Telegram'].map((ch) => (
              <label key={ch} className="choice" aria-disabled="true">
                <input type="radio" name={`${uid}-ch`} disabled />
                <span className="flex-1 text-ink-3">{ch}</span>
                <span className="badge badge-muted">Coming soon</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-primary mt-4 w-full" aria-disabled={!valid}>
          <Icon name="bell" />
          Create alert
        </button>
        <p className="mt-2 t-caption text-ink-3">
          {perm === 'denied'
            ? 'Notifications are blocked for this site, so alerts show inside the page.'
            : 'Browser alerts work while Faultline is open in a tab.'}
        </p>
      </form>
      {active.length > 0 && (
        <div className="mt-5 border-t border-rule pt-4">
          <h3 className="t-label text-ink-3">Active here</h3>
          <ul className="mt-2 flex flex-col">
            {active.map((a) => (
              <li
                key={a.id}
                className="flex min-h-[44px] items-center justify-between gap-3 border-b border-rule last:border-0"
              >
                <span className="t-small">{a.label.replace(`${name}: `, '')}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Delete alert: ${a.label}`}
                  onClick={() => {
                    saveAlerts(readAlerts().filter((x) => x.id !== a.id));
                    toast('Alert deleted', () => saveAlerts([...readAlerts(), a]));
                  }}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          <Link className="link mt-2 inline-block t-label" href="/alerts">
            All alerts
          </Link>
        </div>
      )}
    </div>
  );
}
