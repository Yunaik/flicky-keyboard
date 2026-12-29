import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withWord } from '../entry/src/main/ets/engine/settings';

test('a new word drops the days before the last 30 calendar days, also across a year', () => {
  const now = new Date(2027, 0, 15);
  const days = ['2026-01-05', '2026-12-16', '2026-12-17', '2027-01-14'].map((day) => ({ day, words: 5 }));
  assert.deepEqual(withWord(days, now), [...days.slice(2), { day: '2027-01-15', words: 1 }]);
  assert.deepEqual(withWord(withWord(days, now), now).slice(-1), [{ day: '2027-01-15', words: 2 }]);
});

test('days that a wrong clock counted cannot make the list longer', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ day: `2099-01-${String(i + 1).padStart(2, '0')}`, words: 1 }));
  assert.equal(withWord(days, new Date(2026, 11, 28)).length, 30);
});
