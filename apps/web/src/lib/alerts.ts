'use client';

/** Alerts live in this browser and fire while Faultline is open (B10 "Alert", P1). */
export interface AlertRule {
  id: string;
  kind: 'price_move' | 'graduates' | 'theme_trends' | 'gap_above' | 'net_above' | 'rift_closes';
  label: string;
  /** API path to poll for the market's current numbers. */
  source: string;
  /** Baseline captured when the alert was created. */
  base: number | null;
  createdAt: number;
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
}
