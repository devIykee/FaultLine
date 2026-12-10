'use client';
import { type ReactNode, useEffect, useState } from 'react';
import { type AlertRule, readAlerts, saveAlerts } from '@/lib/alerts';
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
      <h2 id="act-h" className="text-[22px] font-light tracking-[-0.02em]">
        What you can do
      </h2>
      <div role="tablist" aria-label="What you can do" className="mt-4 grid grid-cols-3 rounded-full bg-white/15 p-1">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={`min-h-[38px] rounded-full text-[13.5px] font-medium ${tab === id ? 'bg-white text-ink' : 'text-white'}`}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              const i = tabs.findIndex(([t]) => t === tab);
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]![0];
                setTab(next);
                document.getElementById(`tab-${next}`)?.focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-5" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'first' && first}
        {tab === 'watch' && <WatchPanel item={watch} />}
        {tab === 'alert' && <AlertPanel {...alerts} />}
      </div>
      {footer && <div className="hr mt-6 pt-4">{footer}</div>}
    </aside>
  );
}

function AlertPanel({ choices, source, base }: { choices: { kind: AlertRule['kind']; label: string }[]; source: string; base: number | null }) {
  const [kind, setKind] = useState(choices[0]!.kind);
  const [msg, setMsg] = useState('');
  const [perm, setPerm] = useState<string>('default');
  useEffect(() => setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission), []);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') setPerm(await Notification.requestPermission());
        const choice = choices.find((c) => c.kind === kind)!;
        const list = readAlerts().filter((a) => !(a.source === source && a.kind === kind));
        list.push({ id: `${Date.now()}`, kind, label: choice.label, source, base, createdAt: Date.now() });
        saveAlerts(list);
        setMsg(`Alert set: ${choice.label.toLowerCase()}. Alerts work while Faultline is open in this browser.`);
      }}
    >
      <fieldset>
        <legend className="text-[13.5px] opacity-90">Tell me when</legend>
        <div className="mt-3 flex flex-col gap-2">
          {choices.map((c) => (
            <label key={c.kind} className="flex min-h-[42px] cursor-pointer items-center gap-3 rounded-full bg-white/12 px-4 text-[13.5px]">
              <input type="radio" name="alert" value={c.kind} checked={kind === c.kind} onChange={() => setKind(c.kind)} className="accent-white" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="btn btn-dark mt-4 h-12 w-full">
        Create alert
      </button>
      {perm === 'denied' && <p className="mt-2 text-[12.5px] opacity-85">Notifications are blocked for this site, so the alert will show inside the page instead.</p>}
      <p className="mt-3 text-[13px]" role="status">
        {msg}
      </p>
    </form>
  );
}
