import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphemes, lastGrapheme } from '../entry/src/main/ets/engine/grapheme';

test('the last character is whole, whatever it is made of', () => {
  for (const last of ['a', 'ß', ' ', '\n', '😂', '❤️', '👍🏽', '👨‍👩‍👧', '👩🏽‍💻', '1️⃣', '🇩🇪', '🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}', 'e\u0301', 'か\u3099', '葛\u{E0100}']) {
    assert.equal(lastGrapheme(`x${last}`), last);
    assert.equal(lastGrapheme(last), last);
  }
  assert.equal(lastGrapheme(''), '');
});

test('a text is split into the characters that a person sees', () => {
  const whole = ['a', '👨‍👩‍👧', '❤️', 'e\u0301', '🇩🇪', '🇫🇷', 'x', '1️⃣', '👍🏽', '🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}', '👍', ' ', '日'];
  assert.deepEqual(graphemes(whole.join('')), whole);
  assert.deepEqual(graphemes('🇩🇪🇫'), ['🇩🇪', '🇫']);
  assert.deepEqual(graphemes('\u0301a'), ['\u0301', 'a']);
  assert.deepEqual(graphemes(''), []);
});
