export interface Options {
  words: string[];
  index: number;
}

/** The options of a finished word, the letters that were typed for it and the word the keyboard would write. */
export interface Choice extends Options {
  typed: string;
  best: string;
  /** The keyboard itself wrote the first letter as a capital, so the word is learned without it. */
  isAutoCapital: boolean;
}

/** A finished word in the text. */
export interface Written {
  /** Stays the same while the word changes, so that it is learned from only once. */
  id: number;
  choice: Choice;
  /** The word before it in small letters, the start of a sentence, or null when neither is known. */
  previous: string | null;
  /** Where the word ends, counted from the start of the field or of the last sync. */
  end: number;
  /** Its choice has not been counted yet. */
  isOpen: boolean;
}

/** The typed word first and then the others, best first; the index is that of the best one. */
export function ownFirst(typed: string, bestFirst: string[]): Options {
  const words = [...new Set([typed, ...bestFirst])];
  return { words, index: bestFirst.length === 0 ? 0 : words.indexOf(bestFirst[0]) };
}

export function chosenWord({ words, index }: Options): string {
  return words[index];
}

/** The words that an edit left whole: it kept the text up to a position, and joins says that it wrote on without a space. */
export function untouched(all: Written[], kept: number, joins: boolean): Written[] {
  return all.filter(({ end }) => end < kept || (end === kept && !joins));
}

/** Spaces and the marks of all the languages; a line end or an emoji is none of them. */
const BETWEEN = /^[ -~\u00A0-\u00BF\u060C\u061B\u061F\u0964\u2010-\u205E\u3000-\u301F\uFF01-\uFF65]*$/;

/** True for text without letters that may stand between a word and the cursor while its suggestions show. */
export function isBetween(text: string): boolean {
  return BETWEEN.test(text);
}
