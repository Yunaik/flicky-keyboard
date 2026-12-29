import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CharacterWord } from './characters';
import { buildCharacters } from './characters';
import { katakana } from '../entry/src/main/ets/engine/compose';
import { buildLexicon } from './lexicon';
import { traditional } from './traditional';
import { wordFile } from './word-files';
import { zhuyinOf } from './zhuyin';

/** Builds the tables from typed letters to characters. */
const LISTS = join(import.meta.dirname, '../wordlists');
const COST_STEPS = 8;
/** Dictionary frequencies fall by this much each time a word is half as common. */
const FREQUENCY_STEPS = 7;
/** Mozc's costs are 500 times the natural logarithm. */
const MOZC_STEPS = COST_STEPS / (500 * Math.LN2);
/** Mozc also has costs for neighbours; without them each further word costs this much. */
const NEXT_WORD_COST = 80;
const KATAKANA_COST = 40;
const MOST_JAPANESE = 150_000;
/** For characters that the list of words does not have. */
const RARE_COST = 30 * COST_STEPS;

function unihan(file: string, field: string): Map<string, string[]> {
  const text = execFileSync('unzip', ['-p', join(LISTS, 'unihan/Unihan.zip'), file], { maxBuffer: 2 ** 27 }).toString('utf8');
  const rows = text.split('\n').map((line) => line.split('\t')).filter(([code, name]) => code.startsWith('U+') && name === field);
  return new Map(rows.map(([code, , value]) => [String.fromCodePoint(Number.parseInt(code.slice(2), 16)), value.split(' ')]));
}

/** The words of the AOSP Pinyin keyboard: characters, count, 1 for characters outside simplified Chinese, syllables. */
function chinese(): { words: CharacterWord[]; rare: CharacterWord[] } {
  const text = new TextDecoder('utf-16le').decode(readFileSync(join(LISTS, 'rawdict_utf16_65105_freq.txt')));
  const rows = text.split(/\r?\n/).filter((line) => line.length > 0).map((line) => line.trim().split(' '));
  const total = rows.reduce((sum, [, count]) => sum + Number(count), 0);
  const read = (wanted: string): CharacterWord[] => rows.filter(([, , isRare]) => isRare === wanted).map(([word, count, , ...syllables]) => (
    { text: word, spelling: syllables.join("'"), cost: Math.round(-Math.log2(Number(count) / total) * COST_STEPS) }
  ));
  return { words: read('0'), rare: read('1') };
}

function write(name: string, words: CharacterWord[], hasSyllables: boolean): void {
  const packed = buildCharacters(words, hasSyllables);
  writeFileSync(wordFile(name), new Uint8Array(packed));
  console.log(`${name}: ${words.length} words, ${(packed.byteLength / 1e6).toFixed(2)} MB`);
}

function buildPinyin(): void {
  const { words } = chinese();
  write('zh.words', words, true);
  const spellings = words.map(({ spelling, cost }) => (
    { word: spelling.replace(/'/g, ''), freq: Math.max(2, 255 - (cost / COST_STEPS) * FREQUENCY_STEPS) }
  ));
  writeFileSync(wordFile('zh.dict'), new Uint8Array(buildLexicon(spellings, 'zh')));
}

function buildZhuyin(): void {
  const variants = unihan('Unihan_Variants.txt', 'kTraditionalVariant');
  const { words, rare } = chinese();
  const converted = [...words, ...rare].flatMap(({ text, spelling, cost }) => {
    const syllables = spelling.split("'").map(zhuyinOf);
    return syllables.includes(null) ? [] : [{ text: traditional(text, variants), spelling: syllables.join("'"), cost }];
  });
  write('zh_Bopo.words', withoutRepeats(converted), true);
}

function buildCangjie(): void {
  const variants = unihan('Unihan_Variants.txt', 'kTraditionalVariant');
  const { words, rare } = chinese();
  const costs = new Map<string, number>();
  for (const { text, cost } of [...words, ...rare].filter((word) => [...word.text].length === 1)) {
    for (const form of [text, traditional(text, variants)]) costs.set(form, Math.min(cost, costs.get(form) ?? RARE_COST));
  }
  const codes = unihan('Unihan_DictionaryLikeData.txt', 'kCangjie');
  // Characters outside the first plane are missing in the fonts of many phones.
  const known = [...codes].filter(([text]) => text.length === 1);
  write('zh_Cang.words', known.map(([text, [code]]) => ({ text, spelling: code.toLowerCase(), cost: costs.get(text) ?? RARE_COST })), false);
}

function buildJapanese(): void {
  const folder = join(LISTS, 'mozc');
  const lines = readdirSync(folder).filter((name) => /^dictionary\d+\.txt$/.test(name)).flatMap((name) => readFileSync(join(folder, name), 'utf8').split('\n'));
  const words = lines.map((line) => line.split('\t')).filter((row) => row.length >= 5 && !/\s/.test(row[4])).map(([reading, , , cost, text]) => (
    { text, spelling: reading, cost: Math.round(Number(cost) * MOZC_STEPS) + NEXT_WORD_COST }
  ));
  write('ja.words', withHiraganaFirst(withoutRepeats(words)).sort((a, b) => a.cost - b.cost).slice(0, MOST_JAPANESE), false);
}

/** Mozc tells です and デス apart by their neighbours only; without those the common word is the one in hiragana. */
function withHiraganaFirst(words: CharacterWord[]): CharacterWord[] {
  const plain = new Map(words.filter(({ text, spelling }) => text === spelling).map(({ spelling, cost }) => [spelling, cost]));
  return words.map((word) => {
    const cost = plain.get(word.spelling);
    return cost === undefined || word.text !== katakana(word.spelling) ? word : { ...word, cost: Math.max(word.cost, cost + KATAKANA_COST) };
  });
}

/** Keeps the commonest of equal words. */
function withoutRepeats(words: CharacterWord[]): CharacterWord[] {
  const best = new Map<string, CharacterWord>();
  for (const word of words) {
    const key = `${word.spelling} ${word.text}`;
    const known = best.get(key);
    if (known === undefined || word.cost < known.cost) best.set(key, word);
  }
  return [...best.values()];
}

const BUILDERS: Partial<Record<string, () => void>> = { zh: buildPinyin, zh_Bopo: buildZhuyin, zh_Cang: buildCangjie, ja: buildJapanese };
const asked = process.argv[2];
const builder = BUILDERS[asked];
if (builder === undefined) throw new Error(`choose one of ${Object.keys(BUILDERS).join(', ')}`);
builder();
