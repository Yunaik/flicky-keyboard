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

/** Numbers and addresses may be secrets, so they are pinned only by hand. */
export function canCount(text: string): boolean {
  return isPhrase(text) && !/[\d@]|:\/\//.test(text);
}

/** Puts a phrase first; the oldest one leaves a full list. */
export function withPhrase(phrases: string[], phrase: string): string[] {
  return [phrase, ...phrases.filter((other) => other !== phrase)].slice(0, MOST_PHRASES);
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
