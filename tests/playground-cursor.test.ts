import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movedCursor } from '../playground/cursor';

test('the cursor steps over an emoji, a flag and an accent as one character each', () => {
  const text = 'a👩‍👧🇩🇪e\u0301b';
  const places = [0, 1, 6, 10, 12, 13];
  assert.deepEqual(places.map((_, steps) => movedCursor(text, 0, 0, steps)), places);
  assert.deepEqual(places.map((_, steps) => movedCursor(text, 13, 13, -steps)), places.toReversed());
});

test('the cursor stops at both ends of the text', () => {
  assert.equal(movedCursor('ab', 1, 1, -5), 0);
  assert.equal(movedCursor('ab', 1, 1, 5), 2);
  assert.equal(movedCursor('', 0, 0, 1), 0);
});

test('the cursor leaves a selection on the side it moves to', () => {
  assert.equal(movedCursor('one two', 2, 5, 1), 6);
  assert.equal(movedCursor('one two', 2, 5, -1), 1);
  assert.equal(movedCursor('one two', 2, 5, 0), 5);
});
