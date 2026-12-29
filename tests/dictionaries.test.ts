import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { gzipSync } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');
const ENGLISH = 'entry/src/main/resources/rawfile/en.dict';
const GERMAN = 'downloads/de.dict';
const PORTUGUESE = 'downloads/pt.dict';
const KEPT = 'the file from before';

/** A copy of the scripts, because they write next to themselves. */
let copy: string;
beforeEach(() => {
  copy = mkdtempSync(join(tmpdir(), 'flicky-dictionaries-'));
  for (const part of ['scripts', 'entry/src/main/ets/engine']) cpSync(join(ROOT, part), join(copy, part), { recursive: true });
  for (const file of [ENGLISH, GERMAN, PORTUGUESE]) put(file, KEPT);
});
afterEach(() => rmSync(copy, { recursive: true }));

function put(file: string, content: string | Uint8Array): void {
  mkdirSync(dirname(join(copy, file)), { recursive: true });
  writeFileSync(join(copy, file), content);
}

function putList(name: string): void {
  put(`wordlists/${name}_wordlist.combined.gz`, gzipSync('dictionary=main\n word=casa,f=200\n word=mesa,f=150\n'));
}

function isKept(file: string): boolean {
  return readFileSync(join(copy, file)).toString() === KEPT;
}

function build(...languages: string[]): { status: number | null; errors: string } {
  const { status, stderr } = spawnSync(process.execPath, ['--import', './scripts/resolve-ts.mjs', 'scripts/build-dictionaries.ts', ...languages], { cwd: copy, encoding: 'utf8' });
  return { status, errors: stderr };
}

test('a dictionary is built from its word list', () => {
  putList('pt_BR');
  assert.deepEqual([build('pt').status, isKept(PORTUGUESE), isKept(ENGLISH)], [0, false, true]);
});

test('a missing word list stops the run before any dictionary changes', () => {
  putList('en');
  const { status, errors } = build('en', 'de');
  assert.deepEqual([status, isKept(ENGLISH), isKept(GERMAN)], [1, true, true]);
  assert.match(errors, /de_wordlist\.combined\.gz is missing/);
});

test('a language without a dictionary to build is an error that names the known ones', () => {
  putList('pt_BR');
  for (const asked of ['pt_BR', 'zh', 'es_419']) {
    const { status, errors } = build('pt', asked);
    assert.deepEqual([status, isKept(PORTUGUESE)], [1, true], asked);
    assert.match(errors, new RegExp(`no dictionary for ${asked}; choose from en, de, .*pt`));
  }
});
