import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import { findEmoji } from '../entry/src/main/ets/engine/emojiSearch';

test('the English keys can write every word of every emoji', () => {
  const names = EMOJI_GROUPS.flatMap((group) => group.names);
  assert.deepEqual(names.filter((name) => !/^[a-z0-9]+( [a-z0-9]+)*$/.test(name)), []);
});

test('a name with accents is found with and without them', () => {
  const found: [string, string][] = [
    ['turkiye', '🇹🇷'], ['Türkiye', '🇹🇷'], ['curacao', '🇨🇼'], ['curaçao', '🇨🇼'], ['reunion', '🇷🇪'], ['aland', '🇦🇽'], ['pinata', '🪅'], ['piñata', '🪅'],
    ['cote', '🇨🇮'], ['principe', '🇸🇹'], ['barthelemy', '🇧🇱'],
  ];
  for (const [word, emoji] of found) assert.equal(findEmoji(word, [], 1)[0], emoji, word);
});

test('turkey finds the bird and the flag', () => {
  assert.deepEqual(findEmoji('turkey', [], 8).sort(), ['🦃', '🇹🇷'].sort());
});

test('spaces around the words change nothing, and a single letter is a word too', () => {
  assert.deepEqual(findEmoji('  heart ', [], 8), findEmoji('heart', [], 8));
  assert.ok(findEmoji('j', [], 8).length > 0);
  assert.deepEqual(findEmoji('heart j', [], 8), []);
});

test('the list goes up to Emoji 15.1', () => {
  const all = EMOJI_GROUPS.flatMap(({ emojis }) => emojis);
  for (const emoji of ['🫨', '🙂‍↔️', '🐦‍🔥', '🍋‍🟩', '🏃‍➡️']) assert.ok(all.includes(emoji), emoji);
  assert.ok(!all.includes('🫩'));
});
