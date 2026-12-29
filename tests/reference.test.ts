import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WordEntry } from '../scripts/lexicon';
import { buildLexicon } from '../scripts/lexicon';
import type { Language } from '../entry/src/main/ets/engine/languages';
import type { Key, Point, Shape } from '../entry/src/main/ets/engine/layout';
import { centerOf, letterLayout } from '../entry/src/main/ets/engine/layout';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import { native } from './native';
import { ENGLISH, GERMAN } from './words';
import { shapeOf } from './shape';

interface Tap {
  letter: string;
  point: Point;
}

const PAIRS: Record<string, string> = { ß: 'ss', ä: 'ae', ö: 'oe', ü: 'ue' };
const LIMITS = [0, 0.17, 0.67, 1.02, 1.02, 1.62, 1.62, 1.62];

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** The prices of precise and loose typing, as core/src/search.rs has them. */
const PRECISE = {
  rarity: 0.8, omit: 0.45, omitDouble: 0.25, insert: 0.8, insertDouble: 0.45, swap: 0.35, first: 0.15, space: 0.4, distance: 0.45,
};
const LOOSE: typeof PRECISE = {
  rarity: 1.1, omit: 0.6, omitDouble: 0.4, insert: 0.8, insertDouble: 0.6, swap: 0.5, first: 0.15, space: 0.6, distance: 0.2,
};
type Prices = typeof PRECISE;

function squaredGap(letter: string, point: Point, keys: Key[]): number {
  const centers = keys.filter((key) => key.label === letter).map(centerOf);
  return Math.min(Infinity, ...centers.map((c) => (c.x - point.x) ** 2 + (c.y - point.y) ** 2));
}

/** The prices for taps: the farther they land from the middle of their keys, the looser the typing. */
function pricesFor(taps: Tap[], keys: Key[]): Prices {
  const looseness = taps.reduce((sum, { letter, point }) => sum + squaredGap(letter, point, keys), 0) / taps.length;
  const share = Math.min(1, Math.max(0, (looseness - 0.06) / 0.08));
  const names = Object.keys(PRECISE) as (keyof Prices)[];
  return Object.fromEntries(names.map((name) => [name, PRECISE[name] + share * (LOOSE[name] - PRECISE[name])])) as Prices;
}

/** The cost of reading one tap as a letter: how much farther its key is than the typed one. */
function readingCost(letter: string, { letter: typed, point }: Tap, keys: Key[], prices: Prices): number {
  if (letter === typed) return 0;
  const distance = (wanted: string): number => Math.min(1, prices.distance * squaredGap(wanted, point, keys));
  const beyond = (wanted: string): number => Math.max(0, distance(wanted) - distance(typed));
  const base = { ä: 'a', ö: 'o', ü: 'u' }[letter];
  if (base === undefined) return beyond(letter);
  const accent = keys.some((key) => key.label === letter) ? 0.1 : 0;
  return Math.min(beyond(letter), accent + (base === typed ? 0 : beyond(base)));
}

/** The cost of reading taps as a word: every combination of edits, without shortcuts. */
function costOf(word: string, taps: Tap[], keys: Key[], prices: Prices): number {
  const known = new Map<string, number>();
  const cost = (w: number, t: number): number => {
    if (w === 0 && t === 0) return 0;
    const id = `${w},${t}`;
    const cached = known.get(id);
    if (cached !== undefined) return cached;
    const letter = word[w - 1];
    const last = taps[t - 1]?.letter;
    const previous = taps[t - 2]?.letter;
    const ways: number[] = [];
    if (w > 0) {
      const omit = letter === word[w - 2] ? prices.omitDouble : prices.omit + (w === 1 ? prices.first : 0);
      ways.push(cost(w - 1, t) + (letter === "'" ? 0.1 : omit));
    }
    if (t > 0) ways.push(cost(w, t - 1) + (last === previous ? prices.insertDouble : prices.insert + (t === 1 ? prices.first : 0)));
    if (w > 0 && t > 0) ways.push(cost(w - 1, t - 1) + readingCost(letter, taps[t - 1], keys, prices));
    if (w > 0 && t > 1 && PAIRS[letter] === `${previous}${last}`) ways.push(cost(w - 1, t - 2) + 0.1);
    if (w > 1 && t > 1 && last !== previous && letter === previous && word[w - 2] === last) {
      ways.push(cost(w - 2, t - 2) + prices.swap + (t === 2 ? prices.first : 0));
    }
    const lowest = Math.min(...ways);
    known.set(id, lowest);
    return lowest;
  };
  return cost(word.length, taps.length);
}

interface Found {
  word: string;
  freq: number;
  cost: number;
  score: number;
}

