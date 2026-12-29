import { lower } from '../entry/src/main/ets/engine/casing';
import type { Language } from '../entry/src/main/ets/engine/languages';

/** One word of a word list; freq is 1 (known, never suggested) to 255 (most common). */
export interface WordEntry {
  word: string;
  freq: number;
}

interface Spelling {
  key: string;
  word: string;
  freq: number;
}

const MAGIC = 0x4b434c46;
const HEADER_WORDS = 4;
const FORM_LOWER = 0;
const FORM_TITLE = 1;
const FORM_UPPER = 2;
const FORM_OTHER = 3;
const MAX_SYMBOLS = 255;

/** The capital that core/src/lexicon.rs gives; other spellings are stored. */
function titled(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function formOf(key: string, word: string): number {
  if (word === key) return FORM_LOWER;
  if (word === titled(key)) return FORM_TITLE;
  return word === key.toUpperCase() ? FORM_UPPER : FORM_OTHER;
}

function mostFrequentSpellings(entries: WordEntry[], language: Language): Spelling[] {
  const byKey = new Map<string, Spelling>();
  for (const { word, freq } of entries) {
    const key = lower(word, language);
    const known = byKey.get(key);
    if (known === undefined || freq > known.freq) {
      byKey.set(key, { key, word, freq: Math.min(255, Math.max(1, Math.round(freq))) });
    }
  }
  return [...byKey.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
}

interface Trie {
  first: number[];
  symbol: number[];
  freq: number[];
  form: number[];
  spellings: [number, string][];
}

/** Lays sorted words out breadth-first; each node covers the range of words that share its prefix. */
function layOut(words: Spelling[], symbols: string): Trie {
  const trie: Trie = { first: [], symbol: [0], freq: [], form: [], spellings: [] };
  const ranges = [{ low: 0, high: words.length, depth: 0 }];
  for (let node = 0; node < ranges.length; node++) {
    const { high, depth } = ranges[node];
    let { low } = ranges[node];
    trie.first.push(trie.symbol.length);
    const ending = low < high && words[low].key.length === depth ? words[low++] : null;
    addEnding(trie, node, ending);
    while (low < high) {
      const letter = words[low].key.charAt(depth);
      const start = low;
      while (low < high && words[low].key.charAt(depth) === letter) low++;
      trie.symbol.push(symbols.indexOf(letter));
      ranges.push({ low: start, high: low, depth: depth + 1 });
    }
  }
  trie.first.push(trie.symbol.length);
  return trie;
}

function addEnding(trie: Trie, node: number, ending: Spelling | null): void {
  const form = ending === null ? FORM_LOWER : formOf(ending.key, ending.word);
  trie.freq.push(ending === null ? 0 : ending.freq);
  trie.form.push(form);
  if (ending !== null && form === FORM_OTHER) trie.spellings.push([node, ending.word]);
}

/** The highest frequency at or below each node. */
function bestBelow({ first, freq }: Trie): number[] {
  const best = freq.slice();
  for (let node = freq.length - 1; node >= 0; node--) {
    for (let child = first[node]; child < first[node + 1]; child++) best[node] = Math.max(best[node], best[child]);
  }
  return best;
}

/** Packs words into a trie file: the children of node i are nodes first[i] to first[i + 1] - 1. */
export function buildLexicon(entries: WordEntry[], language: Language): ArrayBuffer {
  const words = mostFrequentSpellings(entries, language);
  const symbols = [...new Set(words.flatMap((w) => w.key.split('')))].sort().join('');
  if (symbols.length > MAX_SYMBOLS) throw new Error(`too many different letters: ${symbols.length}`);
  const trie = layOut(words, symbols);
  const spellings = trie.spellings.flatMap(([node, word]) => [node & 0xffff, node >>> 16, word.length, ...codesOf(word)]);
  return pack(trie.first, [trie.symbol, trie.freq, bestBelow(trie), trie.form], codesOf(symbols), spellings);
}

function codesOf(text: string): number[] {
  return text.split('').map((unit) => unit.charCodeAt(0));
}

/** Header, first[], one byte column each, then 16-bit symbols and spellings as node (low, high), length, units. */
function pack(first: number[], columns: number[][], symbols: number[], spellings: number[]): ArrayBuffer {
  const nodes = first.length - 1;
  const bytesAt = (HEADER_WORDS + nodes + 1) * 4;
  const symbolsAt = bytesAt + nodes * columns.length;
  const buffer = new ArrayBuffer(symbolsAt + (symbols.length + spellings.length) * 2);
  new Uint32Array(buffer, 0, HEADER_WORDS).set([MAGIC, nodes, symbols.length, spellings.length]);
  new Uint32Array(buffer, HEADER_WORDS * 4, nodes + 1).set(first);
  columns.forEach((column, i) => new Uint8Array(buffer, bytesAt + nodes * i, nodes).set(column));
  const units = new Uint16Array(buffer, symbolsAt);
  units.set(symbols);
  units.set(spellings, symbols.length);
  return buffer;
}
