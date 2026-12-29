import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { aimedKey, centerOf, letterLayout } from '../entry/src/main/ets/engine/layout';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import { wordFile } from '../scripts/word-files';
import { commonWords, keyOf, random, tapper } from './fingers';
import { native } from './native';
import { shapeOf } from './shape';

type Tested = 'en' | 'de';
const layoutOf = (language: Tested) => letterLayout(language, shapeOf(0, true));
const open = (language: Tested) =>
  new WordBook(native, { dictionary: new Uint8Array(readFileSync(wordFile(`${language}.dict`))).buffer, pairs: null, characters: null }, language, layoutOf(language));
const books = { en: open('en'), de: open('de') };

/** Taps on the wrong keys, but off-centre toward the letters that were meant, as fingers land without looking. */
function blindTaps(typed: string, meant: string) {
  const layout = layoutOf('en');
  return [...typed].map((letter, i) => {
    const [hit, aim] = [keyOf(layout, letter), keyOf(layout, meant[i])];
    assert.ok(hit && aim);
    const [from, to] = [centerOf(hit), centerOf(aim)];
    return { letter, point: { x: from.x + 0.4 * (to.x - from.x), y: from.y + 0.4 * (to.y - from.y) } };
  });
}

test('words typed with the eyes closed are found, even when most letters are wrong', () => {
  const wanted = { jrkkp: 'hello', wpykfuou: 'would you', kije: 'like', tpaqim: 'to swim' };
  for (const [typed, words] of Object.entries(wanted)) {
    const found = books.en.suggest(blindTaps(typed, words.replace(' ', '')));
    assert.equal(found[0]?.word, words, `${typed}: ${found.map((candidate) => candidate.word)}`);
  }
});

test('two long words without a space are found', () => {
  for (const [first, second] of [['international', 'company'], ['important', 'information'], ['understanding', 'everything']]) {
    const found = books.en.suggest([...first + second].map((letter) => ({ letter, point: null })));
    assert.equal(found[0]?.word, `${first} ${second}`);
  }
});

test('a carefully typed unknown name stays as it is', () => {
  for (const name of ['zorgblat', 'kaiju', 'xiomara']) {
    const best = books.en.suggest([...name].map((letter) => ({ letter, point: null })))[0];
    assert.ok(best === undefined || best.cost > 0.4, `${name}: ${best?.word} ${best?.cost}`);
  }
});

/** The share of common words that come out right when taps scatter around their keys. */
function shareRight(language: Tested, scatter: number): number {
  const book = books[language];
  const layout = layoutOf(language);
  const next = random(29);
  const tap = tapper({ scatter, aim: { x: 0, y: 0 } }, next);
  const words = commonWords(book, 110, 3).filter((word) => [...word].every((letter) => keyOf(layout, letter) !== undefined));
  let right = 0;
  const count = 300;
  for (let i = 0; i < count; i++) {
    const word = words[Math.floor(next() * words.length)];
    let typed = '';
    const taps = [...word].map((letter) => {
      const key = keyOf(layout, letter);
      assert.ok(key);
      const point = tap(key);
      const { label } = aimedKey(layout, point, book.nextLetters(typed), book.frequency(typed) >= 100);
      typed += label.length === 1 ? label : '';
      return { letter: label, point };
    }).filter(({ letter }) => letter.length === 1);
    right += typed === word || book.suggest(taps)[0]?.word.toLowerCase() === word ? 1 : 0;
  }
  return right / count;
}

const LEAST: [number, Record<Tested, number>][] = [
  [0.2, { en: 0.98, de: 0.98 }], [0.3, { en: 0.95, de: 0.96 }], [0.4, { en: 0.86, de: 0.89 }], [0.5, { en: 0.73, de: 0.79 }],
];
for (const [scatter, least] of LEAST) {
  test(`loose taps with a scatter of ${scatter} keys still give the word`, () => {
    for (const language of ['en', 'de'] as Tested[]) {
      const share = shareRight(language, scatter);
      assert.ok(share >= least[language], `${language}: ${(100 * share).toFixed(1)}% right`);
    }
  });
}
