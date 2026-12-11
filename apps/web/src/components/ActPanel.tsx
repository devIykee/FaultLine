'use client';
import { type ReactNode, useEffect, useState } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';
import { AutoHeight, CheckDraw, Tray } from './Tray';
import { WatchPanel } from './Watch';

type Tab = 'first' | 'watch' | 'alert';

/** "What you can do": one panel with three choices (B10 "The Act panel"). */
export function ActPanel({
  firstLabel,
  first,
  watch,
  alerts,
  footer,
}: {
  firstLabel: 'Trade' | 'Route';
  first: ReactNode;
  watch: { key: string; label: string; href: string };
  alerts: { choices: { kind: AlertRule['kind']; label: string }[]; source: string; base: number | null };
  footer?: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>('first');
  const tabs: [Tab, string][] = [
    ['first', firstLabel],
    ['watch', 'Watch'],
    ['alert', 'Alert'],
  ];
  return (
    <aside id="act" className="panel" aria-labelledby="act-h">
      <h2 id="act-h" className="text-[17px] font-[560] tracking-[-0.01em]">
        What you can do
      </h2>
      <div
        role="tablist"
        aria-label="What you can do"
        className="mt-4 grid grid-cols-3 gap-0.5 rounded-xl border border-rule bg-fill p-1"
      >
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={`min-h-[36px] rounded-[9px] text-[13.5px] font-[560] ${tab === id ? 'bg-white text-ink shadow-[0_1px_2px_rgba(17,17,17,.06)]' : 'text-ink-3 hover:text-ink'}`}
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
      <AutoHeight className="mt-5">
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
      {footer && <div className="hr mt-6 pt-4">{footer}</div>}
    </aside>
  );
}

function AlertPanel({
  choices,
  source,
  base,
}: {
  choices: { kind: AlertRule['kind']; label: string }[];
  source: string;
  base: number | null;
}) {
  const [kind, setKind] = useState(choices[0]!.kind);
  const [set, setSet] = useState<string | null>(null);
  const [perm, setPerm] = useState<string>('default');
  useEffect(() => setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission), []);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (typeof Notification !== 'undefined' && Notification.permission === 'default')
          setPerm(await Notification.requestPermission());
        const choice = choices.find((c) => c.kind === kind)!;
        const list = readAlerts().filter((a) => !(a.source === source && a.kind === kind));
        list.push({ id: `${Date.now()}`, kind, label: choice.label, source, base, createdAt: Date.now() });
        saveAlerts(list);
        setSet(choice.label);
      }}
    >
      {set ? (
        <Tray title="Alert set" tone="ok" onIcon={() => setSet(null)}>
          <div role="status" className="flex items-center gap-3">
            <CheckDraw size={30} />
            <p className="text-[13.5px] text-ink-2">
              Alert set: {set.toLowerCase()}. Alerts work while Faultline is open in this browser.
            </p>
          </div>
          {perm === 'denied' && (
            <p className="mt-3 text-[12.5px] text-ink-3">
              Notifications are blocked for this site, so the alert will show inside the page instead.
            </p>
          )}
        </Tray>
      ) : (
        <>
          <fieldset>
            <legend className="text-[13.5px] text-ink-2">Tell me when</legend>
            <div className="mt-3 flex flex-col gap-2">
              {choices.map((c) => (
                <label
                  key={c.kind}
                  className="flex min-h-[42px] cursor-pointer items-center gap-3 rounded-[10px] border border-rule px-3.5 text-[13.5px] has-[:checked]:border-ink"
                >
                  <input
                    type="radio"
                    name="alert"
                    value={c.kind}
                    checked={kind === c.kind}
                    onChange={() => setKind(c.kind)}
                    className="accent-[#111]"
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="btn btn-dark mt-4 h-11 w-full">
            Create alert
          </button>
        </>
      )}
    </form>
  );
}
