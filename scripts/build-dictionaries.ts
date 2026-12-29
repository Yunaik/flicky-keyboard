import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { WordEntry } from './lexicon';
import { buildLexicon } from './lexicon';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { LANGUAGE_CODES, LANGUAGES } from '../entry/src/main/ets/engine/languages';
import { parseCombined } from './combined';
import { wordFile } from './word-files';
import { COUNTED, countedWords } from './counted';

const ROOT = join(import.meta.dirname, '..');

const KNOWN = LANGUAGE_CODES.filter((code) => LANGUAGES[code].dictionary === code && LANGUAGES[code].converts === null);

function sourceOf(language: Language): string {
  const counted = COUNTED[language];
  // Android names its list of Portuguese after Brazil.
  const list = language === 'pt' ? 'pt_BR' : language;
  return join(ROOT, 'wordlists', counted === undefined ? `${list}_wordlist.combined.gz` : `${counted}_sentences.tsv.bz2`);
}

function wordsOf(language: Language): WordEntry[] {
  const source = sourceOf(language);
  return COUNTED[language] === undefined ? parseCombined(gunzipSync(readFileSync(source)).toString('utf8')) : countedWords(language, source);
}

function languageOf(name: string): Language {
  const language = KNOWN.find((code) => code === name);
  if (language === undefined) throw new Error(`no dictionary for ${name}; choose from ${KNOWN.join(', ')}`);
  return language;
}

const asked = process.argv.slice(2).map(languageOf);
const languages = asked.length === 0 ? KNOWN : asked;
// Checked for all languages first, so that a run with a missing list changes no dictionary.
const missing = languages.map(sourceOf).filter((source) => !existsSync(source));
if (missing.length > 0) throw new Error(`${missing.join(', ')} is missing`);
for (const language of languages) {
  const entries = wordsOf(language);
  const packed = buildLexicon(entries, language);
  writeFileSync(wordFile(`${language}.dict`), new Uint8Array(packed));
  console.log(`${language}: ${entries.length} words, ${(packed.byteLength / 1e6).toFixed(2)} MB`);
}
