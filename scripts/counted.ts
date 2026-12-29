import { execFileSync } from 'node:child_process';
import type { WordEntry } from './lexicon';
import type { Language } from '../entry/src/main/ets/engine/languages';

/** Tatoeba's names of the languages whose words are counted from its sentences. */
export const COUNTED: Partial<Record<Language, string>> = { id: 'ind', ms: 'zsm', fil: 'tgl', vi: 'vie', kk: 'kaz', kk_Latn: 'kaz', ar: 'ara', ug: 'uig' };
/** One use alone is often a typing error. */
const LEAST_USES = 2;
const HIGHEST = 220;
/** Frequencies fall by this much each time a word is half as common. */
const STEPS = 9;
const OTHER_SCRIPTS: Language[] = ['kk', 'kk_Latn', 'ar', 'ug'];
/** The Kazakh Latin alphabet of 2021. */
const LATIN: Partial<Record<string, string>> = {
  а: 'a', ә: 'ä', б: 'b', в: 'v', г: 'g', ғ: 'ğ', д: 'd', е: 'e', ё: 'io', ж: 'j', з: 'z', и: 'ı', й: 'ı', к: 'k', қ: 'q', л: 'l', м: 'm', н: 'n', ң: 'ñ',
  о: 'o', ө: 'ö', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'ū', ү: 'ü', ф: 'f', х: 'h', һ: 'h', ц: 'ts', ч: 'tş', ш: 'ş', щ: 'ştş', ъ: '', ы: 'y', і: 'i',
  ь: '', э: 'e', ю: 'iu', я: 'ia',
};

function latin(word: string): string {
  const small = word.toLowerCase().split('').map((letter) => LATIN[letter] ?? letter).join('');
  const isTitle = word.charAt(0) !== word.charAt(0).toLowerCase();
  return isTitle ? (small.startsWith('i') ? 'İ' : small.charAt(0).toUpperCase()) + small.slice(1) : small;
}

interface Uses { all: number; small: number; capital: number }

function wordsIn(line: string): string[] {
  const text = (line.split('\t')[2] ?? '').normalize('NFC').replace(/’/g, "'").replace(/[\u064b-\u0652]/g, '');
  return text.match(/\p{L}[\p{L}\p{M}']*/gu) ?? [];
}

function count(uses: Map<string, Uses>, word: string, isFirst: boolean): void {
  const key = word.toLowerCase();
  const known = uses.get(key) ?? { all: 0, small: 0, capital: 0 };
  known.all++;
  if (!isFirst) known[word === key ? 'small' : 'capital']++;
  uses.set(key, known);
}

/** Counts the words of a sentence list; a word that has a capital inside sentences keeps it. */
export function countedWords(language: Language, file: string): WordEntry[] {
  const uses = new Map<string, Uses>();
  const isForeign = (word: string): boolean => OTHER_SCRIPTS.includes(language) && /[a-z]/i.test(word);
  for (const line of execFileSync('bzip2', ['-dc', file], { maxBuffer: 2 ** 30 }).toString('utf8').split('\n')) {
    wordsIn(line).forEach((word, at) => { if (!isForeign(word)) count(uses, word.replace(/'+$/, ''), at === 0); });
  }
  const most = Math.max(...[...uses.values()].map(({ all }) => all));
  return [...uses].filter(([, { all }]) => all >= LEAST_USES).map(([key, { all, small, capital }]) => {
    const word = capital > small ? key.charAt(0).toUpperCase() + key.slice(1) : key;
    return { word: language === 'kk_Latn' ? latin(word) : word, freq: Math.max(2, HIGHEST + STEPS * Math.log2(all / most)) };
  });
}
