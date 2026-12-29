import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIBRARY } from './full';
import { native } from './native';

const KEYS = 'h,5.5,1.5 a,0.5,1.5 u,6.5,0.5 s,1.5,1.5';
const [SPELL, NO_QUESTION] = [0, 99];

test('a file that is no dictionary is refused with an error', () => {
  assert.throws(() => native.open(new ArrayBuffer(64), KEYS), /the dictionary is not usable/);
});

test('a question that cannot be answered is an error, and the next one works', () => {
  const number = native.open(LIBRARY.dictionary('de'), KEYS);
  assert.throws(() => native.ask(number, NO_QUESTION, 'haus'), /the engine could not answer/);
  assert.equal(native.ask(number, SPELL, 'haus'), 'Haus');
  native.close(number);
  assert.throws(() => native.ask(number, SPELL, 'haus'), /the engine could not answer/);
});

test('two open dictionaries give their own answers', () => {
  const [english, german] = [native.open(LIBRARY.dictionary('en'), KEYS), native.open(LIBRARY.dictionary('de'), KEYS)];
  assert.equal(native.ask(german, SPELL, 'straße'), 'Straße');
  assert.equal(native.ask(english, SPELL, 'straße'), '');
  assert.equal(native.ask(english, SPELL, 'english'), 'English');
  [english, german].forEach(native.close);
});
