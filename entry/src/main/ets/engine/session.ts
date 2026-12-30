import { capitalize, lower, shifted, upper, withoutAccents } from './casing';
import { COMPOSERS, finishedKana, katakana, withoutLastJamo } from './compose';
import { lastGrapheme } from './grapheme';
import type { Language, Library } from './languages';
import { filesOf, LANGUAGES, USUAL_LETTERS } from './languages';
import type { Point, Shape } from './layout';
import { letterLayout } from './layout';
import type { OwnPair } from './ownPairs';
import { hashOf, timesOf, withoutPair, withPair, withTimes } from './ownPairs';
import type { Candidate, Conversion, NativeEngine, TypedLetter, WordTables } from './wordbook';
import { SENTENCE_START, WordBook } from './wordbook';
import type { Choice, Options, Written } from './written';
import { isBetween, ownFirst, untouched, chosenWord } from './written';

/** A change at the cursor: remove UTF-16 units before it, then insert text. */
export interface Edit {
  deleteBefore: number;
  insert: string;
  /** The text that the deletion takes away; missing or empty when it is unknown. */
  removed?: string;
}

export interface FieldRules {
  /** False for passwords, addresses and numbers: text stays exactly as typed and is never shown, learned or stored. */
  correct: boolean;
  capitalize: boolean;
}

/** What the session knows about the text before the cursor beside the text itself. */
interface Knowledge {
  written: Written[];
  mark: number | null;
  writing: number;
  insertedTo: number | null;
  autoCapital: boolean;
}

/** Takes an edit back; known is from before the edit. */
interface Undo {
  edit: Edit;
  known: Knowledge;
}

/** What the user lets the keyboard do by itself in ordinary text fields. */
export interface Habits {
  corrects: boolean;
  /** Starts sentences with a capital letter. */
  capitalizes: boolean;
  learnsWords: boolean;
  /** Prefers words that often follow the previous one. */
  readsPrevious: boolean;
  /** Offers words that may come next, and learns which ones the user writes after which. */
  suggestsNext: boolean;
}

/** A committed word: whether it was corrected, and the touches of its letters. */
export interface Commit {
  corrected: boolean;
  touches: { letter: string; touched: Point }[];
}

/** A word that came into the user's dictionary or left it. */
export interface DictionaryChange {
  word: string;
  isAdded: boolean;
}

/** Where a session keeps what it learns. */
export interface Memory {
  learned(words: string[]): void;
  committed(commit: Commit): void;
}

type Shift = 'auto' | 'on' | 'off' | 'lock';

export const TEXT_FIELD: FieldRules = { correct: true, capitalize: true };
export const PLAIN_FIELD: FieldRules = { correct: false, capitalize: false };
/** Characters before the cursor that a session needs to continue a text. */
export const CONTEXT_LENGTH = 256;

const WHOLE_BOARD: Shape = {
  columns: 0, bottomRow: false, numberRow: false, periodKey: false, letters: USUAL_LETTERS,
};

const PUNCTUATION = ['.', ',', '?', '!', ':', ';'];
const CLOSING = '.,?!:;)]}';
/** Chinese marks for the ones on the keys. */
const WIDE_MARKS: Partial<Record<string, string>> = {
  ',': '，', '.': '。', '?': '？', '!': '！', ':': '：', ';': '；', '(': '（', ')': '）',
};
const USES_BEFORE_LEARNING = 2;
const VARIANT_COST = 0.11;
/** The dictionary frequency of rude words, which stay as typed. */
const NEVER_SUGGESTED = 1;
/** How much better another word must fit before it replaces a real one. */
const TOUCH_MARGIN = 0.15;
/** The same when the previous word also speaks for the other one. */
const CONTEXT_MARGIN = 0.1;
const VARIANT_MARGIN = 0.1;
const NO_EDIT: Edit = { deleteBefore: 0, insert: '' };
const NO_OPTIONS: Options = { words: [], index: 0 };
const MOST_UNDO = 50;
/** Older words lose their suggestions. */
const MOST_WRITTEN = 100;
const MOST_OPTIONS = 5;
/** From this dictionary frequency on, a word is common enough to expect a space after it. */
const COMMON = 100;

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/** First and last letters or marks of scripts without capitals, without their digits and punctuation. */
const OTHER_LETTERS: [string, string][] = [
  ['\u0620', '\u065f'], ['\u066e', '\u06d3'], ['\u06d5', '\u06d5'], ['\u0e01', '\u0e3a'], ['\u0e40', '\u0e4e'], ['\u0e81', '\u0ecd'], ['\u0edc', '\u0edf'],
  ['\u0f40', '\u0fbc'], ['\u1000', '\u103f'], ['\u1780', '\u17d3'], ['\u1820', '\u18aa'], ['\u3131', '\u3163'], ['\uac00', '\ud7a3'],
];

/** The last letter of Thai, Lao, Tibetan, Burmese or Khmer text with its vowels and tones, and with the letters stacked above it. */
const LETTER_WITH_MARKS =
  /(?:[\u1000-\u17b3]\u103a?[\u1039\u17d2])*[\u0e01-\u17b3][\u0e31\u0e33-\u0e3a\u0e47-\u0e4e\u0eb1\u0eb3-\u0ebc\u0ec8-\u0ecd\u0f39\u0f71-\u0f84\u0f8d-\u0fbc\u102b-\u103e\u17b6-\u17d3]*$/;

function isOtherLetter(char: string): boolean {
  return OTHER_LETTERS.some(([first, last]) => char >= first && char <= last);
}

/** Accents and Mongolian letter forms that follow their letter as separate characters. */
const FOLLOWING_MARKS = /^[\u0300-\u036f\u180b-\u180e]+/;

function isWordCharacter(char: string): boolean {
  return char.toLowerCase() !== char.toUpperCase() || isOtherLetter(char) || isDigit(char) || char === "'" || char === '’' || FOLLOWING_MARKS.test(char);
}

/** True when a word may contain all these characters. */
export function isWord(text: string): boolean {
  return text.length > 0 && lastWord(text) === text && !text.split('').some(isDigit);
}

function lastWord(text: string): string {
  let start = text.length;
  while (start > 0 && isWordCharacter(text.charAt(start - 1))) start--;
  return text.slice(start).replace(FOLLOWING_MARKS, '');
}

/** The small letters of a word, the same in every language: I, İ, ı and i are one letter. */
function useKey(word: string): string {
  return lower(word, 'tr').replace(/ı/g, 'i');
}

