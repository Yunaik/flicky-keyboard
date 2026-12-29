import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { PLAIN_FIELD } from '../entry/src/main/ets/engine/session';
import { sentences } from './full';
import { Typist } from './typist';

for (const language of ['en', 'de'] as Language[]) {
  test(`${language}: the previous word helps with sentences it was not counted from`, (context) => {
    const share = (readsPrevious: boolean): number =>
      new Typist(language, { scatter: 0.35, aim: { x: 0, y: 0 } }, { readsPrevious }).shareOfSentences(sentences(language));
    const [before, after] = [share(false), share(true)];
    context.diagnostic(`${language} sentences: ${(100 * before).toFixed(1)}% alone, ${(100 * after).toFixed(1)}% with the previous word`);
    assert.ok(after >= 0.91 && after - before >= 0.01, `${before} ${after}`);
  });

  // German words with an umlaut are typed without it.
  test(`${language}: sentences come out right with swipes and with taps on the space bar`, (context) => {
    for (const [tapsSpace, least] of [[false, 0.975], [true, 0.955]] as [boolean, number][]) {
      const typist = new Typist(language, { scatter: 0.25, aim: { x: 0, y: 0 } }, {});
      typist.tapsSpace = tapsSpace;
      const share = typist.shareOfSentences(sentences(language));
      context.diagnostic(`${language} sentences, ${tapsSpace ? 'space bar' : 'swipes'}: ${(100 * share).toFixed(1)}%`);
      assert.ok(share >= least, `${share}`);
    }
  });
}

for (const language of ['nl', 'fr', 'it', 'es', 'pt'] as Language[]) {
  test(`${language}: sentences typed without accents come out right, more often with the previous word`, (context) => {
    const share = (readsPrevious: boolean): number =>
      new Typist(language, { scatter: 0.25, aim: { x: 0, y: 0 } }, { readsPrevious }).shareOfSentences(sentences(language));
    const [before, after] = [share(false), share(true)];
    context.diagnostic(`${language} sentences: ${(100 * before).toFixed(1)}% alone, ${(100 * after).toFixed(1)}% with the previous word`);
    assert.ok(after >= 0.955 && after > before, `${before} ${after}`);
  });
}

test('a tap below a letter hardly ever puts a space into a password', () => {
  let spaces = 0;
  const typist = new Typist('en', { scatter: 0.2, aim: { x: 0, y: 0 } }, {}, PLAIN_FIELD);
  for (let i = 0; i < 40; i++) {
    for (const password of ['summerbanana', 'passwordbox', 'thevan', 'homenumber']) {
      const typed = typist.typeOnly(password);
      spaces += typed.includes(' ') ? 1 : 0;
    }
  }
  assert.ok(spaces <= 3, `${spaces} of 160 passwords have a space`);
});
