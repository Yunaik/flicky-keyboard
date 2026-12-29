import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capitalize, lower, upper } from '../entry/src/main/ets/engine/casing';

test('Turkish keeps the dot of i and İ, and ı and I have none', () => {
  assert.equal(upper('ışık', 'tr'), 'IŞIK');
  assert.equal(lower('IŞIK', 'tr'), 'ışık');
  assert.equal(upper('istanbul', 'tr'), 'İSTANBUL');
  assert.equal(lower('İSTANBUL', 'tr'), 'istanbul');
  assert.equal(capitalize('istanbul', 'tr'), 'İstanbul');
  assert.equal(capitalize('ırak', 'tr'), 'Irak');
});

test('other languages pair i with I', () => {
  assert.equal(upper('idee', 'de'), 'IDEE');
  assert.equal(lower('ICH', 'de'), 'ich');
  assert.equal(capitalize('it', 'en'), 'It');
});
