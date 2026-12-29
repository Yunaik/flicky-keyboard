/** Joins a typed letter with the word before the cursor and gives the whole new word. */
export type Composer = (word: string, letter: string) => string;

const SYLLABLES = 0xac00;
const LAST_SYLLABLE = 0xd7a3;
const LEADS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
/** The first place stands for no final consonant. */
const TAILS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const JOINED: Partial<Record<string, string>> = {
  ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ', ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ',
  ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
};
const PARTS = new Map(Object.entries(JOINED).map(([parts, whole]) => [whole as string, parts] as const));

interface Syllable { lead: string; vowel: string; tail: string }

function syllableOf(char: string): Syllable | null {
  const code = char.charCodeAt(0);
  if (char.length === 0 || code < SYLLABLES || code > LAST_SYLLABLE) return null;
  const place = code - SYLLABLES;
  const vowels = Math.floor(place / TAILS.length);
  return {
    lead: LEADS.charAt(Math.floor(vowels / VOWELS.length)), vowel: VOWELS.charAt(vowels % VOWELS.length), tail: TAILS.charAt(place % TAILS.length).trim(),
  };
}

function written({ lead, vowel, tail }: Syllable): string {
  const end = tail === '' ? 0 : TAILS.indexOf(tail);
  return String.fromCharCode(SYLLABLES + (LEADS.indexOf(lead) * VOWELS.length + VOWELS.indexOf(vowel)) * TAILS.length + end);
}

/** The last character with one more vowel; a final consonant moves to the new syllable. */
function withVowel(last: string, vowel: string): string {
  const syllable = syllableOf(last);
  if (syllable === null) {
    if (last.length > 0 && LEADS.includes(last)) return written({ lead: last, vowel, tail: '' });
    return JOINED[last + vowel] ?? last + vowel;
  }
  const { tail } = syllable;
  if (tail === '') {
    const joined = JOINED[syllable.vowel + vowel];
    return joined === undefined ? last + vowel : written({ ...syllable, vowel: joined });
  }
  const parts = PARTS.get(tail) ?? tail;
  return written({ ...syllable, tail: parts.slice(0, -1) }) + written({ lead: parts.slice(-1), vowel, tail: '' });
}

function withConsonant(last: string, consonant: string): string {
  const syllable = syllableOf(last);
  if (syllable === null) return last + consonant;
  const tail = syllable.tail === '' ? consonant : JOINED[syllable.tail + consonant];
  return tail === undefined || !TAILS.includes(tail) ? last + consonant : written({ ...syllable, tail });
}

function hangul(word: string, letter: string): string {
  const [before, last] = [word.slice(0, -1), word.slice(-1)];
  if (VOWELS.includes(letter)) return before + withVowel(last, letter);
  return LEADS.includes(letter) ? before + withConsonant(last, letter) : word + letter;
}

/** A syllable without the letter that was typed last, or nothing when it had only one. */
export function withoutLastJamo(char: string): string {
  const syllable = syllableOf(char);
  if (syllable === null) return PARTS.get(char)?.charAt(0) ?? '';
  const { lead, vowel, tail } = syllable;
  if (tail !== '') return written({ ...syllable, tail: PARTS.get(tail)?.charAt(0) ?? '' });
  const first = PARTS.get(vowel)?.charAt(0);
  return first === undefined ? lead : written({ lead, vowel: first, tail: '' });
}

/** Every vowel with its tones, in the order of TONES. */
const TONED = [
  'aáàảãạ', 'ăắằẳẵặ', 'âấầẩẫậ', 'eéèẻẽẹ', 'êếềểễệ', 'iíìỉĩị', 'oóòỏõọ', 'ôốồổỗộ', 'ơớờởỡợ', 'uúùủũụ', 'ưứừửữự', 'yýỳỷỹỵ',
];
/** The letters that set no tone, acute, grave, hook, tilde and dot below. */
const TONES = 'zsfrxj';
const HATS: Partial<Record<string, string>> = { aa: 'â', ee: 'ê', oo: 'ô', dd: 'đ', aw: 'ă', ow: 'ơ', uw: 'ư' };

interface Vowel { plain: string; tone: number }

function vowelOf(letter: string): Vowel | null {
  const row = TONED.find((vowels) => vowels.includes(letter));
  return row === undefined ? null : { plain: row.charAt(0), tone: row.indexOf(letter) };
}

