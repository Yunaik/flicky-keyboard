import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { centerOf } from '../entry/src/main/ets/engine/layout';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { OwnPair } from '../entry/src/main/ets/engine/ownPairs';
import { timesOf, withTimes } from '../entry/src/main/ets/engine/ownPairs';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { LIBRARY } from './full';
import { native } from './native';

const nothing = (): void => {};
const SENTENCE = 'the people have some good time here'.split(' ');
const YEARS = 3;

/** Types on a keyboard that can move to another day. */
class Diary {
  day = 0;
  saved = '';
  view!: View;
  readonly controller: Controller;
  private clock = 0;
  private timers: (() => void)[] = [];

  constructor(settings: Settings, learned: string[]) {
    const session = new Session(native, LIBRARY, learned, { learned: nothing, committed: (commit) => this.controller.wordFinished(commit) });
    session.start('', TEXT_FIELD);
    this.controller = new Controller(session, {
      edit: nothing, act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, choosePhoto: nothing, fetchWords: nothing, paste: nothing,
      vibrate: nothing, click: nothing, now: () => new Date(2024, 0, 1 + this.day), save: (next) => { this.saved = JSON.stringify(next); },
    }, EN, settings, (run, milliseconds) => {
      if (milliseconds > 0) return nothing;
      this.timers.push(run);
      return () => { this.timers = this.timers.filter((other) => other !== run); };
    }, (view) => { this.view = view; });
    this.controller.setScreen({ width: 390, height: 844, halfFolded: false });
  }

  type(words: string[]): void {
    for (const word of words) [...word, 'space'].forEach((name) => this.tap(name));
  }

  private tap(name: string): void {
    const { layout, boardHeight } = this.view;
    const key = layout.keys.find(({ label, kind }) => label === name || kind === name);
    assert.ok(key, name);
    const { x, y } = centerOf(key);
    this.controller.down(1, (x / layout.columns) * 390, (y / layout.rows) * boardHeight, this.clock += 1000);
    this.controller.up(1);
    const due = this.timers;
    this.timers = [];
    due.forEach((run) => run());
  }

  /** The best of some rounds, because other programs can interrupt one of them. */
  milliseconds(run: () => void): number {
    return Math.min(...Array.from({ length: 15 }, () => {
      const start = performance.now();
      run();
      return performance.now() - start;
    }));
  }
}

test('what the keyboard stores does not grow over the years', () => {
  const diary = new Diary(defaultSettings(), []);
  const sizes: number[] = [];
  for (diary.day = 0; diary.day < YEARS * 365; diary.day++) {
    diary.controller.wordFinished({ corrected: true, touches: [] });
    diary.controller.save();
    sizes.push(diary.saved.length);
  }
  assert.equal(JSON.parse(diary.saved).counts.words, YEARS * 365);
  // Only the digits of the totals may still get longer.
  assert.ok(sizes[sizes.length - 1] - sizes[60] < 20, `${sizes[60]} to ${sizes[sizes.length - 1]} characters`);
});

test('the counts of kept words have a longest length, and the newest ones stay', () => {
  let counts: OwnPair[] = [];
  for (let word = 1; word <= 3000; word++) counts = withTimes(counts, word, 1);
  assert.deepEqual([counts.length, counts[0], counts[999]], [1000, [2001, 1], [3000, 1]]);
  assert.deepEqual([timesOf(withTimes(counts, 3000, 0), 3000), timesOf(withTimes(counts, 3000, 256), 3000)], [0, 255]);
});

test('typing stays as fast with years of statistics and thousands of learned words', (context) => {
  const learned = Array.from({ length: 3000 }, (_, i) => `zq${[...String(i)].map((digit) => 'abcdefghij'[Number(digit)]).join('')}`);
  const days = Array.from({ length: 30 }, (_, i) => ({ day: `2023-12-${String(i + 1).padStart(2, '0')}`, words: 4000 }));
  const counts = { letters: 9e7, words: 2e7, corrected: 5e6, deletedWords: 1e6, shortcuts: 1e5, emoji: 1e6 };
  const [fresh, used] = [new Diary(defaultSettings(), []), new Diary({ ...defaultSettings(), days, counts }, learned)];
  const keys = SENTENCE.join(' ').length + 1;
  const [first, later] = [fresh, used].map((diary) => {
    diary.type(SENTENCE);
    return diary.milliseconds(() => diary.type(SENTENCE)) / keys;
  });
  used.controller.choose('settings', 0);
  assert.equal(used.view.page?.title, 'Settings');
  const opening = used.milliseconds(() => used.controller.choose('words', 0));
  assert.equal(used.view.page?.sections.slice(1).flatMap(({ rows }) => rows).length, learned.length);
  context.diagnostic(`per key: ${first.toFixed(3)} ms new, ${later.toFixed(3)} ms after years; learned words open in ${opening.toFixed(2)} ms`);
  assert.ok(later < first + 1, `${first} ms became ${later} ms`);
  assert.ok(opening < 16, `${opening} ms`);
});
