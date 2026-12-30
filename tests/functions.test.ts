import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check } from '../demos/check';
import type { Demo, Expectation, Step } from '../demos/functions';
import { DEMOS } from '../demos/functions';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import type { Direction } from '../entry/src/main/ets/engine/gesture';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import type { Page } from '../entry/src/main/ets/engine/page';
import { CHOOSE_TAB } from '../entry/src/main/ets/engine/page';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { EditAction, Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { movedCursor } from '../playground/cursor';
import { sweepTime } from '../scripts/browser-phone';
import { LIBRARY } from './full';
import { native } from './native';

const PHONE: [number, number] = [390, 560];
const CURSOR_STEP = 9;
const SWIPES: Record<Direction, [number, number]> = { left: [-40, 0], right: [40, 0], up: [0, -40], down: [0, 40] };
/** How far a blind tap leans from the wrong key toward the right one. */
const LEAN = 0.4;

function linesOf({ page }: View): string[] {
  return page === null ? [] : page.sections.flatMap(({ rows }) => rows).map(({ title, value }) => (value.length > 0 ? `${title}: ${value}` : title));
}

/** A phone with one text field, a clipboard and a clock. */
class Phone {
  text = '';
  private cursor: [number, number] = [0, 0];
  private clipboard: string;
  private calls: string[] = [];
  private saved: Settings = defaultSettings();
  private view!: View;
  private isPlain = false;
  private aim: [number, number] = [0, 0];
  private clock = 0;
  private timers: { at: number; run: () => void }[] = [];
  private readonly size: [number, number];
  private readonly session: Session;
  private readonly controller: Controller;

  constructor({ screen = PHONE, clipboard = '', settings }: Demo) {
    this.saved = { ...this.saved, ...settings };
    this.size = screen;
    this.clipboard = clipboard;
    this.session = new Session(native, LIBRARY, [], {
      learned: () => {}, committed: (commit) => this.controller.wordFinished(commit),
    });
    this.session.start('', TEXT_FIELD);
    this.controller = new Controller(this.session, {
      edit: ({ deleteBefore, insert }) => this.replace(deleteBefore, insert),
      act: (action) => this.act(action),
      moveCursor: (steps) => {
        const at = movedCursor(this.text, ...this.cursor, steps);
        this.cursor = [at, at];
      },
      enter: () => this.replace(0, '\n'),
      hide: () => { this.calls.push('hide'); },
      switchKeyboard: () => { this.calls.push('switch'); },
      save: (settings) => { this.saved = settings; },
      now: () => new Date(2026, 11, 28, 14, 5),
      fetchWords: () => {},
      choosePhoto: () => this.controller.photoChosen('photo.jpg'),
      paste: () => this.controller.pasted(this.clipboard, !this.isPlain),
      vibrate: () => {},
      click: () => {},
    }, EN, this.saved, (run, milliseconds) => this.later(run, milliseconds), (view) => { this.view = view; });
    this.fold(false);
  }

  run(step: Step): void {
    switch (step.do) {
      case 'type':
        [...step.keys].forEach((key) => this.tap(this.aimed(this.place(key, 0))));
        return;
      case 'tap':
        this.tap(this.place(step.key, step.nth ?? 0));
        return;
      case 'edge':
        this.tap(this.edge(step.key));
        return;
      case 'swipe':
        this.drag([this.place(step.key, 0)], SWIPES[step.to]);
        return;
      case 'hold':
        this.hold(step);
        return;
      case 'blind':
        [...step.hit].forEach((key, i) => this.tap(this.between(this.place(key, 0), this.place(step.meant[i], 0))));
        return;
      case 'aim':
        this.aim = [step.x, step.y];
        return;
      case 'bar':
        this.controller.tapBar(step.nth);
        this.settle();
        return;
      case 'choose':
        this.choose(step.row, step.option);
        return;
      case 'emoji':
        this.pickEmoji(step.pick);
        return;
      case 'sweep':
        this.sweep(step.key, step.words, 0);
        return;
      case 'raise':
        this.raise(step.key);
        return;
      case 'pair':
        this.drag([[this.size[0] / 3, this.view.boardHeight / 2], [this.size[0] / 2, this.view.boardHeight / 2]], SWIPES[step.to]);
        return;
      case 'fold':
        this.fold(step.half);
        return;
      case 'dark':
        this.controller.setSystemDark(step.on);
        return;
      case 'field':
        this.isPlain = step.kind === 'password';
        this.session.start('', step.kind === 'text' ? TEXT_FIELD : PLAIN_FIELD);
        this.controller.open(step.kind === 'number' ? 'symbols' : 'letters');
        return;
      case 'expect':
        this.check(step.that);
    }
  }

  private check(that: Expectation): void {
    const { notice, options, layout, faces, search } = this.view;
    const keys = layout.keys.map(({ kind, label }, i) => ({ kind, label, face: faces[i].label }));
    check({ text: this.text, bar: `${search?.text ?? ''} ${notice} ${options.words.join(' ')}`, keys, lines: linesOf(this.view), calls: this.calls, saved: this.saved }, that);
  }

  /** A row or a theme, on whichever tab of the open page it is. */
  private find(title: string): { id: string; options: string[] } {
    for (let tab = 0; ; tab++) {
      const page = this.view.page as Page;
      const things = page.sections.flatMap(({ rows, tiles = [] }) => [...rows, ...tiles.map(({ id, title: name }) => ({ id, title: name, options: [] }))]);
      const found = things.find((thing) => thing.title === title);
      if (found !== undefined) return found;
      assert.ok(tab < (page.tabs?.names.length ?? 0), `no row ${title}`);
      this.controller.choose(CHOOSE_TAB, tab);
    }
  }

  private choose(title: string, option?: string): void {
    const { page } = this.view;
    assert.ok(page, 'no page is open');
    if (title === 'Done') this.controller.choose(page.back, 0);
    else {
      const row = this.find(title);
      const at = option === undefined ? 0 : row.options.indexOf(option);
      assert.ok(at >= 0, `${title} has no ${option}`);
      this.controller.choose(row.id, at);
    }
    this.settle();
  }

  private pickEmoji(emoji: string): void {
    assert.ok(this.view.emoji, 'the emoji are not open');
    assert.ok([...this.view.emoji.recent, ...EMOJI_GROUPS.flatMap(({ emojis }) => emojis)].includes(emoji), `no ${emoji}`);
    this.controller.pickEmoji(emoji);
    this.settle();
  }

  private fold(halfFolded: boolean): void {
    this.controller.setScreen({ width: this.size[0], height: this.size[1], halfFolded });
  }

  private replace(count: number, insert: string): void {
    const [from, to] = this.cursor;
    const start = Math.max(0, from - count);
    this.text = this.text.slice(0, start) + insert + this.text.slice(to);
    this.cursor = [start + insert.length, start + insert.length];
  }

  private act(action: EditAction): void {
    const [from, to] = this.cursor;
    if (action === 'selectAll') this.cursor = [0, this.text.length];
    if (action === 'copy' || action === 'cut') this.clipboard = this.text.slice(from, to);
    if (action === 'cut') this.replace(0, '');
    if (action === 'paste') this.replace(0, this.clipboard);
  }

  private place(name: string, nth: number): [number, number] {
    const { layout, left, right, boardHeight, action } = this.view;
    if (name === 'action' && action !== null) return [this.size[0] - action.width / 2, -10];
    const key = layout.keys.filter(({ label, kind }) => label === name || kind === name)[nth]
      ?? layout.keys[this.view.faces.findIndex((face) => face.label === name)];
    assert.ok(key, `no key ${name}`);
    const unit = (this.size[0] - left - right) / layout.columns;
    return [left + (key.x + key.w / 2) * unit, (key.y + 0.5) * (boardHeight / layout.rows)];
  }

  private between([x, y]: [number, number], [toX, toY]: [number, number]): [number, number] {
    return [x + LEAN * (toX - x), y + LEAN * (toY - y)];
  }

  private aimed([x, y]: [number, number]): [number, number] {
    const { layout, boardHeight } = this.view;
    return [x + this.aim[0] * (this.size[0] / layout.columns), y + this.aim[1] * (boardHeight / layout.rows)];
  }

  private edge(name: string): [number, number] {
    const [x, y] = this.place(name, 0);
    return [x - (this.size[0] / this.view.layout.columns) * 0.46, y];
  }

  private tap(at: [number, number]): void {
    this.controller.down(1, ...at, this.clock);
    this.advance(40);
    this.controller.up(1);
    this.settle();
  }

  private drag(fingers: [number, number][], [dx, dy]: [number, number]): void {
    fingers.forEach((at, id) => this.controller.down(id, ...at, this.clock));
    fingers.forEach(([x, y], id) => this.controller.move(id, x + dx, y + dy));
    fingers.forEach((_, id) => this.controller.up(id));
    this.settle();
  }

  private hold({ key, see, slide = 0 }: Extract<Step, { do: 'hold' }>): void {
    const [x, y] = this.place(key, 0);
    this.controller.down(1, x, y, this.clock);
    this.advance(600);
    if (see !== undefined) this.check({ key: see });
    this.controller.move(1, x + slide * CURSOR_STEP, y);
    this.controller.up(1);
    this.settle();
  }

  sweep(key: string, words: number, drift: number): void {
    const [x, y] = this.place(key, 0);
    this.controller.down(1, x, y, this.clock);
    this.controller.move(1, x - 40, y);
    this.advance(sweepTime(words) + drift);
    this.controller.up(1);
    this.settle();
  }

  private raise(key: string): void {
    const [x, y] = this.place(key, 0);
    this.controller.down(1, x, y, this.clock);
    this.controller.move(1, x, y - 30);
    this.advance(800);
    this.controller.up(1);
    this.settle();
  }

  /** What the shell does after every edit and cursor move. */
  private settle(): void {
    this.advance(200);
    this.session.sync(this.text.slice(0, this.cursor[0]));
    this.controller.refresh();
    this.advance(200);
  }

  private later(run: () => void, milliseconds: number): () => void {
    const timer = { at: this.clock + milliseconds, run };
    this.timers.push(timer);
    return () => { this.timers = this.timers.filter((other) => other !== timer); };
  }

  private advance(milliseconds: number): void {
    const end = this.clock + milliseconds;
    for (;;) {
      const [due] = this.timers.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at);
      if (due === undefined) break;
      this.timers = this.timers.filter((timer) => timer !== due);
      this.clock = due.at;
      due.run();
    }
    this.clock = end;
  }
}