function isInCapitals(word: string, language: Language): boolean {
  return word.length > 1 && word === upper(word, language);
}

/** Gives a dictionary spelling the capitals of the typed text. */
function matchCase(typed: string, word: string, language: Language): string {
  if (isInCapitals(typed, language)) return upper(word, language);
  // Only the start counts: "what I" becomes "What I", "l'Italie" becomes "L'Italie", and "iPhone" stays.
  const first = word.split(/[ '’]/)[0];
  const mixed = first !== lower(first, language);
  return !mixed && typed.charAt(0) !== lower(typed.charAt(0), language) ? capitalize(word, language) : word;
}

function replacement(before: string, after: string): Edit {
  let same = 0;
  while (same < before.length && before.charAt(same) === after.charAt(same)) same++;
  return { deleteBefore: before.length - same, insert: after.slice(same) };
}

/** True when a text ends with the first characters of another one. */
function endsWithStartOf(text: string, other: string): boolean {
  return other.split('').some((_, last) => text.endsWith(other.slice(0, last + 1)));
}

/** The end of a text that a session keeps, without half an emoji at its start. */
function contextOf(text: string): string {
  return text.slice(-CONTEXT_LENGTH).replace(/^[\udc00-\udfff]/, '');
}

/** The end of an inserted text, or null when only the text up to a position was kept and that cuts it. */
function upTo(insertedTo: number | null, kept: number): number | null {
  return insertedTo !== null && insertedTo <= kept ? insertedTo : null;
}

function hasWord(text: string): boolean {
  return text.split('').some(isWordCharacter);
}

/** Turns key actions into text edits. It tracks the text before the cursor, so no action reads the app. */
export class Session {
  private readonly engine: NativeEngine;
  private readonly library: Library;
  private readonly memory: Memory;
  private readonly learned: Set<string>;
  /** How often a word was kept, by useKey, because the start of a sentence gives it a capital. */
  private uses: OwnPair[] = [];
  /** Own words, as they are spelled, that only their uses brought into the dictionary. */
  private readonly learnedByUse = new Set<string>();
  private book: WordBook;
  private shape: Shape = WHOLE_BOARD;
  private language: Language = 'en';
  private rules: FieldRules = TEXT_FIELD;
  private habits: Habits = { corrects: true, capitalizes: true, learnsWords: true, readsPrevious: true, suggestsNext: false };
  /** The words of the language are on the phone; asking for that at every touch would be slow. */
  private hasWords: boolean;
  /** The typed letters stand for characters, whose table is on the phone. */
  private hasCharacters = false;
  private shift: Shift = 'auto';
  private before = '';
  /** The position of the first character of before, in the count of Written. */
  private origin = 0;
  private autoCapital = false;
  private letters: TypedLetter[] = [];
  /** The finished words of this text, oldest first. */
  private written: Written[] = [];
  private lastId = 0;
  /** The finished words that were counted as kept. */
  private kept = new Set<number>();
  private pairs: OwnPair[] = [];
  /** The pairs that were counted, by the finished word that ends them. */
  private paired = new Map<number, number>();
  /** Words up to this one were written before next words were turned on or off, and are not counted. */
  private lastUnpaired = 0;
  /** The mark that the last swipe wrote, which the next one changes. */
  private mark: number | null = null;
  private undos: Undo[] = [];
  /** How many characters before the cursor were typed and not finished; only they become characters, because finished text has such letters too. */
  private writing = 0;
  /** Where a shortcut's text or a pasted one ends, in the count of Written; right after it nothing is corrected. */
  private insertedTo: number | null = null;
  /** The known text that was deleted since the last sync and since the last other edit. */
  private gone = '';
  /** The text before the cursor is unknown until the next sync. */
  private isLost = false;
  /** Whether the keys showed capitals when the text became unknown. */
  private lastLook = false;
  /** before is all the text before the cursor, back to the start of the field. */
  private isWhole = false;
  private ready: { word: string; previous: string | null; options: Options } | null = null;
  /** The app says that the field has text beside before, such as after the cursor. */
  private hasOther = false;
  /** The text of a field that the app has emptied, until the controller takes it. */
  private sent: string | null = null;

  constructor(engine: NativeEngine, library: Library, learned: string[], memory: Memory) {
    this.engine = engine;
    this.library = library;
    this.memory = memory;
    this.learned = new Set(learned.map((word) => word.normalize('NFC')));
    this.hasWords = this.missingFiles(this.language).length === 0;
    this.book = this.openBook(this.language, this.hasWords);
  }

  /** Begins at a new cursor position with the text before it. */
  start(before: string, rules: FieldRules): void {
    this.countWritten();
    this.written = [];
    this.kept.clear();
    this.paired.clear();
    this.mark = null;
    this.origin = 0;
    this.rules = rules;
    this.before = contextOf(before);
    this.letters = [];
    this.ready = null;
    this.shift = 'auto';
    this.undos = [];
    this.writing = 0;
    this.insertedTo = null;
    this.isLost = false;
    this.isWhole = false;
    this.autoCapital = false;
  }

  /** Forgets the text before the cursor after a change that the session did not make. */
  loseContext(): void {
    this.lastLook = this.looksUpper();
    this.start('', this.rules);
    this.isLost = true;
  }

  /** Releases the dictionaries. */
  close(): void {
    this.book.close();
  }

  /** True for fields whose text must not be shown or stored. */
  isPrivate(): boolean {
    return !this.rules.correct;
  }

  /** Compares with the real text before the cursor and starts again when it was changed; hasOther says whether the field has text beside it. */
  sync(before: string, hasOther?: boolean): void {
    if (!this.isWhole) this.reveal(before);
    const actual = contextOf(before);
    const isSame = this.isWhole ? actual === this.before : (this.before.length > 0 || actual.length === 0) && actual.endsWith(this.before);
    if (isSame) {
      this.origin -= actual.length - this.before.length;
      this.before = actual;
      this.isLost = false;
    } else {
      if (before.length === 0 && hasOther !== true) this.keepSent();
      this.start(actual, this.rules);
    }
    this.isWhole = before.length < CONTEXT_LENGTH;
    this.hasOther = hasOther === true;
    this.gone = '';
  }

  /** Takes the text that came into view because all the known text was deleted; undo stays possible. */
  reveal(before: string): void {
    // An app that refused or has not finished the deletions still shows the first of the deleted characters.
    if (this.before.length > 0 || this.gone === '' || endsWithStartOf(before, this.gone)) return;
    this.before = contextOf(before);
    this.origin -= this.before.length;
    this.gone = '';
  }

  /** Remembers the text of a field that the app empties now, if it was all the text. */
  private keepSent(): void {
    // The app may delete more than the keyboard asked for, such as a selection.
    const isDeleted = this.gone !== '';
    if (this.isWhole && !this.hasOther && !isDeleted && !this.isPrivate()) this.sent = this.before.trim();
  }

  /** The text that was in the field when the app emptied it, as after sending a message; only once, or null. */
  takeSent(): string | null {
    const { sent } = this;
    this.sent = null;
    return sent;
  }

  /** All the text before the cursor, or null when it is private, its start is unknown or other text follows an empty one. */
  wholeText(): string | null {
    const isPlace = this.isWhole && !this.isPrivate() && !(this.hasOther && this.before.length === 0);
    return isPlace ? this.before : null;
  }

  /** Writes a phrase in the place of its beginning, unless the text has changed since the phrase was offered. */
  writePhrase(phrase: string, beginning: string): Edit {
    if (this.wholeText() !== beginning) return NO_EDIT;
    if (this.shift !== 'lock') this.shift = 'auto';
    this.letters = [];
    const edit = this.apply(replacement(beginning, phrase));
    if (/\S$/.test(phrase)) this.insertedTo = this.position();
    return edit;
  }

  hasText(): boolean {
    return this.before.length > 0;
  }

  /** The app could delete only the last characters of what the last edit wanted; undo gives those back. */
  shorten(deleted: number): void {
    const undo = this.undos.pop();
    if (undo === undefined) return;
    const { edit, known } = undo;
    const kept = edit.insert.slice(0, Math.max(0, edit.insert.length - deleted));
    const gone = edit.insert.slice(kept.length);
    this.change({ deleteBefore: 0, insert: kept });
    this.recall({
      ...known, written: untouched(known.written, this.position(), false), mark: gone === '' ? known.mark : null,
      writing: Math.max(0, known.writing - gone.length),
    });
    this.undos.push({ edit: { deleteBefore: 0, insert: gone }, known });
  }

  /** Uses the key positions of another board shape; typed letters keep their meaning. */
  setShape(shape: Shape): void {
    const { columns, numberRow, letters } = this.shape;
    this.shape = shape;
    const moved = shape.letters[this.language] !== letters[this.language];
    if (shape.columns === columns && shape.numberRow === numberRow && !moved) return;
    this.book.setLayout(letterLayout(this.language, shape));
    this.forgetPositions();
  }

  currentLanguage(): Language {
    return this.language;
  }

  /** The files of a language that are not on the phone. */
  missingFiles(language: Language): string[] {
    return filesOf(language).filter((file) => !this.library.has(file));
  }

  /** True when the words arrived after the language was opened, perhaps through another copy of the keyboard. */
  hasNewWords(): boolean {
    return !this.hasWords && this.missingFiles(this.language).length === 0;
  }

  /** Opens the words of the language again after a download. */
  reload(): void {
    this.openLanguage(this.language);
  }

  /** Opens the words of a language and releases those of the last one. */
  setLanguage(language: Language): void {
    if (language === this.language) return;
    this.openLanguage(language);
  }

  private openLanguage(language: Language): void {
    // Counting can learn a word, which the new book must know.
    this.countWritten();
    // A file that cannot be read stops here, with the last language still whole.
    const hasWords = this.missingFiles(language).length === 0;
    const book = this.openBook(language, hasWords);
    // Letters of another language are finished text for this one.
    const isSame = language === this.language;
    if (!isSame) this.writing = 0;
    // The two ways of writing put different spaces after a choice.
    if (this.hasCharacters || LANGUAGES[language].converts !== null) {
      this.written = [];
      this.mark = null;
      this.undos = this.undos.map(({ edit, known }) => ({ edit, known: { ...known, written: [], mark: null, writing: isSame ? known.writing : 0 } }));
    }
    this.book.close();
    this.book = book;
    this.language = language;
    this.hasWords = hasWords;
    this.hasCharacters = LANGUAGES[language].converts !== null && hasWords;
    this.forgetPositions();
  }

  setHabits({ corrects, capitalizes, learnsWords, readsPrevious, suggestsNext }: Habits): void {
    if (suggestsNext !== this.habits.suggestsNext) this.lastUnpaired = this.lastId;
    if (!learnsWords && this.habits.learnsWords) this.uses = [];
    // Words that were written while words were not learned never count.
    if (learnsWords && !this.habits.learnsWords) this.written.forEach(({ id }) => this.kept.add(id));
    this.habits = { corrects, capitalizes, learnsWords, readsPrevious, suggestsNext };
    this.ready = null;
    if (!suggestsNext) this.forgetPairs();
  }

  /** How often the user kept each word, the newest last. */
  ownUses(): OwnPair[] {
    return this.uses;
  }

  knowUses(uses: OwnPair[]): void {
    this.uses = uses;
  }

  /** The pairs of words that the user wrote, the newest last. */
  ownPairs(): OwnPair[] {
    return this.pairs;
  }

  knowPairs(pairs: OwnPair[]): void {
    this.pairs = pairs;
    this.book.learnPairs(pairs);
  }

  private forgetPairs(): void {
    const hashes = this.pairs.map(([hash]) => hash);
    this.pairs = [];
    this.paired.clear();
    this.tellPairs(hashes);
  }

  /** Gives the engine the counts of these pairs. */
  private tellPairs(hashes: number[]): void {
    this.book.learnPairs(hashes.map((hash) => [hash, timesOf(this.pairs, hash)]));
  }

  /** Takes the count of a finished word back when another word takes its place. */
  private uncountPair(id: number): void {
    const hash = this.paired.get(id);
    if (hash === undefined) return;
    this.paired.delete(id);
    this.pairs = withoutPair(this.pairs, hash);
    this.tellPairs([hash]);
  }

  isCorrecting(): boolean {
    return this.shouldCorrect() && this.hasWords;
  }

  /** True when only the missing words stop the correction. */
  lacksWords(): boolean {
    return this.shouldCorrect() && !this.hasWords;
  }

  private shouldCorrect(): boolean {
    return this.habits.corrects && this.canHaveWords();
  }

  private canHaveWords(): boolean {
    return this.rules.correct && LANGUAGES[this.language].dictionary !== null;
  }

  private knowsWords(): boolean {
    return this.canHaveWords() && this.hasWords;
  }

  /** Characters come from a table that learns no words. */
  private isLearning(): boolean {
    return this.habits.learnsWords && !this.hasCharacters && this.isCorrecting();
  }

  isUpper(): boolean {
    return this.shift === 'on' || this.shift === 'lock' || (this.shift === 'auto' && this.startsSentence());
  }

  /** Whether the keys show capitals; unknown text keeps the last look, so that the keys do not blink. */
  looksUpper(): boolean {
    return this.isLost && this.shift === 'auto' ? this.lastLook : this.isUpper();
  }

  isLocked(): boolean {
    return this.shift === 'lock';
  }

  tapShift(): void {
    if (this.shift === 'on') this.shift = 'lock';
    else if (this.shift === 'lock') this.shift = 'off';
    else this.shift = this.isUpper() ? 'off' : 'on';
  }

  /** Letters that can follow the unfinished word, with their weights. */
  nextLetters(): Map<string, number> {
    return this.book.nextLetters(this.unfinished());
  }

  /** True when the letters so far are a word that people often write, so that a space may follow; never in passwords. */
  isFinished(): boolean {
    return !this.isPrivate() && this.book.frequency(this.unfinished()) >= COMMON;
  }

  type(letter: string, point: Point | null, touched?: Point): Edit {
    const text = this.isUpper() ? shifted(letter, this.language) : letter;
    if (lastWord(this.before).length === 0) this.autoCapital = this.shift === 'auto' && this.isUpper();
    if (this.shift !== 'lock') this.shift = 'auto';
    this.syncLetters();
    this.letters.push({ letter, point, touched });
    // The same letters touched at other places can mean another word.
    this.ready = null;
    const { composes } = LANGUAGES[this.language];
    if (this.isPrivate()) return this.apply({ deleteBefore: 0, insert: text });
    const word = this.unfinished();
    return this.rewrite(composes === null ? word + text : COMPOSERS[composes](word.normalize('NFC'), text));
  }

  typeSymbol(symbol: string): Edit {
    if (this.hasCharacters && !this.isPrivate()) return this.typeWideSymbol(symbol);
    const afterCommit = this.rules.correct && this.before.endsWith(' ') && lastWord(this.before.slice(0, -1)).length > 0;
    return this.apply({ deleteBefore: afterCommit && CLOSING.includes(symbol) ? 1 : 0, insert: symbol });
  }

  /** Chinese marks finish the pinyin before them; an apostrophe separates its syllables. */
  private typeWideSymbol(symbol: string): Edit {
    const isWaiting = this.hasUnconverted();
    if (isWaiting && symbol === '-' && this.writesKana()) return this.rewrite(`${finishedKana(this.unfinished())}ー`);
    if (isWaiting && symbol === "'") return this.rewrite(this.writesKana() ? finishedKana(this.unfinished()) : `${this.unfinished()}'`);
    const mark = this.wideMark(symbol);
    return isWaiting ? this.commit(mark) : this.apply({ deleteBefore: 0, insert: mark });
  }

  private wideMark(symbol: string): string {
    if (symbol === '.' && isDigit(this.before.slice(-1))) return symbol;
    return symbol === ',' && this.writesKana() ? '、' : WIDE_MARKS[symbol] ?? symbol;
  }

  private writesKana(): boolean {
    return LANGUAGES[this.language].converts === 'kana';
  }

  /** True while typed pinyin waits for its characters. */
  hasUnconverted(): boolean {
    return this.hasCharacters && !this.isPrivate() && this.wordAtCursor() === null && this.unfinished().length > 0;
  }

  /** True while the word before the cursor waits for its correction. */
  isWriting(): boolean {
    return this.mark === null && this.wordAtCursor() === null && this.unfinished().length > 0;
  }

  /** Puts a new form of the unfinished word in its place. */
  private rewrite(word: string): Edit {
    const edit = replacement(this.unfinished(), word);
    const writing = Math.max(0, this.writing - edit.deleteBefore) + edit.insert.length;
    const applied = this.apply(edit);
    this.writing = writing;
    return applied;
  }

  /** The word before the cursor; where letters become characters, only those that wait for that. */
  private unfinished(): string {
    if (this.isAfterInserted()) return '';
    if (!this.hasCharacters) return lastWord(this.before);
    const { converts } = LANGUAGES[this.language];
    const typed = this.before.slice(Math.max(0, this.before.length - this.writing));
    if (converts === 'kana') return typed;
    const letters = typed.match(converts === 'zhuyin' ? /[\u3105-\u3129][\u3105-\u3129ˊˇˋ˙']*$/ : /[A-Za-z][A-Za-z']*$/);
    return letters === null ? '' : letters[0];
  }

  /** Inserts an emoji or a shortcut's text as it is. */
  insert(text: string): Edit {
    const edit = this.apply({ deleteBefore: 0, insert: text });
    this.insertedTo = this.position();
    return edit;
  }

  private isAfterInserted(): boolean {
    return this.insertedTo === this.position();
  }

  /** The run of text before the cursor up to the last space, such as an address for a new shortcut. */
  lastRun(): string {
    if (this.isPrivate()) return '';
    const text = this.before.trimEnd();
    return text.slice(Math.max(text.lastIndexOf(' '), text.lastIndexOf('\n')) + 1);
  }

  /** Corrects the word and adds a space; after a space it adds punctuation. */
  swipeRight(): Edit {
    if (this.isPrivate() || this.isAfterInserted()) return this.apply({ deleteBefore: 0, insert: ' ' });
    if (this.unfinished().length > 0) return this.commit(' ');
    // Only the one space after a word or mark makes room for a mark; more spaces and line ends stay.
    if (!this.hasCharacters && /\S $/.test(this.before)) return this.punctuate(this.before.slice(0, -1));
    return this.apply({ deleteBefore: 0, insert: ' ' });
  }

  finishWord(): Edit {
    const edit = this.unfinished().length > 0 && !this.isPrivate() ? this.commit('') : NO_EDIT;
    this.countWritten();
    return edit;
  }

  /** Shows the next (1) or the previous (-1) option up to the last one; an unfinished word becomes the best one (1) or stays as typed (-1). */
  cycle(direction: 1 | -1): Edit {
    if (this.isPrivate()) return NO_EDIT;
    if (this.mark !== null) return this.writeMark(this.mark, this.mark + direction);
    const word = this.wordAtCursor();
    if (word !== null) return this.choose(word, word.choice.index + direction);
    const typed = this.unfinished();
    if (typed.length === 0) return NO_EDIT;
    return direction === 1 ? this.commit(' ') : this.pick(this.options().words.lastIndexOf(typed));
  }

  /** True when the option with this number is the finished word in the text. */
  isWritten(index: number): boolean {
    return this.finished()?.index === index;
  }

  /** Moves a finished word that stayed as typed into or out of the dictionary. */
  teach(): DictionaryChange | null {
    const word = this.ownAtCursor();
    return word === null ? null : this.toggle(word);
  }

  /** Moves a finished word that stayed as typed into the dictionary; one that is there stays. Without the words of the language every word would look new. */
  addWritten(): DictionaryChange | null {
    if (!this.knowsWords()) return null;
    const word = this.ownAtCursor();
    return word === null || this.isTaught(word.choice.typed) ? null : this.toggle(word);
  }

  /** The finished word before the cursor if it stayed as typed. */
  private ownAtCursor(): Written | null {
    const word = this.mark === null ? this.wordAtCursor() : null;
    if (word === null || this.hasCharacters) return null;
    const { words, index, typed } = word.choice;
    const isOwn = words[index] === typed || (lower(words[index], this.language) === lower(typed, this.language) && this.isTaught(typed));
    return isOwn ? word : null;
  }

  /** The finished word that the bar shows and swipes up and down change, or null. */
  finished(): Choice | null {
    return this.mark === null ? this.wordAtCursor()?.choice ?? null : null;
  }

  /** The finished word before the cursor when only spaces and marks follow it. */
  private wordAtCursor(): Written | null {
    const word = this.written[this.written.length - 1];
    if (word === undefined || word.end - chosenWord(word.choice).length < this.origin) return null;
    const tail = this.textAfter(word);
    return isBetween(tail) && !hasWord(tail) ? word : null;
  }

  private textAfter({ end }: Written): string {
    return this.before.slice(end - this.origin);
  }

  private position(): number {
    return this.origin + this.before.length;
  }

  private toggle({ id, choice }: Written): DictionaryChange | null {
    const { typed, best, isAutoCapital } = choice;
    const taught = this.spellOwn(typed);
    if (taught !== null) {
      this.forget(taught);
      // This use of the word is not counted, so that it is learned only after two more.
      this.kept.add(id);
      return { word: taught, isAdded: false };
    }
    if (!this.needsTeaching(typed, best) || !this.learn(typed, isAutoCapital)) return null;
    return { word: this.learnedWords()[0], isAdded: true };
  }

  backspace(): Edit {
    // Only a syllable that is being written comes apart.
    const last = this.before.slice(-1);
    const isWriting = LANGUAGES[this.language].composes === 'hangul' && this.writing > 0 && isOtherLetter(last);
    this.letters.pop();
    if (isWriting) {
      const left = withoutLastJamo(last);
      const edit = this.apply({ deleteBefore: 1, insert: left });
      this.writing = left.length;
      return edit;
    }
    return this.apply({ deleteBefore: Math.max(1, lastGrapheme(this.before).length), insert: '' });
  }

  deleteWord(): Edit {
    this.letters = [];
    const text = this.before.trimEnd();
    const spaces = this.before.length - text.length;
    let length = this.deletable(text);
    if (length === 0) while (length < text.length && CLOSING.includes(text.charAt(text.length - 1 - length))) length++;
    if (length === 0) length = lastGrapheme(text).length;
    const edit = this.apply({ deleteBefore: Math.max(1, spaces + length), insert: '' });
    this.autoCapital = false;
    return edit;
  }

  /** The letters of the last word; without spaces between words only the last letter with its marks. */
  private deletable(text: string): number {
    if (LANGUAGES[this.language].joinsWords) return (text.match(LETTER_WITH_MARKS) ?? [''])[0].length;
    return this.unfinished().length || lastWord(text).length;
  }

  /** Takes back the last edit; the text before the cursor must not have changed since. */
  undo(): Edit {
    const undo = this.undos.pop();
    if (undo === undefined) return NO_EDIT;
    this.letters = [];
    this.change(undo.edit);
    this.recall(undo.known);
    return undo.edit;
  }

  private recall({ written, mark, writing, insertedTo, autoCapital }: Knowledge): void {
    this.written = written;
    this.mark = mark;
    this.writing = writing;
    this.insertedTo = insertedTo;
    this.autoCapital = autoCapital;
  }

  /** Tells the session that the app went to a new line. */
  newLine(): void {
    this.change({ deleteBefore: 0, insert: '\n' });
    this.undos = [];
  }

  /** Writes one of the options instead of the current one or the unfinished word. */
  pick(index: number): Edit {
    if (this.hasUnconverted()) return this.pickCharacters(index);
    if (this.mark !== null) return this.writeMark(this.mark, index);
    const word = this.wordAtCursor();
    if (word !== null) return this.choose(word, index);
    const { words, index: best } = this.options();
    if (words[index] === undefined) return NO_EDIT;
    return this.write({ words, index, typed: lastWord(this.before), best: words[best], isAutoCapital: this.autoCapital }, ' ', words[index]);
  }

  /** Finishes the unfinished word with a choice; meant is as in finish. */
  private write(choice: Choice, ending: string, meant: string | null): Edit {
    return this.finish(choice, choice.typed, ending, meant);
  }

  /** Puts the chosen word in the place of the letters before the cursor and reports it; meant has the letters that the touches were for, or null when they are unknown. */
  private finish(choice: Choice, letters: string, ending: string, meant: string | null): Edit {
    this.memory.committed({ corrected: meant !== choice.typed, touches: meant === null ? [] : this.touchesOf(meant) });
    const previous = this.wordBefore(letters);
    const edit = this.apply(replacement(letters, chosenWord(choice) + ending));
    // A word that stays as typed changes no text, but it is finished.
    this.writing = 0;
    this.lastId++;
    this.written = [...this.written.slice(1 - MOST_WRITTEN), { id: this.lastId, choice, previous, end: this.position() - ending.length, isOpen: true }];
    return edit;
  }

  /** Words that may come next, best first, or none while the bar has something else to say about the last word. */
  nextWords(): string[] {
    if (!this.habits.suggestsNext || !this.knowsWords() || this.hasCharacters || this.mark !== null || /\S$/.test(this.before)) return [];
    const word = this.wordAtCursor();
    const previous = this.wordBefore('');
    if (previous === null || (word !== null && !this.isSettled(word.choice))) return [];
    return this.book.nextWords(previous.normalize('NFC')).map((next) => this.withCapitals(next));
  }

  /** Writes a word and a space if it is still one of the next words. */
  writeNext(word: string): Edit {
    if (!this.nextWords().includes(word)) return NO_EDIT;
    const isAutoCapital = this.shift === 'auto' && this.isUpper();
    if (this.shift !== 'lock') this.shift = 'auto';
    this.letters = [];
    return this.finish({ words: [word], index: 0, typed: word, best: word, isAutoCapital }, '', ' ', word);
  }

  private withCapitals(word: string): string {
    if (this.isLocked()) return upper(word, this.language);
    return this.isUpper() ? capitalize(word, this.language) : word;
  }

  /** True for a known word that stands in the text as it was typed. */
  private isSettled(choice: Choice): boolean {
    const [written, typed] = [chosenWord(choice), choice.typed].map((word) => lower(word, this.language));
    return written === typed && !this.needsTeaching(choice.typed, choice.best);
  }

  /** Characters for only the first letters leave the other letters as pinyin. */
  private pickCharacters(index: number): Edit {
    const typed = this.unfinished();
    const all = this.conversions(typed);
    const picked = all[index];
    if (index > all.length) return NO_EDIT;
    if (picked !== undefined && picked.used < typed.length) {
      this.letters = this.letters.slice(picked.used);
      const rest = typed.slice(picked.used).replace(/^['ˊˇˋ˙]/, '');
      const edit = this.apply(replacement(typed, picked.text + rest));
      this.writing = rest.length;
      return edit;
    }
    const { words, index: best } = this.wholeWords(all, typed);
    const text = picked === undefined ? typed : picked.text;
    return this.write({ words, index: words.indexOf(text), typed, best: words[best], isAutoCapital: this.autoCapital }, this.gapAfter(text, typed), picked?.isRepaired === true ? null : typed);
  }

  private conversions(typed: string): Conversion[] {
    if (!this.hasCharacters) return [];
    this.syncLetters();
    const found = this.book.convert(this.convertible(typed), this.letters);
    if (!this.writesKana()) return found;
    return [...found, ...[finishedKana(typed), katakana(finishedKana(typed))].map((text) => ({ text, used: typed.length, isRepaired: false }))];
  }

  private convertible(typed: string): string {
    return this.writesKana() ? finishedKana(typed) : lower(typed, this.language);
  }

  /** What all the letters can mean, after the letters themselves. */
  private wholeWords(all: Conversion[], typed: string): Options {
    return ownFirst(typed, all.filter(({ used }) => used === typed.length).map(({ text }) => text));
  }

  /** Characters have no space after them, and Latin letters among them do. */
  private gapAfter(word: string, typed: string): string {
    return !this.hasCharacters || (word === typed && /[a-z]$/i.test(word)) ? ' ' : '';
  }

  /** The words that swipes and taps can write, with the number of the one that is written or would be next. */
  options(): Options {
    if (this.isPrivate()) return NO_OPTIONS;
    if (this.mark !== null) return { words: PUNCTUATION, index: this.mark };
    const word = this.wordAtCursor();
    if (word !== null) return { words: word.choice.words, index: word.choice.index };
    const typed = this.unfinished();
    if (this.hasUnconverted()) return { words: [...this.conversions(typed).map(({ text }) => text), typed], index: 0 };
    return typed.length === 0 ? NO_OPTIONS : this.optionsFor(typed);
  }

  /** Starts the search for the next options in the background. */
  prepare(): void {
    const typed = this.unfinished();
    if (typed.length === 0 || this.mark !== null || this.wordAtCursor() !== null) return;
    if (this.hasUnconverted()) {
      this.syncLetters();
      this.book.prepareConversion(this.convertible(typed), this.letters);
    } else if (this.isRanked(typed) && !this.isRankedNow(typed, this.previousWord(typed))) {
      this.syncLetters();
      this.book.prepareRank(this.letters, this.previousWord(typed));
    }
  }

  /** False while a search runs; asking for the options then waits for it. */
  isPrepared(): boolean {
    return this.book.isReady();
  }

  private startsSentence(): boolean {
    if (!this.rules.capitalize || !this.habits.capitalizes || this.isLost || !LANGUAGES[this.language].capitalizes) return false;
    const before = this.before.replace(/[¿¡]+$/, '');
    const text = before.trimEnd();
    if (text.length === 0 || before.endsWith('\n')) return true;
    return text.length < before.length && '.!?'.includes(text.charAt(text.length - 1));
  }

  private commit(ending: string): Edit {
    if (this.hasUnconverted()) return this.commitCharacters(ending);
    // A word that lost only its space was counted before.
    if (this.wordAtCursor() !== null) return ending === '' ? NO_EDIT : this.apply({ deleteBefore: 0, insert: ending });
    const typed = lastWord(this.before);
    const options = this.optionsFor(typed);
    const best = chosenWord(options);
    return this.write({ ...options, typed, best, isAutoCapital: this.autoCapital }, ending, best);
  }

  private commitCharacters(ending: string): Edit {
    const typed = this.unfinished();
    const all = this.conversions(typed);
    const options = this.wholeWords(all, typed);
    const best = chosenWord(options);
    const isRepaired = all.length > 0 && all[0].isRepaired;
    const end = ending === ' ' ? this.gapAfter(best, typed) : ending;
    return this.write({ ...options, typed, best, isAutoCapital: this.autoCapital }, end, isRepaired ? null : typed);
  }

  /** The touches of a word when each of them stands for one of its letters. */
  private touchesOf(word: string): Commit['touches'] {
    const letters = lower(word, this.language).split('');
    if (letters.length !== this.letters.length) return [];
    return this.letters.flatMap(({ touched }, i) => (touched === undefined ? [] : [{ letter: letters[i], touched }]));
  }

  private punctuate(text: string): Edit {
    const current = PUNCTUATION.indexOf(text.charAt(text.length - 1));
    if (current >= 0) return this.writeMark(current, current + 1);
    const edit = this.apply({ deleteBefore: 1, insert: `${PUNCTUATION[0]} ` });
    this.mark = 0;
    return edit;
  }

  /** Puts the mark with this number, counted around the ends, in the place of the current one. */
  private writeMark(current: number, option: number): Edit {
    const next = (option + PUNCTUATION.length) % PUNCTUATION.length;
    const edit = this.apply(replacement(`${PUNCTUATION[current]} `, `${PUNCTUATION[next]} `));
    this.mark = next;
    return edit;
  }

  /** Writes the option with this number in the place of the word; marks after it stay. */
  private choose(word: Written, option: number): Edit {
    const { id, choice } = word;
    const { words, index, typed } = choice;
    if (option === index || words[option] === undefined) return NO_EDIT;
    this.uncountPair(id);
    // A word that was counted as kept and is replaced now was not kept.
    if (this.kept.delete(id)) this.uncount(typed);
    const others = this.written.slice(0, -1);
    // Undo brings the word back, and then it counts again.
    this.written = [...others, { ...word, isOpen: true }];
    const old = this.textAfter(word);
    const isPlain = old === '' || old === this.gapAfter(words[index], typed);
    const tail = isPlain ? this.gapAfter(words[option], typed) : old;
    const edit = this.apply(replacement(words[index] + old, words[option] + tail));
    this.written = [...others, { ...word, choice: { ...choice, index: option }, end: this.position() - tail.length, isOpen: true }];
    return edit;
  }

  /** True for a word that the keyboard does not know or would replace. */
  private needsTeaching(word: string, best: string): boolean {
    return !this.isKnown(word) || lower(best, this.language) !== lower(word, this.language);
  }

  /** Counts the words that are finished; a word that a later swipe changes is counted again only if it was not kept yet. */
  private countWritten(): void {
    this.countUses();
    this.written.filter(({ isOpen }) => isOpen).forEach((word) => this.countPair(word));
    this.written = this.written.map((word) => (word.isOpen ? { ...word, isOpen: false } : word));
  }

  /** Counts the finished words that were kept; a later swipe can still take the last one back. */
  countUses(): void {
    this.written.filter(({ isOpen }) => isOpen).forEach(({ id, choice }) => this.count(id, choice));
  }

  /** A word that is kept as typed often enough is learned. */
  private count(id: number, choice: Choice): void {
    const word = chosenWord(choice);
    if (!this.isLearning() || word !== choice.typed || this.kept.has(id) || !this.isCounted(word, choice.best)) return;
    this.kept.add(id);
    const uses = this.usesOf(word) + 1;
    this.setUses(word, uses);
    if (uses >= USES_BEFORE_LEARNING && this.learn(word, choice.isAutoCapital)) this.learnedByUse.add(this.learnedWords()[0]);
  }

  /** True for a word that its uses can teach; one with digits may be a secret. */
  private isCounted(word: string, best: string): boolean {
    return !word.split('').some(isDigit) && this.needsTeaching(word, best) && !this.isAccentChoice(word, best);
  }

  /** Takes back one use, and the learning that needed it. */
  private uncount(word: string): void {
    const uses = Math.max(0, this.usesOf(word) - 1);
    const own = this.spellOwn(word);
    if (own !== null && this.learnedByUse.has(own) && uses < USES_BEFORE_LEARNING) this.forget(own);
    this.setUses(word, uses);
  }

  /** Counts a word with the one before it; numbers may be secrets and stay out. */
  private countPair({ id, choice, previous }: Written): void {
    const pair = `${previous} ${lower(chosenWord(choice), this.language)}`.normalize('NFC');
    const isLearned = this.habits.suggestsNext && this.habits.learnsWords && this.knowsWords() && !this.hasCharacters;
    if (!isLearned || previous === null || id <= this.lastUnpaired || this.paired.has(id) || pair.split('').some(isDigit)) return;
    const hash = hashOf(pair);
    this.paired.set(id, hash);
    this.pairs = withPair(this.pairs, hash);
    this.tellPairs([hash]);
  }

  /** True when only accents differ and they have no keys: "esta" and "está" are both right, each in its place. */
  private isAccentChoice(word: string, best: string): boolean {
    return LANGUAGES[this.language].extras !== '' && withoutAccents(word) === withoutAccents(best);
  }

  private usesOf(word: string): number {
    return timesOf(this.uses, hashOf(useKey(word)));
  }

  private setUses(word: string, uses: number): void {
    this.uses = withTimes(this.uses, hashOf(useKey(word)), uses);
  }

  /** The words learned from the user, newest first. */
  learnedWords(): string[] {
    return [...this.learned].reverse();
  }

  forget(word: string): void {
    this.learned.delete(word);
    this.setUses(word, 0);
    this.book.forget(word);
    this.ready = null;
    this.memory.learned([...this.learned]);
  }

  private learn(word: string, isAutoCapital: boolean): boolean {
    if (this.isPrivate() || word.split('').some(isDigit) || this.isTaught(word)) return false;
    // In a word in capitals the first one was meant too.
    const hasOwnCapital = !isAutoCapital || isInCapitals(word, this.language);
    this.add((hasOwnCapital ? word : lower(word.charAt(0), this.language) + word.slice(1)).normalize('NFC'));
    return true;
  }

  /** Adds a word to the user's dictionary exactly as it is written; it replaces the same word with other capitals. */
  add(word: string): void {
    const taught = this.book.spellOwn(word);
    // The engine comes first, because every start fails with a stored word that it refuses.
    this.book.learn([word]);
    if (taught !== null) {
      this.learned.delete(taught);
      if (taught !== word) this.book.forget(taught);
    }
    this.learned.add(word);
    this.learnedByUse.delete(word);
    this.ready = null;
    this.memory.learned([...this.learned]);
  }

  private openBook(language: Language, hasWords: boolean): WordBook {
    const tables = hasWords ? this.tables(language) : { dictionary: null, pairs: null, characters: null };
    const book = new WordBook(this.engine, tables, language, letterLayout(language, this.shape));
    try {
      book.learn([...this.learned]);
      book.learnPairs(this.pairs);
    } catch (error) {
      book.close();
      throw error;
    }
    return book;
  }

  private tables(language: Language): WordTables {
    const { dictionary, pairs, converts } = LANGUAGES[language];
    return {
      dictionary: dictionary === null ? null : this.library.dictionary(dictionary),
      pairs: pairs === null ? null : this.library.pairs(pairs),
      characters: converts === null ? null : this.library.characters(language),
    };
  }

  private forgetPositions(): void {
    this.letters = this.letters.map(({ letter }) => ({ letter, point: null }));
    this.ready = null;
  }

  private isTaught(word: string): boolean {
    return this.spellOwn(word) !== null;
  }

  /** The user's spelling of a word; own words are kept with whole letters. */
  private spellOwn(word: string): string | null {
    return this.book.spellOwn(word.normalize('NFC'));
  }

  private isKnown(word: string): boolean {
    return (this.spellKnown(word) ?? this.spellCut(word)) !== null;
  }

  private spellKnown(word: string): string | null {
    const learned = this.spellOwn(word);
    return learned === null ? this.book.spell(word.normalize('NFC'), LANGUAGES[this.language].joinsNouns) : learned;
  }

  /** A known word with an apostrophe at its end, as in "un po'" or "the dogs' food". */
  private spellCut(word: string): string | null {
    const known = word.endsWith("'") && word.length > 2 ? this.spellKnown(word.slice(0, -1)) : null;
    if (known === null) return null;
    // The more frequent word was meant: "can't" for "cant'", but "dogs'" and not "dog's".
    const moved = `${known.slice(0, -1)}'${known.slice(-1)}`;
    return this.book.frequency(moved) > this.book.frequency(known) ? null : `${known}'`;
  }

  private optionsFor(typed: string): Options {
    const previous = this.previousWord(typed);
    if (this.ready === null || !this.isRankedNow(typed, previous)) this.ready = { word: typed, previous, options: this.rank(typed, previous) };
    return this.ready.options;
  }

  private isRankedNow(typed: string, previous: string | null): boolean {
    return this.ready?.word === typed && this.ready.previous === previous;
  }

  private isRanked(typed: string): boolean {
    return this.isCorrecting() && !typed.split('').some(isDigit);
  }

  /** The word that helps to correct the one that is typed now, as in wordBefore. */
  private previousWord(typed: string): string | null {
    return this.habits.readsPrevious ? this.wordBefore(typed) : null;
  }

  /** The word before the one that is typed now, the start of a sentence, or null when neither is known. */
  private wordBefore(typed: string): string | null {
    if (this.isLost) return null;
    const all = this.before.slice(0, this.before.length - typed.length);
    const text = all.trimEnd();
    if (text.length === 0 || all.slice(text.length).includes('\n') || '.!?¿¡'.includes(text.charAt(text.length - 1))) return SENTENCE_START;
    const word = lower(lastWord(text.replace(/[,;:]$/, '')), this.language);
    return word.length === 0 ? null : word;
  }

  private rank(typed: string, previous: string | null): Options {
    if (!this.isRanked(typed)) return ownFirst(typed, []);
    this.syncLetters();
    const { found, margin } = this.candidatesAfter(previous);
    const words = found.slice(0, MOST_OPTIONS).map(({ word }) => (LANGUAGES[this.language].joinsNouns ? this.joinNouns(word) : word));
    const known = this.spellKnown(typed) ?? this.spellCut(typed);
    if (known !== null && !this.isReplaceable(found, known, margin)) words.unshift(known);
    const cased = words.map((word) => matchCase(typed, word, this.language));
    // A word whose accents are separate characters looks the same as its spelling in the list, so it stays.
    return ownFirst(typed, cased.map((word) => (word === typed.normalize('NFC') ? typed : word)));
  }

  /** The words that fit the touches, best first, and how much better one must be to replace a real word. */
  private candidatesAfter(previous: string | null): { found: Candidate[]; margin: number } {
    const { found, knowsPrevious } = this.book.rank(this.letters, previous);
    return { found, margin: knowsPrevious ? CONTEXT_MARGIN : TOUCH_MARGIN };
  }

  /** German writes two nouns as one word: "Haus Tür" is "Haustür". */
  private joinNouns(words: string): string {
    const parts = words.split(' ');
    const areNouns = parts.length === 2 && parts.every((part) => part.charAt(0) !== part.charAt(0).toLowerCase());
    return areNouns ? parts[0] + parts[1].toLowerCase() : words;
  }

  /** A word that the user taught is never replaced. */
  private isReplaceable(found: Candidate[], known: string, margin: number): boolean {
    return !this.isTaught(known) && (this.isBetterVariant(found, known) || this.isMistouched(found, known, margin));
  }

  /** True for pairs such as "wont" and "won't", or "Strasse" and "Straße", where the rarer one is a shortcut. */
  private isBetterVariant(found: Candidate[], known: string): boolean {
    const typed = found.find((candidate) => candidate.word === known);
    if (typed === undefined || found[0] === typed) return false;
    // Without a key for an accent, plain letters do not say that the plain word was meant.
    const isPlainForced = found[0].word.includes('ß') || LANGUAGES[this.language].extras !== '';
    const margin = isPlainForced ? 0 : VARIANT_MARGIN;
    return found[0].cost <= VARIANT_COST && found[0].score + margin < typed.score;
  }

  /** True when a real word was hit by accident: the touches fit another word clearly better, as in "fore" for "ford". */
  private isMistouched(found: Candidate[], known: string, margin: number): boolean {
    const isListed = this.book.frequency(known) > NEVER_SUGGESTED;
    if (!isListed || found.length === 0 || found[0].word === known) return false;
    const typed = found.find((candidate) => candidate.word === known);
    return typed === undefined || found[0].score + margin < typed.score;
  }

  /** Drops touch positions that no longer belong to the word before the cursor. */
  private syncLetters(): void {
    const word = lower(this.unfinished(), this.language).normalize('NFC');
    if (this.letters.map((typed) => typed.letter).join('') === word) return;
    this.letters = word.split('').map((letter) => ({ letter, point: null }));
  }

  private apply(edit: Edit): Edit {
    const removed = this.before.slice(Math.max(0, this.before.length - edit.deleteBefore));
    const { written, mark, writing, insertedTo, autoCapital } = this;
    const back: Edit = { deleteBefore: edit.insert.length, insert: removed, removed: edit.insert };
    this.undos = [...this.undos.slice(1 - MOST_UNDO), { edit: back, known: { written, mark, writing, insertedTo, autoCapital } }];
    this.change(edit);
    return { ...edit, removed };
  }

  private change(edit: Edit): void {
    const kept = this.before.slice(0, Math.max(0, this.before.length - edit.deleteBefore));
    const text = kept + edit.insert;
    this.isWhole = this.isWhole && text.length < CONTEXT_LENGTH;
    const joins = !this.hasCharacters && isWordCharacter(edit.insert.charAt(0));
    this.written = untouched(this.written, this.origin + kept.length, joins);
    this.insertedTo = upTo(this.insertedTo, this.origin + kept.length);
    const isKnown = edit.insert.length === 0 && edit.deleteBefore <= this.before.length;
    this.gone = isKnown ? this.before.slice(kept.length) + this.gone : '';
    this.mark = null;
    this.before = contextOf(text);
    this.origin += text.length - this.before.length;
    this.writing = edit.insert.length > 0 ? 0 : Math.max(0, this.writing - edit.deleteBefore);
    // The keyboard may close before the next word is finished.
    if (edit.insert.length > 0) this.countWritten();
  }
}
