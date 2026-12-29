import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCombined } from '../scripts/combined';

test('a combined word list gives words with frequencies', () => {
  const text = [
    'dictionary=main:en,locale=en,description=English,date=1414726273,version=54',
    ' word=the,f=222,flags=,originalFreq=222',
    '  bigram=same,f=12',
    " word=don't,f=180",
    ' word=rude,f=90,flags=,possibly_offensive=true',
    ' word=blocked,f=0,flags=offensive',
    ' word=dont,f=0,not_a_word=true',
    "  shortcut=don't,f=whitelist",
    '',
  ].join('\n');
  assert.deepEqual(parseCombined(text), [
    { word: 'the', freq: 222 },
    { word: "don't", freq: 180 },
    { word: 'rude', freq: 1 },
    { word: 'blocked', freq: 1 },
  ]);
});

test('text in another format is rejected', () => {
  assert.throws(() => parseCombined('the 222\nand 210'), /no words/);
});
