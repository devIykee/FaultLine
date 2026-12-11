/** Groups launches into themes (B8 step 3). Pure and in-memory; the worker persists the result. */
import { type Normalized, normalizeName } from './normalize.js';

export interface ThemeRep {
  words: string[];
  joined: string;
  cjk: boolean;
}

export interface Theme {
  id: string;
  reps: ThemeRep[];
  labelCounts: Map<string, number>;
  firstSeenAt: number;
  lastSeenAt: number;
  memberCount: number;
}

export function ngrams(s: string, n: number): Set<string> {
  const out = new Set<string>();
  const chars = [...s];
  if (chars.length < n) {
    if (chars.length > 0) out.add(chars.join(''));
    return out;
  }
  for (let i = 0; i + n <= chars.length; i++) out.add(chars.slice(i, i + n).join(''));
  return out;
}

export function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Similarity score between a launch and a representative, or 0 when none of the rules match. */
export function similarity(a: Normalized | ThemeRep, b: ThemeRep): number {
  if (!a.joined || !b.joined) return 0;
  let best = 0;
  const wj = jaccard(new Set(a.words), new Set(b.words));
  if (wj >= 0.5) best = Math.max(best, wj);
  const la = [...a.joined].length;
  const lb = [...b.joined].length;
  const cjk = a.cjk || b.cjk;
  if (la >= 4 && lb >= 4) {
    const n = cjk ? 2 : 3;
    const tj = jaccard(ngrams(a.joined, n), ngrams(b.joined, n));
    if (tj >= 0.6) best = Math.max(best, tj);
  }
  const [short, long, ls, ll] = la <= lb ? [a.joined, b.joined, la, lb] : [b.joined, a.joined, lb, la];
  if (ls >= 5 && ls >= 0.6 * ll && long.includes(short)) best = Math.max(best, ls / ll);
  return best;
}

export function titleCase(s: string): string {
  return s.replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
}

export class ThemeIndex {
  private themes = new Map<string, Theme>();
  private gramIndex = new Map<string, Set<string>>();
  private wordIndex = new Map<string, Set<string>>();
  private seq = 0;

  constructor(private readonly newId: () => string = () => `t${++this.seq}`) {}

  get size(): number {
    return this.themes.size;
  }

  get(id: string): Theme | undefined {
    return this.themes.get(id);
  }

  all(): Theme[] {
    return [...this.themes.values()];
  }

  /** Restores a theme from storage. */
  load(theme: Theme): void {
    this.themes.set(theme.id, theme);
    for (const r of theme.reps) this.indexRep(theme.id, r);
  }

  private indexRep(id: string, r: ThemeRep): void {
    for (const g of ngrams(r.joined, r.cjk ? 2 : 3)) {
      const s = this.gramIndex.get(g) ?? new Set<string>();
      this.gramIndex.set(g, s);
      s.add(id);
    }
    for (const w of r.words) {
      const s = this.wordIndex.get(w) ?? new Set<string>();
      this.wordIndex.set(w, s);
      s.add(id);
    }
  }

  private candidates(n: Normalized): Set<string> {
    const out = new Set<string>();
    for (const w of n.words) for (const id of this.wordIndex.get(w) ?? []) out.add(id);
    for (const g of ngrams(n.joined, n.cjk ? 2 : 3))
      for (const id of this.gramIndex.get(g) ?? []) out.add(id);
    return out;
  }

  /** Finds the best active theme for a name, or starts a new one. Returns the theme id. */
  assign(
    name: string | null | undefined,
    symbol: string | null | undefined,
    at: number,
  ): { id: string; isNew: boolean } | null {
    const n = normalizeName(name, symbol);
    if (!n.joined) return null;
    const activeSince = at - 24 * 3600_000;
    let bestId: string | null = null;
    let bestScore = 0;
    for (const id of this.candidates(n)) {
      const t = this.themes.get(id);
      if (!t || t.lastSeenAt < activeSince) continue;
      for (const r of t.reps) {
        const sc = similarity(n, r);
        if (sc > bestScore) {
          bestScore = sc;
          bestId = id;
        }
      }
    }
    const label = n.ordered;
    if (bestId) {
      const t = this.themes.get(bestId)!;
      t.memberCount++;
      t.lastSeenAt = Math.max(t.lastSeenAt, at);
      t.labelCounts.set(label, (t.labelCounts.get(label) ?? 0) + 1);
      if (t.reps.length < 5 && !t.reps.some((r) => r.joined === n.joined)) {
        const rep = { words: n.words, joined: n.joined, cjk: n.cjk };
        t.reps.push(rep);
        this.indexRep(t.id, rep);
      }
      return { id: bestId, isNew: false };
    }
    const id = this.newId();
    const rep = { words: n.words, joined: n.joined, cjk: n.cjk };
    this.themes.set(id, {
      id,
      reps: [rep],
      labelCounts: new Map([[label, 1]]),
      firstSeenAt: at,
      lastSeenAt: at,
      memberCount: 1,
    });
    this.indexRep(id, rep);
    return { id, isNew: true };
  }

  /** Most common normalized name among members, in title case. */
  label(id: string): string {
    const t = this.themes.get(id);
    if (!t) return '';
    let best = '';
    let count = -1;
    for (const [l, c] of t.labelCounts) if (c > count) [best, count] = [l, c];
    return titleCase(best);
  }

  /** Drops themes not seen for a day so memory stays bounded. */
  prune(now: number): void {
    for (const [id, t] of this.themes) {
      if (t.lastSeenAt >= now - 48 * 3600_000) continue;
      this.themes.delete(id);
      for (const r of t.reps) {
        for (const g of ngrams(r.joined, r.cjk ? 2 : 3)) this.gramIndex.get(g)?.delete(id);
        for (const w of r.words) this.wordIndex.get(w)?.delete(id);
      }
    }
  }
}
