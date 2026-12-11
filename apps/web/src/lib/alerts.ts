'use client';

/** Alerts live in this browser and fire while Faultline is open (B10 "Alert", P1). */
export interface AlertRule {
  id: string;
  kind: 'price_move' | 'graduates' | 'theme_trends' | 'gap_above' | 'net_above' | 'rift_closes';
  label: string;
  /** The line for threshold alerts: a premium as a fraction (gap_above) or dollars kept (net_above). */
  threshold?: number | null;
  /** The amount net_above is measured on, in USD. */
  size?: number | null;
  /** Where it fires. Only "browser" exists today. */
  channel?: 'browser';
  /** Page to open from the alerts list. */
  href?: string;
  /** API path to poll for the market's current numbers. */
  source: string;
  /** Baseline captured when the alert was created. */
  base: number | null;
  createdAt: number;
  /** The value seen at the last check, so threshold alerts fire on a crossing, not on a value already past it. */
  last?: number | null;
  /** The open rift being watched by a "rift closes" alert. */
  riftId?: string | null;
}

const KEY = 'faultline.alerts.v1';

export function readAlerts(): AlertRule[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function saveAlerts(list: AlertRule[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  window.dispatchEvent(new Event('faultline:alerts'));
}
