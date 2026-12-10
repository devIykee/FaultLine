/** Rift lifecycle (B9 step 5) as a pure state machine. */
import { streetRateConfig } from './config.js';

export interface RiftState {
  open: boolean;
  openedAt: number | null;
  above: number;
  below: number;
  peakNet: number;
  sumNet: number;
  snapshots: number;
  /** Snapshots in the current pending run, kept so the rift opens at the first of the three. */
  pendingSince: number | null;
}

export const initialRift = (): RiftState => ({
  open: false,
  openedAt: null,
  above: 0,
  below: 0,
  peakNet: 0,
  sumNet: 0,
  snapshots: 0,
  pendingSince: null,
});

export type RiftEvent =
  | { type: 'opened'; at: number }
  | { type: 'updated' }
  | { type: 'closed'; at: number }
  | null;

export function stepRift(
  s: RiftState,
  net: number,
  at: number,
  cfg = streetRateConfig,
): { state: RiftState; event: RiftEvent } {
  const n = { ...s };
  if (!n.open) {
    if (net >= cfg.openNet) {
      n.above++;
      if (n.pendingSince == null) n.pendingSince = at;
    } else {
      n.above = 0;
      n.pendingSince = null;
    }
    if (n.above >= cfg.snapshotsInARow) {
      n.open = true;
      n.openedAt = n.pendingSince ?? at;
      n.peakNet = net;
      n.sumNet = net;
      n.snapshots = 1;
      n.below = 0;
      return { state: n, event: { type: 'opened', at: n.openedAt } };
    }
    return { state: n, event: null };
  }
  n.snapshots++;
  n.sumNet += net;
  n.peakNet = Math.max(n.peakNet, net);
  n.below = net < cfg.closeNet ? n.below + 1 : 0;
  if (n.below >= cfg.snapshotsInARow) {
    return { state: { ...initialRift() }, event: { type: 'closed', at } };
  }
  return { state: n, event: { type: 'updated' } };
}

/** A snapshot round with no eligible tickers: it breaks an opening run and counts toward closing. */
export function missRift(
  s: RiftState,
  at: number,
  cfg = streetRateConfig,
): { state: RiftState; event: RiftEvent } {
  if (!s.open) return { state: { ...s, above: 0, pendingSince: null }, event: null };
  const below = s.below + 1;
  if (below >= cfg.snapshotsInARow) return { state: { ...initialRift() }, event: { type: 'closed', at } };
  return { state: { ...s, below }, event: { type: 'updated' } };
}

export function isPersistent(openedAt: number, now: number, cfg = streetRateConfig): boolean {
  return now - openedAt >= cfg.persistentHours * 3600_000;
}

export function meanNet(s: RiftState): number {
  return s.snapshots ? s.sumNet / s.snapshots : 0;
}
