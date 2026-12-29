import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { wordFile } from '../scripts/word-files';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import { native } from './native';
import { shapeOf } from './shape';

/** Half of the time between two frames at 60 Hz, on a computer. */
const MOST_MILLISECONDS = 8;
const LONG: Partial<Record<Language, string[]>> = {
  en: ['seeyoutomorrowmorning', 'internationalizatoin', 'qwertyuiopasdfghjklzxcvbnmqwert'],
  de: ['wohnungsbesichtigung', 'donaudampfschiff', 'haustürschlüssel', 'geschwindigkeitsbegrenzung'],
  nl: ['verzekeringsmaatschappij', 'arbeidsongeschiktheidsverzekering'],
  fr: ['anticonstitutionnellement', 'rendezvousdemainmatin', 'gouvernementaux'],
  it: ['precipitevolissimevolmente', 'civediamodomanimattina'],
  es: ['desafortunadamente', 'nosvemosmananaporlamanana'],
  pt: ['inconstitucionalmente', 'atequartafeirademanha'],
};

for (const [language, words] of Object.entries(LONG) as [Language, string[]][]) {
  test(`${language}: long and unknown words are corrected in time after every letter`, (context) => {
    const dictionary = readFileSync(wordFile(`${language}.dict`));
    const book = new WordBook(native, { dictionary: new Uint8Array(dictionary).buffer, pairs: null, characters: null }, language, letterLayout(language, shapeOf(0, true)));
    let slowest = { word: '', time: 0 };
    for (const word of words) {
      for (let length = 1; length <= word.length; length++) {
        const taps = [...word.slice(0, length)].map((letter) => ({ letter, point: null }));
        // The best of three, because other programs can interrupt one of them.
        const time = Math.min(...[1, 2, 3].map(() => {
          const start = performance.now();
          book.suggest(taps);
          return performance.now() - start;
        }));
        if (time > slowest.time) slowest = { word: word.slice(0, length), time };
      }
    }
    book.close();
    context.diagnostic(`${language} slowest: ${slowest.word} ${slowest.time.toFixed(1)} ms`);
    assert.ok(slowest.time < MOST_MILLISECONDS, `${slowest.word}: ${slowest.time.toFixed(1)} ms`);
  });
}
