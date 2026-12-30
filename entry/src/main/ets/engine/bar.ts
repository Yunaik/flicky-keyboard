import { nameOf } from './faces';
import type { Direction } from './gesture';
import type { Icon } from './icons';
import type { Options } from './written';
import type { Spot } from './theme';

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
  arrow: Direction | '';
  size: number;
  ink: string;
  /** The shape behind the word, or an empty text. */
  color: string;
  /** The part that the moving finger has filled, from 0 to 1, and its colour. */
  share: number;
  fill: string;
  /** Fills from the right end. */
  fillsBack: boolean;
}

/** Where a finger moves before it lifts or swipes. */
export interface Lean {
  direction: Direction;
  share: number;
  /** What the swipe does when no word in the bar says it, or an empty text. */
  label: string;
}

/** The colours of the words; `barColors` in theme.ts makes them. */
export interface BarColors {
  quiet: string;
  next: Spot;
  written: Spot;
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

const ARROWS: Record<Direction, string> = { up: '↑', down: '↓', left: '←', right: '→' };

function plain(label: string, size: number, { quiet }: BarColors): Place {
  return { text: label, label, name: label, icon: '', arrow: '', size, ink: quiet, color: '', share: 0, fill: '', fillsBack: false };
}

/** An arrow to the right points away from its word, and the others lead to theirs. */
function withArrow(place: Place, arrow: Direction | ''): Place {
  if (arrow === '') return place;
  return { ...place, arrow, text: arrow === 'right' ? `${place.label} ${ARROWS[arrow]}` : `${ARROWS[arrow]} ${place.label}` };
}

function filled(place: Place, { color, ink, fill }: Spot, share: number): Place {
  return { ...place, color, ink, fill, share };
}

/** The swipe that writes the word at this distance from the chosen one. */
function arrowOf(distance: number, isWritten: boolean): Direction | '' {
  if (distance === 0) return isWritten ? '' : 'right';
  if (distance === -1) return 'up';
  return distance === 1 && isWritten ? 'down' : '';
}

function wordsOf({ options: { words, index }, isWritten, hasArrows, isSearch, lean }: Bar, colors: BarColors): Place[] {
  const { next, written } = colors;
  return words.map((word, i) => {
    const arrow = hasArrows ? arrowOf(i - index, isWritten) : '';
    const place = withArrow(plain(word, isSearch ? EMOJI_SIZE : WORD_SIZE, colors), arrow);
    const share = lean !== null && lean.direction === arrow ? lean.share : 0;
    if (i !== index) return share > 0 ? filled(place, written, share) : place;
    return filled(place, isWritten || !hasArrows ? written : next, share);
  });
}

/** The whole bar as one place that says what the finger is about to do. */
function doing({ direction, share, label }: Lean, colors: BarColors): Place {
  return { ...filled(withArrow(plain(label, WORD_SIZE, colors), direction), colors.written, share), fillsBack: direction === 'left' };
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
