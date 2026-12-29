import type { Point } from './layout';

/** The mean distance between touches and what they were meant for, in key sizes, and how many touches it is from. */
export interface Aim {
  x: number;
  y: number;
  touches: number;
}

/** Where a person really touches: the aim over all keys, and what single letters add to it. No text is kept. */
export interface TouchModel {
  all: Aim;
  letters: Record<string, Aim>;
}

/** A touch and the letter it turned out to mean. */
export interface MeantTouch {
  letter: string;
  touched: Point;
  center: Point;
}

const NO_AIM: Aim = { x: 0, y: 0, touches: 0 };
/** Touches farther away than this were meant for another key or are accidents. */
const FARTHEST = 0.9;
/** After this many touches older ones slowly lose their weight, so that the model follows a new grip. */
const MEMORY = 200;
/** An aim from this many touches counts half. */
const HALF_TRUST_ALL = 15;
const HALF_TRUST_LETTER = 25;

export function noTouches(): TouchModel {
  return { all: NO_AIM, letters: {} };
}

function moved(aim: Aim, x: number, y: number): Aim {
  const touches = Math.min(MEMORY, aim.touches + 1);
  return { x: aim.x + (x - aim.x) / touches, y: aim.y + (y - aim.y) / touches, touches };
}

function trusted(aim: Aim, half: number): Point {
  const trust = aim.touches / (aim.touches + half);
  return { x: aim.x * trust, y: aim.y * trust };
}

/** Learns from the touches of a finished word. */
export function withTouches(model: TouchModel, touches: MeantTouch[]): TouchModel {
  return touches.reduce((current, { letter, touched, center }) => {
    const [x, y] = [touched.x - center.x, touched.y - center.y];
    if (Math.max(Math.abs(x), Math.abs(y)) > FARTHEST) return current;
    const all = moved(current.all, x, y);
    const own = moved(current.letters[letter] ?? NO_AIM, x - all.x, y - all.y);
    return { all, letters: { ...current.letters, [letter]: own } };
  }, model);
}

/** Moves a touch to where it was meant, first by the common aim and then by that of the letter it is nearest to. */
export function meantPoint(model: TouchModel, touched: Point, letterAt: (point: Point) => string): Point {
  const all = trusted(model.all, HALF_TRUST_ALL);
  const point = { x: touched.x - all.x, y: touched.y - all.y };
  const own = trusted(model.letters[letterAt(point)] ?? NO_AIM, HALF_TRUST_LETTER);
  return { x: point.x - own.x, y: point.y - own.y };
}
