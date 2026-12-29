/** A place where a phrase can end: the word that is shown for it, and the phrase up to there. */
export interface Stop {
  label: string;
  text: string;
}

const LONGEST_PHRASE = 80;
const MOST_PHRASES = 20;
const MOST_STOPS = 5;

/** A phrase has at least two words on one line. */
export function isPhrase(text: string): boolean {
  return text.length <= LONGEST_PHRASE && /^\S+( +\S+)+$/.test(text);
}

/** Digits of all the scripts on the keys, and what is written in addresses. */
const NUMBER_OR_ADDRESS =
  /[\d@\u0660-\u0669\u06f0-\u06f9\u0e50-\u0e59\u0ed0-\u0ed9\u0f20-\u0f29\u1040-\u1049\u17e0-\u17e9\u1810-\u1819\uff10-\uff19]|\S\.\S|:\/\//;

/** Numbers and addresses may be secrets, so they are pinned only by hand. */
export function canCount(text: string): boolean {
  return isPhrase(text) && !NUMBER_OR_ADDRESS.test(text);
}

/** True when a phrase is in the list, whatever its capitals. */
export function hasPhrase(phrases: string[], phrase: string): boolean {
  return phrases.some((other) => other.toLowerCase() === phrase.toLowerCase());
}

/** Puts a phrase first; the oldest one leaves a full list. */
export function withPhrase(phrases: string[], phrase: string): string[] {
  return [phrase, ...phrases.filter((other) => !hasPhrase([other], phrase))].slice(0, MOST_PHRASES);
}

/** True when a text has the first word of a phrase and the letters after it, whatever their capitals. */
function begins(phrase: string, text: string): boolean {
  return /\S\s/.test(text) && phrase.slice(0, text.length).toLowerCase() === text.toLowerCase();
}

/** Where a phrase can end after a text that begins it; the last place in a long list is the end of the phrase. */
export function stopsOf(phrase: string, text: string): Stop[] {
  if (!begins(phrase, text)) return [];
  const stops = [...phrase.matchAll(/\S+/g)].map(({ 0: label, index }): Stop => ({ label, text: phrase.slice(0, index + label.length + 1) }));
  const left = stops.filter((stop) => stop.text.trimEnd().length > text.length);
  if (left.length <= MOST_STOPS) return left;
  const last = left[left.length - 1];
  return [...left.slice(0, MOST_STOPS - 1), { label: `… ${last.label}`, text: last.text }];
}
