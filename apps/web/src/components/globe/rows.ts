import type { CurrencyRow } from '@/server/queries';

/** The fields the globe reads. Today sends only these, so its HTML stays the size it was. */
export type GlobeRow = Pick<
  CurrencyRow,
  | 'fiat'
  | 'country'
  | 'rawPremium'
  | 'netOn1000'
  | 'costs'
  | 'depthUsd'
  | 'estimated'
  | 'takenAt'
  | 'closedAt'
  | 'confidence'
> & { rift: { id: string; openedAt: number } | null };

export const toGlobeRows = (rows: CurrencyRow[]): GlobeRow[] =>
  rows.map((r) => ({
    fiat: r.fiat,
    country: r.country,
    rawPremium: r.rawPremium,
    netOn1000: r.netOn1000,
    costs: r.costs,
    depthUsd: r.depthUsd,
    estimated: r.estimated,
    takenAt: r.takenAt,
    closedAt: r.closedAt,
    confidence: r.confidence,
    rift: r.rift ? { id: r.rift.id, openedAt: r.rift.openedAt } : null,
  }));
