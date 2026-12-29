import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lower } from '../entry/src/main/ets/engine/casing';
import type { Language, Library } from '../entry/src/main/ets/engine/languages';
import { wordFile } from '../scripts/word-files';

const raw = (name: string): ArrayBuffer => new Uint8Array(readFileSync(wordFile(name))).buffer;

/** The words that the app contains or fetches. */
export const LIBRARY: Library = { has: (name) => existsSync(wordFile(name)), dictionary: (language) => raw(`${language}.dict`), pairs: (language) => raw(`${language}.pairs`), characters: (language) => raw(`${language}.words`) };

/** Sentences that the word pairs were not counted from. */
export function sentences(language: Language): string[][] {
  const lines = readFileSync(join(import.meta.dirname, `sentences/${language}.tsv`), 'utf8').trim().split('\n');
  return lines.map((line) => lower(line.split('\t')[1], language).match(/[\p{L}']+/gu) as string[]);
}
