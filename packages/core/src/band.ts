/** Seismograph band geometry: one bar per bin, height k·√launches. */
export function barHeights(counts: number[], maxHeight: number, minHeight = 4): number[] {
  const peak = Math.max(1, ...counts.map((c) => Math.sqrt(c)));
  const k = (maxHeight - minHeight) / peak;
  return counts.map((c) => minHeight + k * Math.sqrt(c));
}

export interface Flag {
  x: number;
  magnitude: number;
  label: string;
}

/** When two flags sit within minGap px, the larger burst keeps its label and the other becomes a mark. */
export function placeFlags<T extends Flag>(flags: T[], minGap = 56): (T & { showLabel: boolean })[] {
  const byMag = [...flags].sort((a, b) => b.magnitude - a.magnitude);
  const kept: T[] = [];
  for (const f of byMag) if (kept.every((k) => Math.abs(k.x - f.x) >= minGap)) kept.push(f);
  return flags.map((f) => ({ ...f, showLabel: kept.includes(f) }));
}