function toned({ plain, tone }: Vowel): string {
  return (TONED.find((vowels) => vowels.startsWith(plain)) as string).charAt(tone);
}

/** A letter without its tone, but with its hat. */
function plainOf(letter: string): string {
  const vowel = vowelOf(letter);
  return vowel === null ? letter : vowel.plain;
}

/** The place of the vowel that gets the tone: one with a hat, else the last before a consonant, else the first of a pair. */
function tonePlace(letters: string[]): number {
  const isGlide = (at: number): boolean => at === 1 && ['qu', 'gi'].includes(letters[0] + (vowelOf(letters[1])?.plain ?? ''));
  const all = letters.map((_, at) => at).filter((at) => vowelOf(letters[at]) !== null);
  const places = all.length > 1 ? all.filter((at) => !isGlide(at)) : all;
  if (places.length === 0) return -1;
  const hats = places.filter((at) => 'ăâêôơư'.includes((vowelOf(letters[at]) as Vowel).plain));
  if (hats.length > 0) return hats[hats.length - 1];
  const last = places[places.length - 1];
  if (last < letters.length - 1 || places.length === 1) return last;
  return places[places.length - 2];
}

/** Puts a tone on a word, or null when it has no vowel or that tone already. */
function withTone(letters: string[], tone: number): string[] | null {
  const place = tonePlace(letters);
  if (place < 0 || (vowelOf(letters[place]) as Vowel).tone === tone) return null;
  return letters.map((letter, at) => {
    const vowel = vowelOf(letter);
    if (vowel === null) return letter;
    return toned({ plain: vowel.plain, tone: at === place ? tone : 0 });
  });
}

/** Adds the hat that a repeated letter or W gives, also over the consonants after the vowel. */
function withHat(letters: string[], letter: string): string[] | null {
  for (let at = letters.length - 1; at >= 0; at--) {
    if (HATS[plainOf(letters[at]) + letter] === undefined) continue;
    const place = letter === 'w' ? hornPlace(letters, at, 'u') : at;
    return withPairedHorns(withPlain(letters, place, HATS[plainOf(letters[place]) + letter] as string), place);
  }
  return null;
}

/** Gives the letter at a place another form and keeps its tone. */
function withPlain(letters: string[], place: number, plain: string): string[] {
  return letters.map((letter, at) => {
    if (at !== place) return letter;
    const vowel = vowelOf(letter);
    return vowel === null ? plain : toned({ plain, tone: vowel.tone });
  });
}

/** The place of the horn that W gives: before the last letter of "ua", "uu" and "uou", but the U of "qu" is no vowel. */
function hornPlace(letters: string[], at: number, first: 'u' | 'ư'): number {
  const isPair = ['a', 'u'].includes(plainOf(letters[at])) && plainOf(letters[at - 1]) === first && letters[at - 2] !== 'q';
  const isUou = plainOf(letters[at]) === 'u' && plainOf(letters[at - 1]) === 'o' && plainOf(letters[at - 2]) === 'u';
  return isPair || isUou ? at - 1 : at;
}

function withCapitals(letters: string[], from: string): string {
  return letters.map((char, at) => (from.charAt(at) === from.charAt(at).toLowerCase() ? char : char.toUpperCase())).join('');
}

/** "uơ" stays at the end of a word and is "ươ" before another letter; at is the place of the "ơ". */
function withPairedHorns(letters: string[], at: number): string[] {
  const isPair = at < letters.length - 1 && plainOf(letters[at]) === 'ơ' && plainOf(letters[at - 1]) === 'u' && letters[at - 2] !== 'q';
  return isPair ? withPlain(letters, at - 1, 'ư') : letters;
}

/** A letter or hat after the tone can move it: hóa and n are hoán. */
function withMovedTone(word: string): string {
  const all = word.toLowerCase().split('');
  const letters = withPairedHorns(all, all.length - 2);
  const tone = Math.max(0, ...letters.map((letter) => vowelOf(letter)?.tone ?? 0));
  const moved = tone === 0 ? null : withTone(letters, tone);
  return withCapitals(moved ?? letters, word);
}

