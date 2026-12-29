/** A word in characters; cost is eighths of a bit, lower for common words. */
export interface CharacterWord {
  text: string;
  /** Its syllables with an apostrophe between them. */
  spelling: string;
  cost: number;
}

const INITIALS = '*';
const MOST_COMPLETIONS = 8;

function lineOf(key: string, words: CharacterWord[]): string {
  return [key, ...words.map(({ text, spelling, cost }) => `${spelling} ${text} ${cost}`)].join('\t');
}

function byCost(a: CharacterWord, b: CharacterWord): number {
  return a.cost - b.cost;
}

/** Packs words for core/src/characters.rs as sorted UTF-16 lines by all their letters, and after a star by the first letters of their syllables. */
export function buildCharacters(words: CharacterWord[], hasSyllables: boolean): ArrayBuffer {
  const full = new Map<string, CharacterWord[]>();
  const initials = new Map<string, CharacterWord[]>();
  const add = (rows: Map<string, CharacterWord[]>, key: string, word: CharacterWord): void => {
    const row = rows.get(key);
    if (row === undefined) rows.set(key, [word]);
    else row.push(word);
  };
  for (const word of words) {
    const syllables = word.spelling.split("'");
    add(full, syllables.join(''), word);
    if (hasSyllables) add(initials, INITIALS + syllables.map((syllable) => syllable.charAt(0)).join(''), word);
  }
  const lines = [
    ...[...full].map(([key, row]) => lineOf(key, row.sort(byCost))),
    ...[...initials].map(([key, row]) => lineOf(key, row.sort(byCost).slice(0, MOST_COMPLETIONS))),
  ];
  const text = lines.sort((a, b) => (a < b ? -1 : 1)).join('\n');
  const units = new Uint16Array(text.length);
  for (let i = 0; i < text.length; i++) units[i] = text.charCodeAt(i);
  return units.buffer;
}
