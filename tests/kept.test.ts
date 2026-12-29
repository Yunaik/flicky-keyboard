import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kept } from '../entry/src/main/ets/engine/kept';
import { wordsPage } from '../entry/src/main/ets/engine/page';
import { EN } from '../entry/src/main/ets/engine/texts/en';

test('the same inputs give the same object, and any other input a new one', () => {
  const pair = kept((a: string, b: number) => ({ a, b }));
  const first = pair('x', 1);
  assert.equal(pair('x', 1), first);
  assert.deepEqual(pair('x', 2), { a: 'x', b: 2 });
  assert.notEqual(pair('x', 1), first);
});

test('own words stand in the order of their letters, whatever their accents and capitals', () => {
  const [, ...groups] = wordsPage(['Zug', 'Łódź', 'strata', 'Straße', 'irmik', 'ırmak', 'über', 'ulm', 'Éclair', 'apfel', 'eck', 'Apfel'], EN).sections;
  assert.deepEqual(groups.flatMap(({ rows }) => rows.map(({ title }) => title)), ['Apfel', 'apfel', 'eck', 'Éclair', 'ırmak', 'irmik', 'Łódź', 'Straße', 'strata', 'über', 'ulm', 'Zug']);
});
