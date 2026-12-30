import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast, farEnd, isApart } from '../entry/src/main/ets/engine/tint';

test('two colours are apart from exactly the least contrast on', () => {
  const between = contrast('#0B7285', '#F0F4F5');
  assert.deepEqual([between - 0.01, between, between + 0.01].map((least) => isApart('#0B7285', '#F0F4F5', least)), [true, true, false]);
});

test('black is the far end of light colours, and white of dark ones', () => {
  assert.deepEqual(['#FFFFFF', '#F0F4F5', '#5BD0E0', '#0B7285', '#11282D', '#000000'].map(farEnd), ['#000000', '#000000', '#000000', '#FFFFFF', '#FFFFFF', '#FFFFFF']);
});
