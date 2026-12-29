import { hashOf } from '../entry/src/main/ets/engine/ownPairs';

/** How common a word is after another one, on the scale of the dictionary. */
export interface WordPair {
  previous: string;
  next: string;
  freq: number;
}

const MAGIC = 0x4b435250;
const HEADER_WORDS = 3;
const SLOPE_UNIT = 1000;
const HIGHEST = 254;

/** Packs pairs for core/src/pairs.rs as sorted hashes and one byte each; slope is how many frequency steps a doubling of use makes. */
export function buildPairs(pairs: WordPair[], slope: number): ArrayBuffer {
  const freqs = new Map<number, number>();
  const add = (key: string, freq: number): void => {
    const hash = hashOf(key);
    freqs.set(hash, Math.max(freqs.get(hash) ?? 0, Math.min(HIGHEST, Math.max(1, Math.round(freq)))));
  };
  for (const { previous, next, freq } of pairs) {
    add(previous, 1);
    add(`${previous} ${next}`, freq);
  }
  const sorted = [...freqs].sort(([a], [b]) => a - b);
  const buffer = new ArrayBuffer((HEADER_WORDS + sorted.length) * 4 + sorted.length);
  new Uint32Array(buffer, 0, HEADER_WORDS).set([MAGIC, sorted.length, Math.round(slope * SLOPE_UNIT)]);
  new Uint32Array(buffer, HEADER_WORDS * 4, sorted.length).set(sorted.map(([hash]) => hash));
  new Uint8Array(buffer, (HEADER_WORDS + sorted.length) * 4).set(sorted.map(([, freq]) => freq));
  return buffer;
}
