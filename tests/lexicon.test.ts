import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLexicon } from '../scripts/lexicon';
import type { WordEntry } from '../scripts/lexicon';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import { native } from './native';
import { ENGLISH, GERMAN } from './words';
import { shapeOf } from './shape';

function open(dictionary: ArrayBuffer) {
  const book = new WordBook(native, { dictionary, pairs: null, characters: null }, 'en', letterLayout('en', shapeOf(0, false)));
  return { lookup: (word: string) => book.spell(word, false), nextLetters: (prefix: string) => book.nextLetters(prefix) };
}

const build = (entries: WordEntry[]) => open(buildLexicon(entries, 'en'));
const english = build(ENGLISH);
const german = build(GERMAN);

test('every word can be found again, in any case, with its normal spelling', () => {
  for (const { word } of ENGLISH) assert.equal(english.lookup(word.toLowerCase()), word);
  assert.equal(english.lookup('IPHONE'), 'iPhone');
  assert.equal(german.lookup('haus'), 'Haus');
  assert.equal(german.lookup('straße'), 'Straße');
});

test('a spelling with two cases keeps the more frequent one', () => {
  assert.equal(german.lookup('ESSEN'), 'essen');
  assert.equal(german.lookup('morgen'), 'morgen');
});

test('prefixes and unknown words are not words', () => {
  for (const text of ['', 'hel', 'helloo', 'xyz', 'grün']) assert.equal(english.lookup(text), null);
});

test('next letters are weighted by the best word behind them', () => {
  const next = english.nextLetters('hel');
  assert.equal(next.size, 3);
  assert.equal(next.get('p'), 165);
  assert.equal(next.get('l'), 150);
  assert.equal(next.get('d'), 140);
  assert.equal(english.nextLetters('xq').size, 0);
});

test('a file with a wrong header is rejected', () => {
  assert.throws(() => open(new ArrayBuffer(64)), /not usable/);
  assert.throws(() => open(buildLexicon(ENGLISH, 'en').slice(0, 200)), /not usable/);
});

test('an empty word list gives a dictionary without words', () => {
  assert.equal(build([]).lookup('a'), null);
});

test('large dictionaries survive packing, including many unusual spellings', () => {
  const words = Array.from({ length: 900 }, (_, i) => {
    const code = i.toString(26).split('').map((c) => String.fromCharCode(97 + parseInt(c, 26))).join('');
    return { word: `x${code}Q`, freq: 1 + (i % 255) };
  });
  const lexicon = build(words);
  for (const { word } of words) assert.equal(lexicon.lookup(word.toLowerCase()), word);
});

test('frequencies are limited to 1 to 255 and duplicates do not depend on order', () => {
  const lexicon = build([{ word: 'a', freq: 900 }, { word: 'b', freq: 0 }, { word: 'c', freq: 7.6 }]);
  assert.deepEqual([...lexicon.nextLetters('')], [['a', 255], ['b', 1], ['c', 8]]);
  const rare = { word: 'Polish', freq: 50 };
  const common = { word: 'polish', freq: 90 };
  for (const entries of [[rare, common], [common, rare]]) {
    assert.equal(build(entries).lookup('polish'), 'polish');
  }
});

test('more letters than one byte can number are rejected', () => {
  const entries = Array.from({ length: 256 }, (_, i) => ({ word: String.fromCharCode(0x4e00 + i), freq: 9 }));
  assert.throws(() => buildLexicon(entries, 'en'), /too many different letters: 256/);
  const lexicon = build(entries.slice(1));
  assert.equal(lexicon.lookup(entries[255].word), entries[255].word);
});
