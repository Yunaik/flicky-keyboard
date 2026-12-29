import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lower } from '../entry/src/main/ets/engine/casing';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import type { WordPair } from './pairs';
import { buildPairs } from './pairs';
import { SENTENCE_START, WordBook } from '../entry/src/main/ets/engine/wordbook';
import { native } from '../tests/native';
import { shapeOf } from '../tests/shape';
import { wordFile } from './word-files';

/** Counts word pairs in Tatoeba's sentence lists and keeps some sentences that it does not count, for the tests. */
const ROOT = join(import.meta.dirname, '..');
const FILES: Partial<Record<Language, string>> = { en: 'eng', de: 'deu', nl: 'nld', fr: 'fra', it: 'ita', es: 'spa', pt: 'por', tr: 'tur', pl: 'pol', ru: 'rus' };
const LEAST_USES = 5;
/** Added to every previous word's count, so that rare ones promise less. */
const DOUBT = 5;
const HELD_BACK = 50;
const TEST_SENTENCES = 400;
/** These names stand in a large share of Tatoeba's sentences, far more often than in other texts. */
const OVERUSED = /^(tom|mary|maria|marie|johannes)('?s)?$/;

interface Sentence { id: string; text: string; words: string[] }

function* sentencesOf(language: Language): Generator<Sentence> {
  const file = join(ROOT, `wordlists/${FILES[language]}_sentences.tsv.bz2`);
  const lines = execFileSync('bzip2', ['-dc', file], { maxBuffer: 2 ** 30 }).toString('utf8').split('\n');
  for (const line of lines) {
    const [id, , text = ''] = line.split('\t');
    const words = lower(text, language).replaceAll('’', "'").match(/[\p{L}']+/gu);
    if (words !== null) yield { id, text, words };
  }
}

/** Decided by the text, so that equal sentences are either all counted or all held back. */
function isHeldBack(text: string): boolean {
  let hash = 7;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0;
  return hash % HELD_BACK === 0;
}

function add(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

/** The straight line through dictionary frequencies and the logarithm of real use. */
function fitFrequencies(uses: Map<string, number>, total: number, frequency: (word: string) => number): { start: number; slope: number } {
  const points = [...uses].filter(([, count]) => count > 200).map(([word, count]) => [Math.log2(count / total), frequency(word)]);
  const mean = (at: number): number => points.reduce((sum, point) => sum + point[at], 0) / points.length;
  const [x, y] = [mean(0), mean(1)];
  const slope = points.reduce((sum, point) => sum + (point[0] - x) * (point[1] - y), 0) / points.reduce((sum, point) => sum + (point[0] - x) ** 2, 0);
  return { start: y - slope * x, slope };
}

interface Counts { total: number; uses: Map<string, number>; pairs: Map<string, number>; starts: Map<string, number> }

/** Counts words and their pairs; a word that is not usable separates its neighbours. */
function count(sentence: Sentence, counts: Counts, isUsable: (word: string) => boolean): void {
  let previous: string | null = SENTENCE_START;
  for (const word of sentence.words) {
    const usable = isUsable(word);
    if (usable) {
      counts.total++;
      add(counts.uses, word);
    }
    if (usable && previous !== null) {
      add(counts.pairs, `${previous} ${word}`);
      add(counts.starts, previous);
    }
    previous = usable ? word : null;
  }
}

function weighted({ total, uses, pairs, starts }: Counts, frequency: (word: string) => number): { kept: WordPair[]; slope: number } {
  const { start, slope } = fitFrequencies(uses, total, frequency);
  const kept = [...pairs].filter(([, times]) => times >= LEAST_USES).map(([pair, times]) => {
    const [previous, next] = pair.split(' ');
    return { previous, next, freq: start + slope * Math.log2(times / ((starts.get(previous) as number) + DOUBT)) };
  });
  return { kept, slope };
}

function writeTests(language: Language, held: Sentence[], isUsable: (word: string) => boolean): void {
  const isPlain = ({ words, text }: Sentence): boolean => words.length >= 4 && words.length <= 14 && !/[\d.!?].+/.test(text.slice(0, -1));
  const plain = held.filter((sentence) => isPlain(sentence) && sentence.words.every(isUsable));
  const step = plain.length / TEST_SENTENCES;
  const chosen = Array.from({ length: TEST_SENTENCES }, (_, i) => plain[Math.floor(i * step)]);
  mkdirSync(join(ROOT, 'tests/sentences'), { recursive: true });
  writeFileSync(join(ROOT, `tests/sentences/${language}.tsv`), chosen.map(({ id, text }) => `${id}\t${text}\n`).join(''));
}

function build(language: Language): void {
  const dictionary = new Uint8Array(readFileSync(wordFile(`${language}.dict`))).buffer;
  const book = new WordBook(native, { dictionary, pairs: null, characters: null }, language, letterLayout(language, shapeOf(0, true)));
  const known = new Map<string, number>();
  const frequency = (word: string): number => {
    const freq = known.get(word) ?? book.frequency(word);
    known.set(word, freq);
    return freq;
  };
  const isUsable = (word: string): boolean => frequency(word) > 1 && !OVERUSED.test(word);
  const counts: Counts = { total: 0, uses: new Map(), pairs: new Map(), starts: new Map() };
  const held: Sentence[] = [];
  for (const sentence of sentencesOf(language)) {
    if (isHeldBack(sentence.text)) held.push(sentence);
    else count(sentence, counts, isUsable);
  }
  const { kept, slope } = weighted(counts, frequency);
  const packed = buildPairs(kept, slope);
  writeFileSync(wordFile(`${language}.pairs`), new Uint8Array(packed));
  writeTests(language, held, isUsable);
  book.close();
  console.log(`${language}: ${kept.length} pairs from ${counts.total} words, ${(packed.byteLength / 1e6).toFixed(2)} MB, slope ${slope.toFixed(2)}`);
}

const asked = process.argv[2] as Language;
if (FILES[asked] === undefined) throw new Error(`no sentences for ${asked}`);
build(asked);