function singles(taps: Tap[], words: WordEntry[], keys: Key[], prices: Prices): Found[] {
  const limit = LIMITS[taps.length] ?? 2.22;
  return words
    .filter(({ word, freq }) => freq > 1 && Math.abs(word.length - taps.length) <= 3)
    .map(({ word, freq }) => ({ word, freq, cost: costOf(word.toLowerCase(), taps, keys, prices) }))
    .filter(({ cost }) => cost <= limit)
    .map((found) => ({ ...found, score: found.cost + prices.rarity * (1 - found.freq / 255) }))
    .sort((a, b) => a.score - b.score);
}

/** Two common words with the space missing: the best word for each side of every split. */
function pairs(taps: Tap[], words: WordEntry[], keys: Key[], prices: Prices): Found[] {
  const common = (part: Tap[]): Found | undefined => {
    const [best] = singles(part, words, keys, prices).filter(({ freq }) => freq >= 100);
    return best !== undefined && (best.word.length > 1 || ['a', 'I'].includes(best.word)) ? best : undefined;
  };
  const most = 1.32 + prices.space + prices.rarity * (1 - 100 / 255);
  const all = taps.slice(1).flatMap((_, i) => {
    const [first, second] = [common(taps.slice(0, i + 1)), common(taps.slice(i + 1))];
    if (first === undefined || second === undefined) return [];
    const [cost, freq] = [first.cost + second.cost + prices.space, Math.min(first.freq, second.freq)];
    return [{ word: `${first.word} ${second.word}`, freq, cost, score: cost + prices.rarity * (1 - freq / 255) }];
  });
  return all.filter(({ score }) => score < most);
}

function expectedScores(taps: Tap[], words: WordEntry[], keys: Key[]): number[] {
  const prices = pricesFor(taps, keys);
  const found = singles(taps, words, keys, prices);
  const [pair] = pairs(taps, words, keys, prices).sort((a, b) => a.score - b.score);
  const isBetter = pair !== undefined && (found.length === 0 || pair.score < found[0].score);
  return [...(isBetter ? [pair] : []), ...found].slice(0, 16).map(({ score }) => score);
}

function garble(word: string, letters: string, next: () => number): string {
  const text = word.split('');
  const edits = 1 + Math.floor(next() * 3);
  for (let i = 0; i < edits; i++) {
    const at = Math.floor(next() * text.length);
    const letter = letters[Math.floor(next() * letters.length)];
    switch (Math.floor(next() * 5)) {
      case 0: text.splice(at, 1); break;
      case 1: text.splice(at, 0, letter); break;
      case 2: text[at] = letter; break;
      case 3: text.splice(at, 2, ...text.slice(at, at + 2).reverse()); break;
      default: text.splice(at, 0, text[at]);
    }
  }
  return text.join('');
}

const WHOLE: Shape = shapeOf(0, true);

function compare(language: Language, words: WordEntry[], seed: number, shape: Shape = WHOLE): void {
  const layout = letterLayout(language, shape);
  const book = new WordBook(native, { dictionary: buildLexicon(words, 'en'), pairs: null, characters: null }, 'en', layout);
  const keys = layout.keys.filter((key) => key.kind === 'letter');
  const letters = keys.map((key) => key.label).join('');
  const next = random(seed);
  let matches = 0;
  for (let round = 0; round < 250; round++) {
    const source = words[Math.floor(next() * words.length)].word.toLowerCase();
    const typed = garble(source, letters, next).split('').filter((letter) => letters.includes(letter));
    const taps = typed.map((letter) => {
      const same = keys.filter((key) => key.label === letter);
      const key = same[Math.floor(next() * same.length)];
      return { letter, point: { x: key.x + next(), y: key.y + next() } };
    });
    if (taps.length === 0) continue;
    const expected = expectedScores(taps, words, keys);
    const actual = book.suggest(taps).map((candidate) => candidate.score);
    assert.equal(actual.length, expected.length, typed.join(''));
    actual.forEach((score, i) => assert.ok(Math.abs(score - expected[i]) < 2e-4, `${typed.join('')}: ${actual} ${expected}`));
    matches += expected.length;
  }
  assert.ok(matches > 150, `only ${matches} candidates compared`);
}

test('the fast search finds the same English candidates as a full comparison', () => compare('en', ENGLISH, 11));

test('the fast search finds the same German candidates as a full comparison', () => {
  const single = GERMAN.filter(({ word }) => !['Essen', 'Morgen'].includes(word));
  compare('de', single, 23);
});

test('crowded dictionaries with many near words give the same best five', () => {
  const next = random(5);
  const words = new Map<string, number>();
  while (words.size < 400) {
    const word = Array.from({ length: 2 + Math.floor(next() * 5) }, () => "aesr'"[Math.floor(next() * 5)]).join('');
    words.set(word, 1 + Math.floor(next() * 255));
  }
  compare('en', [...words].map(([word, freq]) => ({ word, freq })), 31);
});

test('letters that a split layout has twice count from the nearer key', () => {
  compare('en', ENGLISH, 47, shapeOf(16, true));
});