/** The word without a tone or hat that the same key just gave; the key then writes itself, as in "ass" for "as". */
function withoutMark(letters: string[], key: string, tone: number): string[] | null {
  const place = tonePlace(letters);
  if (tone > 0) return place >= 0 && (vowelOf(letters[place]) as Vowel).tone === tone ? withTone(letters, 0) : null;
  const last = key === 'w' ? hornPlace(letters, letters.length - 1, 'ư') : letters.length - 1;
  const base = Object.keys(HATS).find((keys) => keys.charAt(1) === key && HATS[keys] === plainOf(letters[last]));
  return base === undefined ? null : letters.map((letter, at) => (at === last ? base.charAt(0) : letter));
}

/** Telex: letters after a vowel give its hat and tone. */
function telex(word: string, letter: string): string {
  const [letters, key] = [word.toLowerCase().split(''), letter.toLowerCase()];
  const tone = TONES.indexOf(key);
  const plain = withoutMark(letters, key, tone);
  if (plain !== null) return withCapitals(plain, word) + letter;
  const changed = tone >= 0 ? withTone(letters, tone) : withHat(letters, key);
  return withMovedTone(changed === null ? word + letter : withCapitals(changed, word));
}

const LATIN_VOWELS = 'aiueo';
/** Kana by their consonant, in the order of LATIN_VOWELS. */
const KANA: Partial<Record<string, string>> = {
  '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ',
  d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', x: 'ぁぃぅぇぉ', l: 'ぁぃぅぇぉ',
};
const GLIDES = 'ゃぃゅぇょ';
const SMALL = 'ぁぃぅぇぉ';
/** Consonants whose first kana takes a small one after it. */
const GLIDING: Partial<Record<string, string>> = { sh: 'し', ch: 'ち', j: 'じ' };
/** Consonants whose kana takes a small vowel after it. */
const LIPS: Partial<Record<string, string>> = { f: 'ふ', v: 'ゔ', ts: 'つ' };
const OTHER_KANA: Partial<Record<string, string>> = {
  ya: 'や', yu: 'ゆ', yo: 'よ', wa: 'わ', wo: 'を', wi: 'うぃ', we: 'うぇ', shi: 'し', chi: 'ち', tsu: 'つ', ji: 'じ', fu: 'ふ', vu: 'ゔ', nn: 'ん', xtu: 'っ', ltu: 'っ', xtsu: 'っ',
  xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', thi: 'てぃ', dhi: 'でぃ',
};

/** The first kana of "kya" or "sha", for all but the vowel. */
function glidingKana(consonant: string): string | undefined {
  const isGlide = consonant.length === 2 && consonant.endsWith('y');
  return GLIDING[consonant] ?? (isGlide ? KANA[consonant.charAt(0)]?.charAt(1) : undefined);
}

function kanaOf(romaji: string): string | null {
  const other = OTHER_KANA[romaji];
  if (other !== undefined) return other;
  const vowel = LATIN_VOWELS.indexOf(romaji.slice(-1));
  if (vowel < 0) return null;
  const consonant = romaji.slice(0, -1);
  const first = glidingKana(consonant);
  if (first !== undefined) return first + GLIDES.charAt(vowel);
  const lips = LIPS[consonant];
  return lips === undefined ? KANA[consonant]?.charAt(vowel) ?? null : lips + SMALL.charAt(vowel);
}

/** Turns Latin letters at the end into kana as soon as they are a syllable. */
function romaji(word: string, letter: string): string {
  const latin = (word.match(/[a-z]*$/) as RegExpMatchArray)[0];
  const [before, typed] = [word.slice(0, word.length - latin.length), latin + letter];
  const kana = kanaOf(typed);
  if (kana !== null) return before + kana;
  if (latin === 'n' && letter !== 'y') return `${before}ん${letter}`;
  // A doubled consonant is a small tsu.
  return latin.length === 1 && latin === letter ? `${before}っ${letter}` : before + typed;
}

/** One N at the end of a word needs no second one. */
export function finishedKana(typed: string): string {
  return typed.replace(/n$/, 'ん');
}

export function katakana(text: string): string {
  return text.replace(/[ぁ-ゖ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) + 0x60));
}

export const COMPOSERS: Record<'hangul' | 'telex' | 'romaji', Composer> = { hangul, telex, romaji };
