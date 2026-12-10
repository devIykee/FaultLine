/** Turns a token name into comparable words. See build brief B8 step 2. */

export interface Normalized {
  words: string[];
  /** The kept words in their original order, for labels. */
  ordered: string;
  joined: string;
  cjk: boolean;
}

const AFFIXES = new Set([
  'baby',
  'mini',
  'mega',
  'super',
  'official',
  'real',
  'the',
  'og',
  'inu',
  'coin',
  'token',
  'sol',
  'solana',
  'on',
  'of',
  'a',
  'an',
]);

const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Emoji_Component}‍️]/gu;
const VERSION = /\s(v?\d+(\.\d+)?|ii|iii)$/;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

export function normalizeName(name: string | null | undefined, symbol?: string | null): Normalized {
  const source = (name && name.trim()) || (symbol && symbol.trim()) || '';
  // 1. split camelCase before lowercasing
  let s = source.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2');
  // 2. NFKC + lowercase
  s = s.normalize('NFKC').toLowerCase();
  // 3. remove emoji (keep digits, which \p{Emoji_Component} would otherwise catch)
  s = s.replace(EMOJI, (ch) => (/[0-9#*]/.test(ch) ? ch : ' '));
  // 4. strip diacritics
  s = s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
  // 5. trailing version marker
  s = s.replace(/\s+/g, ' ').trim().replace(VERSION, '');
  // 6 and 7. keep letters of any script and digits, everything else becomes a space
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const all = s.split(' ').filter(Boolean);
  const kept = all.filter((w) => !AFFIXES.has(w));
  const chosen = kept.length > 0 ? kept : all;
  const words = [...new Set(chosen)].sort();
  const joined = words.join('');
  return { words, ordered: [...new Set(chosen)].join(' '), joined, cjk: CJK.test(joined) };
}
