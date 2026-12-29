/** The hash of two words that the user wrote one after the other, or of one word that the user kept, and how often. */
export type OwnPair = [hash: number, times: number];

const MOST_PAIRS = 1000;
const MOST_TIMES = 255;

/** The 32-bit FNV-1a hash of core/src/pairs.rs. */
export function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/** How often the user wrote a pair. */
export function timesOf(pairs: OwnPair[], hash: number): number {
  const known = pairs.find(([other]) => other === hash);
  return known === undefined ? 0 : known[1];
}

/** Gives a hash the highest count, which never changes again by counting. */
export function withMost(pairs: OwnPair[], hash: number): OwnPair[] {
  return pairs.map(([other, times]): OwnPair => [other, other === hash ? MOST_TIMES : times]);
}

/** True for a hash with the highest count. */
export function hasMost(pairs: OwnPair[], hash: number): boolean {
  return timesOf(pairs, hash) === MOST_TIMES;
}

/** Takes back one count of a pair; one without counts leaves the list. */
export function withoutPair(pairs: OwnPair[], hash: number): OwnPair[] {
  const lowered = pairs.map(([other, times]): OwnPair => [other, other === hash ? times - 1 : times]);
  return lowered.filter(([, times]) => times > 0);
}

/** Counts a pair and puts it last. */
export function withPair(pairs: OwnPair[], hash: number): OwnPair[] {
  return withTimes(pairs, hash, timesOf(pairs, hash) + 1);
}

/** Sets a count and puts it last; a count of 0 leaves the list, and so does the oldest one of a full list. */
export function withTimes(pairs: OwnPair[], hash: number, times: number): OwnPair[] {
  const others = pairs.filter(([other]) => other !== hash);
  return times === 0 ? others : [...others, [hash, Math.min(MOST_TIMES, times)] as OwnPair].slice(-MOST_PAIRS);
}
