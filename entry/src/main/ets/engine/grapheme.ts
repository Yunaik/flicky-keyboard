const JOINER = 0x200d;
const KEYCAP = 0x20e3;

function isBetween(code: number, low: number, high: number): boolean {
  return code >= low && code <= high;
}

/** Ranges of marks that change the character before them: accents, voiced kana, picture style, skin tones, the flags of regions and forms of kanji. */
const MARKS: [number, number][] = [[0x300, 0x36f], [0x3099, 0x309a], [0xfe00, 0xfe0f], [0x1f3fb, 0x1f3ff], [0xe0020, 0xe007f], [0xe0100, 0xe01ef]];

function isMark(code: number): boolean {
  return code === KEYCAP || MARKS.some(([low, high]) => isBetween(code, low, high));
}

function isFlagLetter(code: number): boolean {
  return isBetween(code, 0x1f1e6, 0x1f1ff);
}

/** Where the character before end starts, together with its marks. */
function startOfOne(codes: number[], end: number): number {
  let start = end - 1;
  while (start > 0 && isMark(codes[start])) start--;
  return start;
}

/** True when the two code points at the end are the letters of one flag. */
function endsWithFlag(codes: number[]): boolean {
  return codes.length > 1 && codes.slice(-2).every(isFlagLetter);
}

/** True when a person sees the code point as a part of the character before it. */
function belongsTo(before: string, code: number): boolean {
  const start = before.codePointAt(0) as number;
  const isHalfFlag = isFlagLetter(start) && before.length === String.fromCodePoint(start).length;
  return isMark(code) || code === JOINER || before.charCodeAt(before.length - 1) === JOINER || (isHalfFlag && isFlagLetter(code));
}

/** The characters as a person sees them. */
export function graphemes(text: string): string[] {
  const found: string[] = [];
  for (const char of text) {
    const last = found.length - 1;
    if (last >= 0 && belongsTo(found[last], char.codePointAt(0) as number)) found[last] += char;
    else found.push(char);
  }
  return found;
}

/** The last character as a person sees it; an emoji with a skin tone or a family is one character. */
export function lastGrapheme(text: string): string {
  if (text.length === 0) return '';
  const codes = [...text].map((char) => char.codePointAt(0) as number);
  let start = endsWithFlag(codes) ? codes.length - 2 : startOfOne(codes, codes.length);
  while (start > 1 && codes[start - 1] === JOINER) start = startOfOne(codes, start - 1);
  return String.fromCodePoint(...codes.slice(start));
}
