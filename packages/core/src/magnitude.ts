/**
 * Magnitude: M = log10(r × R), where r is the theme's launches in the burst interval and
 * R = (r / d over the interval) / p0. Size times surprise; each step up is ten times more.
 */
export function magnitude(r: number, d: number, p0: number): number {
  if (r <= 0 || d <= 0 || p0 <= 0) return 0;
  const R = r / d / p0;
  return Math.log10(r * R);
}

export function formatMagnitude(m: number): string {
  return `M${(Math.round(m * 10) / 10).toFixed(1)}`;
}
