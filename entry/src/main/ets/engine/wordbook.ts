import { lower } from './casing';
import type { Language } from './languages';
import type { Layout, Point } from './layout';
import { centerOf } from './layout';
import type { OwnPair } from './ownPairs';

/** The Rust engine as the phones and the WebAssembly build offer it; core/src/engine.rs has the questions and tables. */
export interface NativeEngine {
  open(dictionary: ArrayBuffer, keys: string): number;
  attach(number: number, table: number, file: ArrayBuffer): void;
  close(number: number): void;
  ask(number: number, question: number, text: string): string;
}

/** The files of a language; null for one that it does not have. */
export interface WordTables {
  dictionary: ArrayBuffer | null;
  pairs: ArrayBuffer | null;
  characters: ArrayBuffer | null;
}

/** A typed letter; point is null when only the text is known. */
export interface TypedLetter {
  letter: string;
  point: Point | null;
  /** Where the finger really was, before the keyboard corrected the person's aim. */
  touched?: Point;
}

export interface Candidate {
  word: string;
  /** Sum of edit and distance costs; 0 is exactly what was typed. */
  cost: number;
  /** cost plus the rarity penalty; lower is better. */
  score: number;
}

/** Characters for the first `used` typed letters. */
export interface Conversion {
  text: string;
  used: number;
  /** The typed letters stood for nothing and other ones were read. */
  isRepaired: boolean;
}

/** Candidates, and whether the previous word helped to order them. */
export interface Ranking {
  found: Candidate[];
  knowsPrevious: boolean;
}

/** Stands for the word before the first one of a sentence. */
export const SENTENCE_START = '^';

const PAIRS = 0;
const CHARACTERS = 1;

const SPELL = 0;
const SPELL_COMPOUND = 1;
const NEXT_LETTERS = 2;
const SUGGEST = 3;
const FREQUENCY = 4;
const RANK = 5;
const CONVERT = 6;
const SPELL_OWN = 7;
const LEARN = 8;
const FORGET = 9;
const MOVE_KEYS = 10;
const PREPARE = 11;
const IS_READY = 12;
const NEXT_WORDS = 13;
const LEARN_PAIRS = 14;

/** A dictionary file with one node, the root of no words. */
const NO_WORDS = new Uint32Array([0x4b434c46, 1, 0, 0, 1, 1, 0]).buffer;

function linesOf(answer: string): string[] {
  return answer.split('\n').filter((line) => line.length > 0);
}

function keysOf(layout: Layout): string {
  const letters = layout.keys.filter((key) => key.kind === 'letter');
  return letters.map((key) => `${key.label},${centerOf(key).x},${centerOf(key).y}`).join(' ');
}

function tapsOf(letters: TypedLetter[]): string {
  return letters.map(({ letter, point }) => (point === null ? letter : `${letter},${point.x},${point.y}`)).join(' ');
}

function candidateOf(line: string): Candidate {
  const [word, cost, score] = line.split('\t');
  return { word, cost: Number(cost), score: Number(score) };
}

function rankText(letters: TypedLetter[], previous: string | null): string {
  return `${previous === null ? '' : previous}\t${tapsOf(letters)}`;
}

/** The words of one language and those of the user, on one letter layout. */
export class WordBook {
  private readonly engine: NativeEngine;
  private readonly number: number;
  private readonly language: Language;

  constructor(engine: NativeEngine, { dictionary, pairs, characters }: WordTables, language: Language, layout: Layout) {
    this.engine = engine;
    this.language = language;
    this.number = engine.open(dictionary === null ? NO_WORDS : dictionary, keysOf(layout));
    try {
      if (characters !== null) engine.attach(this.number, CHARACTERS, characters);
    } catch (error) {
      this.close();
      throw error;
    }
    if (pairs !== null) this.attachPairs(pairs);
  }

  private attachPairs(pairs: ArrayBuffer): void {
    try {
      this.engine.attach(this.number, PAIRS, pairs);
    } catch {
      // The words are still corrected without a usable file of pairs, each one alone.
    }
  }

  close(): void {
    this.engine.close(this.number);
  }

  setLayout(layout: Layout): void {
    this.ask(MOVE_KEYS, keysOf(layout));
  }

  /** Makes words the user's own, exactly as they are written. */
  learn(words: string[]): void {
    this.ask(LEARN, words.map((word) => this.ownLine(word)).join('\n'));
  }

  forget(word: string): void {
    this.ask(FORGET, this.ownLine(word));
  }

  /** How the user spells a word of their own, or null for another word. */
  spellOwn(word: string): string | null {
    return this.spelling(SPELL_OWN, word);
  }

  /** The normal spelling of a word, or null when the dictionary does not contain it. */
  spell(word: string, compounds: boolean): string | null {
    return this.spelling(compounds ? SPELL_COMPOUND : SPELL, word);
  }

  /** Letters that can follow a prefix, with the frequency of the best word behind each. */
  nextLetters(prefix: string): Map<string, number> {
    const lines = linesOf(this.ask(NEXT_LETTERS, lower(prefix, this.language)));
    return new Map(lines.map((line) => [line.charAt(0), Number(line.slice(2))] as [string, number]));
  }

  /** How common a word is, from 1 to 255, or 0 when it is unknown. */
  frequency(word: string): number {
    return Number(this.ask(FREQUENCY, lower(word, this.language)));
  }

  /** The words of the dictionary that fit the touches, best first. */
  suggest(letters: TypedLetter[]): Candidate[] {
    return linesOf(this.ask(SUGGEST, tapsOf(letters))).map(candidateOf);
  }

  /** The words of the dictionary and the user that fit the touches and the word before them, best first. */
  rank(letters: TypedLetter[], previous: string | null): Ranking {
    const [known, ...lines] = linesOf(this.ask(RANK, rankText(letters, previous)));
    return { found: lines.map(candidateOf), knowsPrevious: known === '1' };
  }

  /** Common words that often follow a word in small letters, or the start of a sentence, best first. */
  nextWords(previous: string): string[] {
    return linesOf(this.ask(NEXT_WORDS, previous));
  }

  /** Sets how often the user wrote these pairs; 0 forgets one. */
  learnPairs(pairs: OwnPair[]): void {
    this.ask(LEARN_PAIRS, pairs.map(([hash, times]) => `${hash} ${times}`).join('\n'));
  }

  /** What typed letters can mean in characters, best first; the touches find a typing error. */
  convert(typed: string, letters: TypedLetter[]): Conversion[] {
    return linesOf(this.ask(CONVERT, `${typed}\t${tapsOf(letters)}`)).map((line) => {
      const [text, used, isRepaired] = line.split('\t');
      return { text, used: Number(used), isRepaired: isRepaired === '1' };
    });
  }

  /** Starts in the background what the same call of rank will ask. */
  prepareRank(letters: TypedLetter[], previous: string | null): void {
    this.ask(PREPARE, `${RANK} ${rankText(letters, previous)}`);
  }

  prepareConversion(typed: string, letters: TypedLetter[]): void {
    this.ask(PREPARE, `${CONVERT} ${typed}\t${tapsOf(letters)}`);
  }

  /** False while a prepared answer is still searched for; asking for it then waits. */
  isReady(): boolean {
    return this.ask(IS_READY, '') === '1';
  }

  private ownLine(word: string): string {
    return `${lower(word, this.language)}\t${word}`;
  }

  private spelling(question: number, word: string): string | null {
    const spelling = this.ask(question, lower(word, this.language));
    return spelling.length === 0 ? null : spelling;
  }

  private ask(question: number, text: string): string {
    return this.engine.ask(this.number, question, text);
  }
}
