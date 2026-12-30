import { nameOf } from './faces';
import type { Direction } from './gesture';
import type { Icon } from './icons';
import type { Options } from './written';

/** A swipe that the bar can show; one to the left deletes a word and leaves the bar as it is. */
export type Swipe = Exclude<Direction, 'left'>;

/** One place of the bar above the keys; the places share its width. */
export interface Place {
  /** The label with its arrow. */
  text: string;
  label: string;
  /** What a screen reader says, or an empty text. */
  name: string;
  /** Drawn before the text when it is not empty. */
  icon: Icon | '';
  /** The swipe that does what the label says, or an empty text. */
  arrow: Swipe | '';
  size: number;
  ink: string;
  /** Has heavier letters. */
  isChosen: boolean;
  /** The letters leave room for the shape, so that they keep their size when it appears. */
  hasRoom: boolean;
  /** The shape behind the word, or an empty text. */
  color: string;
  /** The part that the moving finger has filled, from 0 to 1, and its colour. */
  share: number;
  fill: string;
}

/** Where a finger moves before it lifts or swipes. */
export interface Lean {
  direction: Swipe;
  share: number;
  /** What the swipe does when no word in the bar says it, or an empty text. */
  label: string;
}

/** The colours of the words; `barColors` in theme.ts makes them. */
export interface BarColors {
  quiet: string;
  /** For the chosen word. */
  ink: string;
  /** Behind a word while a swipe goes to it. */
  shape: string;
  /** The part of the shape behind the finger. */
  fill: string;
}

/** An action that the bar offers without a word. */
export interface Tool {
  label: string;
  icon: Icon;
}

/** What the bar has to show; the first part that is not empty wins. */
export interface Bar {
  lean: Lean | null;
  notice: string;
  options: Options;
  /** Of the words with arrows, the chosen one is in the text already. */
  isWritten: boolean;
  hasArrows: boolean;
  isSearch: boolean;
  /** Explains the first swipe, or an empty text. */
  lesson: string;
  tools: Tool[];
  isPrivate: boolean;
}

const WORD_SIZE = 16;
const TEXT_SIZE = 14;
const EMOJI_SIZE = 28;

const ARROWS: Record<Swipe, string> = { up: '↑', down: '↓', right: '→' };

function plain(label: string, size: number, { quiet }: BarColors): Place {
  return { text: label, label, name: label, icon: '', arrow: '', size, ink: quiet, isChosen: false, hasRoom: false, color: '', share: 0, fill: '' };
}

/** An arrow to the right points away from its word, and the others lead to theirs. */
function withArrow(place: Place, arrow: Swipe | ''): Place {
  if (arrow === '') return place;
  return { ...place, arrow, text: arrow === 'right' ? `${place.label} ${ARROWS[arrow]}` : `${ARROWS[arrow]} ${place.label}` };
}

function filled(place: Place, { ink, shape, fill }: BarColors, share: number): Place {
  return { ...place, ink, hasRoom: true, color: shape, fill, share };
}

/** The swipe that writes the word at this distance from the chosen one. */
function arrowOf(distance: number, isWritten: boolean): Swipe | '' {
  if (distance === 0) return isWritten ? '' : 'right';
  if (distance === -1) return 'up';
  return distance === 1 && isWritten ? 'down' : '';
}

/** Which of at most three words stands in each place: the chosen one in the middle, or null for an empty place. */
export function orderOf({ words, index }: Options): (number | null)[] {
  if (words.length < 2) return words.map((_word, i) => i);
  return [index - 1, index, index + 1].map((i) => {
    if (i in words) return i;
    return words.length === 3 ? (i + 3) % 3 : null;
  });
}

function wordOf(i: number, { options: { words, index }, isWritten, lean }: Bar, colors: BarColors): Place {
  const arrow = arrowOf(i - index, isWritten);
  const place = { ...withArrow(plain(words[i], WORD_SIZE, colors), arrow), hasRoom: arrow !== '' || i === index };
  const shown = lean !== null && lean.direction === arrow ? filled(place, colors, lean.share) : place;
  return i === index ? { ...shown, ink: colors.ink, isChosen: true } : shown;
}

function wordsOf(bar: Bar, colors: BarColors): Place[] {
  const { options, hasArrows, isSearch } = bar;
  if (hasArrows) return orderOf(options).map((i) => (i === null ? plain('', WORD_SIZE, colors) : wordOf(i, bar, colors)));
  const places = options.words.map((word) => plain(word, isSearch ? EMOJI_SIZE : WORD_SIZE, colors));
  // Bold letters hardly show on a full stop, so its shape has the darker colour.
  return places.map((place, i) => (i === options.index ? { ...filled(place, { ...colors, shape: colors.fill }, 0), isChosen: true } : place));
}

/** The whole bar as one place that says what the finger is about to do. */
function doing({ direction, share, label }: Lean, colors: BarColors): Place {
  return { ...filled(withArrow(plain(label, WORD_SIZE, colors), direction), colors, share), isChosen: true };
}

function shownIn(bar: Bar, colors: BarColors): Place[] {
  if (bar.lean !== null && bar.lean.label !== '') return [doing(bar.lean, colors)];
  if (bar.notice !== '') return [plain(bar.notice, TEXT_SIZE, colors)];
  if (bar.options.words.length > 0) return wordsOf(bar, colors);
  if (bar.lesson !== '') return [withArrow(plain(bar.lesson, TEXT_SIZE, colors), 'right')];
  return bar.tools.map(({ label, icon }) => ({ ...plain(label, TEXT_SIZE, colors), icon }));
}

export function placesOf(bar: Bar, colors: BarColors): Place[] {
  return shownIn(bar, colors).map((place) => ({ ...place, name: nameOf(place.label, 'bar', bar.isPrivate) }));
}