for (const demo of DEMOS) {
  test(`${demo.group}: ${demo.title}`, () => {
    const phone = new Phone(demo);
    demo.steps.forEach((step, i) => {
      try {
        phone.run(step);
      } catch (error) {
        throw new Error(`step ${i + 1} ${JSON.stringify(step)}, text “${phone.text}”`, { cause: error });
      }
    });
  });
}

test('a sweep deletes the right number of words when its finger lifts a little early or late', () => {
  const lift = (words: number, drift: number): string => {
    const phone = new Phone({ id: '', group: '', title: '', how: '', steps: [] });
    for (const keys of ['good', 'morning', 'dear', 'people', 'hello']) {
      phone.run({ do: 'type', keys });
      phone.run({ do: 'swipe', key: 'g', to: 'right' });
    }
    phone.sweep('l', words, drift);
    return phone.text;
  };
  assert.equal(lift(1, 80), 'Good morning dear people ');
  for (const drift of [-80, 80]) assert.deepEqual([2, 3, 4].map((words) => lift(words, drift)), ['Good morning dear ', 'Good morning ', 'Good '], String(drift));
});

test('every function checks a result and has its own name', () => {
  assert.equal(new Set(DEMOS.map(({ id }) => id)).size, DEMOS.length);
  for (const { id, steps } of DEMOS) assert.ok(steps.some((step) => step.do === 'expect'), id);
});
