import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { lower } from '../entry/src/main/ets/engine/casing';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { LANGUAGES } from '../entry/src/main/ets/engine/languages';
import type { Layout } from '../entry/src/main/ets/engine/layout';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import type { FieldRules } from '../entry/src/main/ets/engine/session';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import type { Finger } from './fingers';
import { commonWords, keyOf, random, tapper } from './fingers';
import { LIBRARY } from './full';
import { native } from './native';
import { shapeOf } from './shape';

/** The keys a person taps for a word: letters without a key are typed without their accent. */
function plain(layout: Layout, word: string): string {
  return [...word].map((letter) => (keyOf(layout, letter) === undefined ? letter.normalize('NFD').charAt(0) : letter)).join('');
}

/** Word lists count on a logarithmic scale; this many steps double how often a word is written. */
const FREQUENCY_STEPS = 10;
const SCREEN = { width: 390, height: 780, halfFolded: false };
const nothing = (): void => {};

/** A person who types common words on the whole keyboard and swipes right after each. */
export class Typist {
  /** Ends words with a tap on the space bar and not with a swipe. */
  tapsSpace = false;
  private text = '';
  private view!: View;
  private clock = 0;
  private readonly language: Language;
  private readonly controller: Controller;
  private readonly words: string[];
  /** Running sums of how often each word is written, so that frequent words are typed more often. */
  private readonly shares: number[] = [];
  private readonly next = random(41);
  private readonly tap: ReturnType<typeof tapper>;

  constructor(language: Language, finger: Finger, changes: Partial<Settings>, rules: FieldRules = TEXT_FIELD) {
    this.language = language;
    const book = new WordBook(native, { dictionary: LIBRARY.dictionary(language), pairs: null, characters: null }, language, letterLayout(language, shapeOf(0, true)));
    this.words = commonWords(book, 110, 3);
    let sum = 0;
    for (const word of this.words) this.shares.push(sum += 2 ** (book.frequency(word) / FREQUENCY_STEPS));
    book.close();
    this.tap = tapper(finger, this.next);
    const session = new Session(native, LIBRARY, [], {
      learned: nothing, committed: (commit) => this.controller.wordFinished(commit),
    });
    session.start('', rules);
    this.controller = new Controller(session, {
      edit: ({ deleteBefore, insert }) => { this.text = this.text.slice(0, this.text.length - deleteBefore) + insert; },
      act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, save: nothing,
      now: () => new Date(0), choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, fetchWords: nothing,
    }, EN, { ...defaultSettings(), letters: { [language]: LANGUAGES[language].letters }, learnsWords: false, ...changes }, () => nothing, (view) => { this.view = view; });
    this.controller.setScreen(SCREEN);
  }

  /** Types that many words and returns the share that came out right. */
  shareRight(count: number): number {
    let [typed, right] = [0, 0];
    while (typed < count) {
      const place = this.next() * this.shares[this.shares.length - 1];
      const word = this.words[this.shares.findIndex((sum) => sum >= place)];
      if ([...plain(this.view.layout, word)].some((letter) => keyOf(this.view.layout, letter) === undefined)) continue;
      typed++;
      right += this.type(word) === word ? 1 : 0;
    }
    return right / count;
  }

  /** Types sentences and returns the share of their words that came out right. */
  shareOfSentences(sentences: string[][]): number {
    let [typed, right] = [0, 0];
    for (const words of sentences) {
      for (const word of words.filter((letters) => [...plain(this.view.layout, letters)].every((letter) => keyOf(this.view.layout, letter) !== undefined))) {
        typed++;
        right += this.type(word) === word ? 1 : 0;
      }
      this.newLine();
    }
    return right / typed;
  }

  /** Types letters on a new line without ending the word and returns what stands there. */
  typeOnly(letters: string): string {
    this.newLine();
    const start = this.text.length;
    this.tapLetters(letters);
    return this.text.slice(start);
  }

  /** Swipes up on backspace for Enter. */
  private newLine(): void {
    this.touch(SCREEN.width - 10, (this.view.boardHeight / this.view.layout.rows) * 2.5, [0, -40]);
  }

  private tapLetters(word: string): void {
    const { layout, boardHeight } = this.view;
    const [unit, row] = [SCREEN.width / layout.columns, boardHeight / layout.rows];
    const [right, bottom] = [layout.columns - 0.01, layout.rows - 0.01];
    for (const letter of word) {
      const key = keyOf(layout, letter);
      if (key === undefined) throw new Error(`no key ${letter}`);
      const { x, y } = this.tap(key);
      this.touch(Math.min(right, Math.max(0, x)) * unit, Math.min(bottom, Math.max(0, y)) * row, [0, 0]);
    }
  }

  private type(word: string): string {
    const { layout, boardHeight } = this.view;
    const [unit, row] = [SCREEN.width / layout.columns, boardHeight / layout.rows];
    const start = this.text.length;
    this.tapLetters(plain(layout, word));
    const space = layout.keys.find((key) => key.kind === 'space');
    if (this.tapsSpace && space !== undefined) {
      const { x, y } = this.tap(space);
      this.touch(x * unit, Math.min(layout.rows - 0.01, y) * row, [0, 0]);
    } else this.touch(SCREEN.width / 2, row * 1.5, [40, 0]);
    this.backToLetters();
    return lower(this.text.slice(start).trim(), this.language);
  }

  /** A tap that lands on 123 shows the symbols, and a person goes back. */
  private backToLetters(): void {
    const { layout, boardHeight } = this.view;
    const key = layout.keys.find(({ kind, label }) => kind === 'layer' && label === 'ABC');
    if (key === undefined) return;
    this.touch((key.x + key.w / 2) * (SCREEN.width / layout.columns), (key.y + 0.5) * (boardHeight / layout.rows), [0, 0]);
  }

  private touch(x: number, y: number, [dx, dy]: [number, number]): void {
    this.clock += 200;
    this.controller.down(1, x, y, this.clock);
    if (dx !== 0 || dy !== 0) this.controller.move(1, x + dx, y + dy);
    this.controller.up(1);
  }
}
