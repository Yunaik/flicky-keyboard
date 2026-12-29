import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { LICENCES, licenceFile } from '../scripts/build-licences';

const ROOT = join(import.meta.dirname, '..');
const shown = readFileSync(LICENCES, 'utf8');

test('the licences in the apps are built from the current files', () => {
  assert.equal(shown, licenceFile(), 'run npm run licences');
});

for (const file of ['LICENSE', 'downloads/ja.LICENSE.txt', 'downloads/zh.LICENSE.txt', 'android/quickjs.LICENSE.txt']) {
  test(`the apps show the whole text of ${file}`, () => {
    const text = readFileSync(join(ROOT, file), 'utf8').trim();
    assert.ok(text.length > 1000 && shown.includes(text));
  });
}

test('the apps name every other project whose work they contain', () => {
  for (const name of ['LatinIME', 'PinyinIME', 'Tatoeba', 'Mozc', 'Unicode', 'QuickJS', 'Kotlin', 'Rust']) assert.ok(shown.includes(name), name);
});
