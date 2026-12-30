import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { LANGUAGES } from '../entry/src/main/ets/engine/languages';
import type { Key } from '../entry/src/main/ets/engine/layout';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { textsFor } from '../entry/src/main/ets/engine/texts/all';
import type { NativeEngine } from '../entry/src/main/ets/engine/wordbook';
import type { Demo, Frame, Panel } from '../entry/src/main/ets/app/guide';
import { LIBRARY } from '../tests/full';

const SCREEN = { width: 390, height: 844, halfFolded: false };
const TAP = 110;
const BETWEEN_TAPS = 110;
const STEPS = 8;
const STEP = 45;
const EMOJI_COLUMNS = 8;
const EMOJI_ROWS = 3;
const SHOWN_ROWS = 5;

const nothing = (): void => {};

/** Plays gestures on the real keyboard and writes down what the user would see. */
export class Recorder {
  readonly frames: Frame[] = [];
  view!: View;
  private text: string;
  private time = 0;
  private touched = -1;
  private finger: [number, number] | null = null;
  private timers: { at: number; run: () => void }[] = [];
  private readonly controller: Controller;
  private readonly session: Session;

  constructor(engine: NativeEngine, language: Language, before: string) {
    this.text = before;
    this.session = new Session(engine, LIBRARY, [], { learned: nothing, committed: (commit) => this.controller.wordFinished(commit) });
    this.session.start(before, TEXT_FIELD);
    this.controller = new Controller(this.session, {
      edit: ({ deleteBefore, insert }) => { this.text = this.text.slice(0, this.text.length - deleteBefore) + insert; },
      act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, save: nothing, now: () => new Date('2026-01-01'),
      choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, fetchWords: nothing,
    }, textsFor(language), { ...defaultSettings(), letters: { [language]: LANGUAGES[language].letters } }, (run, milliseconds) => {
      const timer = { at: this.time + milliseconds, run };
      this.timers.push(timer);
      return () => { this.timers = this.timers.filter((other) => other !== timer); };
    }, (view) => { this.view = view; });
    this.controller.setScreen(SCREEN);
    this.wait(0);
  }

  type(keys: string): void {
    for (const key of keys) {
      this.press(key);
      this.wait(TAP);
      this.lift();
      this.wait(BETWEEN_TAPS);
    }
  }

  /** Moves by so many key widths and rows, and rests there before the finger lifts. */
  swipe(name: string, dx: number, dy: number, rest: number): void {
    const [x, y] = this.press(name);
    this.wait(TAP);
    for (let step = 1; step <= STEPS; step++) {
      this.finger = [x + (dx * step) / STEPS, y + (dy * step) / STEPS];
      this.controller.move(1, ...this.pixels(this.finger));
      this.wait(STEP);
    }
    this.wait(rest);
    this.lift();
  }

  hold(name: string, milliseconds: number): void {
    this.press(name);
    this.wait(milliseconds);
    this.lift();
  }

  /** Taps the word above the keys that stands in the text now. */
  tapWord(): void {
    this.touched = this.view.bar.findIndex(({ isChosen }) => isChosen);
    this.keep();
    this.wait(TAP * 2);
    this.controller.tapBar(this.touched);
    this.touched = -1;
    this.keep();
  }

  /** Taps one of the emoji of the panel. */
  pick(index: number): void {
    this.finger = [((index % EMOJI_COLUMNS) + 0.5) * (this.view.layout.columns * 10 / EMOJI_COLUMNS), (Math.floor(index / EMOJI_COLUMNS) + 0.5) * (4 / EMOJI_ROWS)];
    this.wait(TAP);
    this.controller.pickEmoji(this.emoji()[index]);
    this.wait(TAP);
    this.finger = null;
    this.wait(0);
  }

  wait(milliseconds: number): void {
    const end = this.time + milliseconds;
    for (let due = this.due(end); due !== undefined; due = this.due(end)) {
      this.timers = this.timers.filter((timer) => timer !== due);
      this.time = Math.max(this.time, due.at);
      due.run();
      this.keep();
    }
    this.time = end;
    this.keep();
  }

  demo(): Demo {
    return { milliseconds: this.time, frames: this.frames };
  }

  emoji(): string[] {
    if (this.view.emoji === null) throw new Error('the emoji are not open');
    return this.view.emoji.recent.slice(0, EMOJI_COLUMNS * EMOJI_ROWS);
  }

  close(): void {
    this.controller.close();
    this.session.close();
  }

  private due(end: number): { at: number; run: () => void } | undefined {
    return this.timers.find(({ at }) => at <= end);
  }

  private press(name: string): [number, number] {
    const key = this.view.layout.keys.find(({ label, kind }: Key) => label === name || kind === name);
    if (key === undefined) throw new Error(`no key ${name}`);
    this.finger = [key.x + key.w / 2, key.y + 0.5];
    this.controller.down(1, ...this.pixels(this.finger), this.time);
    this.keep();
    return this.finger;
  }

  private lift(): void {
    this.controller.up(1);
    this.finger = null;
    this.keep();
  }

  private pixels([x, y]: [number, number]): [number, number] {
    const { layout, boardHeight } = this.view;
    return [(x * SCREEN.width) / layout.columns, (y * boardHeight) / layout.rows];
  }

  private panel(): Panel | null {
    const { page, emoji } = this.view;
    if (emoji !== null) return { title: '', rows: [], emoji: this.emoji() };
    if (page === null) return null;
    const rows = page.sections.flatMap((section) => section.rows).slice(0, SHOWN_ROWS);
    return { title: page.title, rows: rows.map(({ title, value }) => ({ title, value })), emoji: [] };
  }

  private isUpper(): boolean {
    const { faces, layout } = this.view;
    const letter = layout.keys.findIndex(({ kind }) => kind === 'letter');
    return faces[letter] !== undefined && faces[letter].label !== layout.keys[letter].label;
  }

  private seen(): Frame {
    const { options, notice } = this.view;
    const [x, y] = this.finger === null ? [-1, -1] : this.finger;
    const places = options.words.length > 0 && notice === '' ? this.view.bar : [];
    const [words, chosen] = [places.map(({ label }) => label), places.findIndex(({ isChosen }) => isChosen)];
    return { at: this.time, text: this.text, x, y, words, chosen, touched: this.touched, notice, isUpper: this.isUpper(), panel: this.panel() };
  }

  private keep(): void {
    const frame = this.seen();
    const last = this.frames[this.frames.length - 1];
    if (last?.at === frame.at) this.frames.pop();
    // A resting finger needs both ends of its rest, because it slides between two frames.
    else if (this.finger === null && JSON.stringify({ ...last, at: frame.at }) === JSON.stringify(frame)) return;
    this.frames.push(frame);
  }
}
