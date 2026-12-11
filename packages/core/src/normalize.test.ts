import { describe, expect, it } from 'vitest';
import { similarity, ThemeIndex } from './cluster.js';
import { normalizeName } from './normalize.js';

describe('normalizeName', () => {
  it('splits camelCase, drops affixes and versions', () => {
    expect(normalizeName('GoblinChair').words).toEqual(['chair', 'goblin']);
    expect(normalizeName('Baby Goblin Chair').words).toEqual(['chair', 'goblin']);
    expect(normalizeName('Goblin Chair 2.0').words).toEqual(['chair', 'goblin']);
    expect(normalizeName('Goblin Chair v2').words).toEqual(['chair', 'goblin']);
    expect(normalizeName('Goblin Chair III').words).toEqual(['chair', 'goblin']);
  });
  it('removes emoji and diacritics', () => {
    expect(normalizeName('Gōblin Chäir 🪑').joined).toBe('chairgoblin');
  });
  it('falls back to the symbol and keeps affix-only names', () => {
    expect(normalizeName(null, 'GOBCHAIR').joined).toBe('gobchair');
    expect(normalizeName('Official Coin').words).toEqual(['coin', 'official']);
  });
  it('keeps CJK letters', () => {
    const n = normalizeName('狗狗币');
    expect(n.joined).toBe('狗狗币');
    expect(n.cjk).toBe(true);
  });
});

function themesOf(names: string[]): string[] {
  const idx = new ThemeIndex();
  return names.map((n, i) => idx.assign(n, null, 1_000_000 + i)!.id);
}

describe('clustering', () => {
  it('groups the Goblin Chair family', () => {
    const ids = themesOf([
      'Goblin Chair',
      'GoblinChair',
      'Chair Goblin',
      'Baby Goblin Chair',
      'Goblin Chair 2.0',
    ]);
    expect(new Set(ids).size).toBe(1);
  });
  it('keeps Moon Tax and Moon Cat apart', () => {
    expect(new Set(themesOf(['Moon Tax', 'Moon Cat'])).size).toBe(2);
  });
  it('groups Frog Senate and Senate Frog', () => {
    expect(new Set(themesOf(['Frog Senate', 'Senate Frog'])).size).toBe(1);
  });
  it('keeps Pepe and Pepeline apart', () => {
    expect(new Set(themesOf(['Pepe', 'Pepeline'])).size).toBe(2);
  });
  it('joins emoji and accented variants to their plain versions', () => {
    expect(new Set(themesOf(['Goblin Chair', 'Gōblin Chair 🪑', 'GOBLIN CHAIR!!'])).size).toBe(1);
  });
  it('clusters CJK names with themselves', () => {
    expect(new Set(themesOf(['狗狗币之王', '狗狗币之王🚀', '狗狗币之王国'])).size).toBe(1);
    expect(new Set(themesOf(['狗狗币', '猫猫猫'])).size).toBe(2);
  });
  it('labels a theme with its most common name in title case', () => {
    const idx = new ThemeIndex();
    const { id } = idx.assign('Goblin Chair', null, 1)!;
    idx.assign('GoblinChair', null, 2);
    expect(idx.label(id)).toBe('Goblin Chair');
  });
  it('uses containment for longer names', () => {
    expect(similarity(normalizeName('Goblinchair'), normalizeName('Goblinchairs'))).toBeGreaterThan(0);
  });
  it('does not join themes older than a day', () => {
    const idx = new ThemeIndex();
    const a = idx.assign('Goblin Chair', null, 0)!.id;
    const b = idx.assign('Goblin Chair', null, 25 * 3600_000)!.id;
    expect(a).not.toBe(b);
  });
});
