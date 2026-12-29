import type { Key, Layout, Point } from '../entry/src/main/ets/engine/layout';
import { centerOf } from '../entry/src/main/ets/engine/layout';
import type { WordBook } from '../entry/src/main/ets/engine/wordbook';

/** Repeatable random numbers from 0 to 1. */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** A person's touch: how far taps scatter around a key, and where they aim beside its middle, in key sizes. */
export interface Finger {
  scatter: number;
  aim: Point;
}

/** Draws taps the way real fingers land: normally distributed around the point they aim at. */
export function tapper(finger: Finger, next: () => number): (key: Key) => Point {
  const normal = (): number => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
  return (key) => {
    const { x, y } = centerOf(key);
    return { x: x + finger.aim.x + finger.scatter * normal(), y: y + finger.aim.y + finger.scatter * normal() };
  };
}

/** All words at least this common, found by walking the dictionary. */
export function commonWords(book: WordBook, least: number, shortest: number): string[] {
  const words: string[] = [];
  const walk = (prefix: string): void => {
    if (prefix.length >= shortest && book.frequency(prefix) >= least) words.push(prefix);
    for (const [letter, best] of book.nextLetters(prefix)) if (best >= least) walk(prefix + letter);
  };
  walk('');
  return words;
}

export function keyOf(layout: Layout, letter: string): Key | undefined {
  return layout.keys.find((key) => key.kind === 'letter' && key.label === letter);
}
