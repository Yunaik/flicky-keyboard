import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Place } from '../entry/src/main/ets/engine/bar';
import type { Layer } from '../entry/src/main/ets/engine/controller';
import type { Direction } from '../entry/src/main/ets/engine/gesture';
import { centerOf } from '../entry/src/main/ets/engine/layout';
import { PLAIN_FIELD, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import type { KeyLayout, Scheme } from '../entry/src/main/ets/engine/theme';
import { barColors, HUE_STEP, KEY_LAYOUTS, paletteFor, paletteFromHue, THEME_NAMES } from '../entry/src/main/ets/engine/theme';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { contrast } from '../entry/src/main/ets/engine/tint';
import { keyboard } from './smallKeyboard';

const WIDTH = 360;
const FAR: Record<Direction, [number, number]> = { left: [-60, 0], right: [60, 0], up: [0, -60], down: [0, 60] };
const PRACTISED: Settings = { ...defaultSettings(), hasSwiped: true };

/** A finger on the small keyboard. */
class Phone {
  readonly keyboard: ReturnType<typeof keyboard>;

  constructor(settings: Settings) {
    this.keyboard = keyboard(settings);
  }

  /** What is drawn before any more time passes, while a finger is down. */
  places(): Place[] {
    return this.keyboard.view().bar;
  }

  shown(): string[] {
    return this.places().map(({ label, arrow }) => (arrow === '' ? label : `${arrow} ${label}`));
  }

  put(name: string): [number, number] {
    const { layout, boardHeight } = this.keyboard.view();
    const key = layout.keys.find(({ kind, label }) => kind === name || label === name);
    assert.ok(key, `no key ${name}`);
    const { x, y } = centerOf(key);
    const at: [number, number] = [(x / layout.columns) * WIDTH, (y / layout.rows) * boardHeight];
    this.keyboard.controller.down(1, ...at, 0);
    return at;
  }

  lift(): void {
    this.keyboard.controller.up(1);
    this.keyboard.bar();
  }

  type(letters: string): void {
    for (const letter of letters) {
      this.put(letter);
      this.lift();
    }
  }

  /** Moves this share of the whole swipe and stays down. */
  lean(name: string, to: Direction, share: number): void {
    const [x, y] = this.put(name);
    this.keyboard.controller.move(1, x + FAR[to][0] * share, y + FAR[to][1] * share);
  }

  swipe(name: string, to: Direction): void {
    this.lean(name, to, 1);
    this.lift();
  }
}

function chosen(places: Place[]): string[] {
  return places.filter(({ isChosen }) => isChosen).map(({ label }) => label);
}

function hasShape(places: Place[]): boolean {
  return places.some(({ color }) => color !== '');
}

test('each word has the swipe that writes it', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const [own, best, ...others] = phone.shown();
  assert.deepEqual([own, best], ['up Hwllo', 'right Hello']);
  assert.ok(others.length > 0 && others.every((word) => !word.includes(' ')), String(others));
  assert.deepEqual(phone.places().map(({ text }) => text).slice(0, 2), ['↑ Hwllo', 'Hello →']);
  assert.ok(!hasShape(phone.places()));
  assert.deepEqual(chosen(phone.places()), ['Hello']);
  phone.swipe('g', 'right');
  assert.equal(phone.keyboard.text(), 'Hello ');
  const [, , next] = phone.shown();
  assert.deepEqual(phone.shown().slice(0, 2), ['up Hwllo', 'Hello']);
  assert.match(next, /^down \S+$/);
  const short = new Phone(PRACTISED);
  short.type('a');
  assert.ok(short.shown().some((text) => text.startsWith('right ')), String(short.shown()));
});

test('the chosen word stays in the middle and has no shape behind it while the user types', () => {
  const phone = new Phone(PRACTISED);
  for (const letter of 'hellotherewprld') {
    phone.type(letter);
    const places = phone.places();
    assert.equal(places.length % 2, 1, String(phone.shown()));
    assert.deepEqual(places.map(({ isChosen }) => isChosen), places.map((_place, i) => i === (places.length - 1) / 2), String(phone.shown()));
    assert.ok(!hasShape(places));
  }
  phone.swipe('g', 'right');
  assert.ok(!hasShape(phone.places()));
});

test('swipes down keep the chosen word in the middle, with the words of the next swipes beside it', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  phone.swipe('g', 'right');
  const words = phone.keyboard.view().options.words.length;
  for (let i = 2; i < words; i++) {
    const [, before, after] = phone.places();
    assert.equal(after.arrow, 'down');
    phone.swipe('g', 'down');
    const [up, middle] = phone.places();
    assert.deepEqual([up.label, middle.label, middle.isChosen], [before.label, after.label, true]);
  }
});

test('a tap on a place of the bar writes the word that is drawn there, and an empty place writes nothing', () => {
  let empty = 0;
  for (const typed of ['hello', 'hwllo', 'he', 'internationalizatoin']) for (const place of [0, 1, 2]) {
    const phone = new Phone(PRACTISED);
    phone.type(typed);
    if (phone.places().length === 1) continue;
    const { label } = phone.places()[place];
    if (label === '') empty++;
    const before = phone.keyboard.text();
    phone.keyboard.controller.tapBar(place);
    assert.equal(phone.keyboard.text(), label === '' ? before : `${label} `, `${typed} ${place}`);
  }
  assert.ok(empty > 0);
});

test('a correction changes the bar once, without a message', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  phone.keyboard.bars.length = 0;
  phone.swipe('g', 'right');
  const middles = phone.keyboard.bars.filter((bar) => !hasShape(bar)).map((bar) => bar[1].label);
  assert.deepEqual([...new Set(middles)], ['Hello']);
  phone.swipe('g', 'up');
  assert.equal(phone.places()[1].label, 'Hwllo');
});

/** Every different bar that was drawn, in order. */
function changes(bars: Place[][]): string[] {
  const texts = bars.map((bar) => bar.map(({ text, color, share }) => `${text} ${color} ${share}`).join(' | '));
  return texts.filter((text, i) => text !== texts[i - 1]);
}

test('the bar stays as it is while a swipe deletes words, and changes once when the finger lifts', () => {
  for (const words of [['hello', 'world', 'good'], ['hwllo', 'the', 'hwllo']]) for (const more of [0, 1, 5]) for (const isWritten of [true, false]) {
    const phone = new Phone(PRACTISED);
    words.forEach((word, i) => {
      phone.type(word);
      if (isWritten || i < words.length - 1) phone.swipe('g', 'right');
    });
    const [before, { bars, tick, controller }] = [phone.places(), phone.keyboard];
    bars.length = 0;
    phone.lean('l', 'left', 0.2);
    phone.lean('l', 'left', 1);
    for (let i = 0; i < more; i++) tick();
    assert.deepEqual(changes([before, ...bars]).length, 1, String(changes([before, ...bars])));
    controller.up(1);
    phone.keyboard.bar();
    assert.equal(changes([before, ...bars]).length, 2, String(changes([before, ...bars])));
    assert.notDeepEqual(phone.places(), before);
  }
});

test('the bar stays as it is when the finger of the last letter lifts while another one deletes', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hello');
  phone.swipe('g', 'right');
  phone.type('hwll');
  const { controller, bars, tick, bar } = phone.keyboard;
  const { layout, boardHeight } = phone.keyboard.view();
  const middle = (name: string): [number, number] => {
    const key = layout.keys.find(({ label }) => label === name);
    assert.ok(key);
    const { x, y } = centerOf(key);
    return [(x / layout.columns) * WIDTH, (y / layout.rows) * boardHeight];
  };
  controller.down(1, ...middle('o'), 0);
  const [x, y] = middle('g');
  controller.down(2, x, y, 200);
  const before = phone.places();
  bars.length = 0;
  controller.move(2, x - 60, y);
  tick();
  controller.up(1);
  for (let i = 0; i < 3; i++) tick();
  assert.equal(changes([before, ...bars]).length, 1, changes([before, ...bars]).join(' then '));
  controller.up(2);
  bar();
  assert.equal(changes([before, ...bars]).length, 2, changes([before, ...bars]).join(' then '));
});

test('a tap right after the lift writes nothing while the bar still shows the deleted words', () => {
  const phone = new Phone(PRACTISED);
  for (const word of ['hello', 'hello', 'hello', 'world']) { phone.type(word); phone.swipe('g', 'right'); }
  phone.lean('g', 'left', 1);
  phone.keyboard.tick();
  phone.keyboard.controller.up(1);
  assert.equal(phone.places()[1].label, 'world');
  const left = phone.keyboard.text();
  phone.keyboard.controller.tapBar(2);
  assert.equal(phone.keyboard.text(), left);
});

test('a word that a swipe can fill has room for its shape before the shape appears', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const [x, y] = phone.put('g');
  for (const isWritten of [false, true]) {
    const before = phone.places();
    for (const [dx, dy] of [[20, 0], [0, -20], [0, 20]]) {
      phone.keyboard.controller.move(1, x + dx, y + dy);
      const at = phone.places().findIndex(({ color }) => color !== '');
      if (at >= 0) assert.ok(before[at].hasRoom && phone.places()[at].hasRoom, `${isWritten} ${dx} ${dy}`);
    }
    phone.keyboard.controller.move(1, x + 60, y);
    phone.lift();
    phone.put('g');
  }
  assert.ok(phone.places()[1].hasRoom);
});

test('a finger that turns from the right to the left keeps no shape in the bar while it deletes', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const before = phone.places();
  const [x, y] = phone.put('g');
  phone.keyboard.controller.move(1, x + 20, y);
  assert.ok(hasShape(phone.places()));
  phone.keyboard.controller.move(1, x - 60, y);
  phone.keyboard.tick();
  assert.deepEqual(phone.places(), before);
});

test('a touch that the system cancels while it deletes leaves the words of the text in the bar', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hello');
  phone.lean('g', 'left', 1);
  phone.keyboard.controller.cancel();
  phone.keyboard.bar();
  assert.deepEqual(phone.shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
});

test('an app that reports its text late does not change the bar while a swipe deletes', () => {
  const phone = new Phone(PRACTISED);
  for (const word of ['hello', 'world', 'good']) { phone.type(word); phone.swipe('g', 'right'); }
  const [before, { session, controller, tick }] = [phone.places(), phone.keyboard];
  phone.lean('g', 'left', 1);
  tick();
  for (const late of ['Hello world go', 'Hello wor', 'Hello ']) {
    session.sync(late);
    controller.refresh();
    tick();
    assert.deepEqual(phone.places(), before);
  }
  controller.tapBar(1);
  assert.deepEqual(phone.places(), before);
  phone.lift();
  assert.notDeepEqual(phone.places(), before);
});

test('a page that opens while a swipe deletes shows its own bar', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hello');
  phone.lean('g', 'left', 1);
  phone.keyboard.controller.open('letters');
  assert.deepEqual(phone.shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
});

test('a swipe in the direction of an arrow writes the word beside it', () => {
  const states: ((phone: Phone) => void)[] = [() => {}, (phone) => phone.swipe('g', 'right'), (phone) => { phone.swipe('g', 'right'); phone.swipe('g', 'up'); }];
  for (const word of ['hwllo', 'wprld', 'peopel', 'hello']) for (const reach of states) {
    const at = (): Phone => {
      const phone = new Phone(PRACTISED);
      phone.type(word);
      reach(phone);
      return phone;
    };
    for (const { label, arrow } of at().places()) {
      if (arrow === '') continue;
      const phone = at();
      phone.swipe('g', arrow);
      assert.equal(phone.keyboard.text().trim(), label, `${arrow} after ${at().keyboard.text()}`);
    }
  }
});

test('the word that a swipe goes to fills while the finger moves, and is written only at the end', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const shares = [0.3, 0.38, 0.45].map((share) => {
    phone.lean('g', 'right', share);
    const { share: filled } = phone.places()[1];
    phone.keyboard.controller.cancel();
    return filled;
  });
  assert.deepEqual([...shares].sort((a, b) => a - b), shares);
  assert.ok(shares[0] > 0 && shares[2] < 1, String(shares));
  assert.equal(phone.keyboard.text(), 'Hwllo');
  phone.lean('g', 'right', 0.3);
  const [x, y] = phone.put('g');
  phone.keyboard.controller.move(1, x + 18, y);
  phone.keyboard.controller.move(1, x, y - 18);
  assert.deepEqual(phone.places().map(({ share }) => share > 0), [true, false, false].slice(0, phone.places().length));
  phone.lift();
  assert.ok(phone.places().every(({ share }) => share === 0));
});

test('only words of a swipe have arrows: not marks, next words, shortcuts or emoji', () => {
  const marks = new Phone({ ...PRACTISED, periodKey: true });
  marks.type('hi');
  marks.put('period');
  marks.keyboard.bar();
  assert.deepEqual([marks.shown()[0], chosen(marks.places())], ['.', ['.']]);
  assert.equal(marks.places()[0].color, barColors(marks.keyboard.view().palette).shape);
  const next = new Phone({ ...PRACTISED, suggestsNext: true });
  next.keyboard.bar();
  assert.deepEqual([next.shown(), chosen(next.places())], [['The', 'Hello'], []]);
  const shortcuts = new Phone({ ...PRACTISED, bar: 'shortcuts' });
  assert.deepEqual([shortcuts.shown()[0], chosen(shortcuts.places())], ['undo', []]);
  const search = new Phone(PRACTISED);
  search.keyboard.controller.open('emoji');
  search.put('search');
  search.lift();
  search.type('pizza');
  const [pizza] = search.places();
  assert.deepEqual([pizza.text, pizza.arrow, pizza.color], ['🍕', '', '']);
  assert.deepEqual(chosen(search.places()), []);
  assert.ok(pizza.size > marks.places()[0].size);
});

test('a second finger, a key without words, a new shortcut and a password keep the bar as it is', () => {
  const two = new Phone(PRACTISED);
  two.type('hwllo');
  const before = two.places();
  const [x, y] = two.put('g');
  two.keyboard.controller.down(2, x + 60, y, 10);
  two.keyboard.controller.move(1, x + 20, y);
  assert.deepEqual(two.places(), before);
  const layer = new Phone(PRACTISED);
  layer.type('hello');
  layer.lean('layer', 'right', 0.3);
  assert.ok(!hasShape(layer.places()));
  const assigning = new Phone(PRACTISED);
  assigning.type('hello');
  assigning.keyboard.controller.choose('shortcut', 0);
  assigning.lean('g', 'right', 0.3);
  assert.deepEqual(assigning.shown(), ['Tap a key for “Hello”']);
  const secret = new Phone(PRACTISED);
  secret.keyboard.session.start('', PLAIN_FIELD);
  secret.keyboard.controller.open('letters');
  secret.type('hello');
  secret.lean('g', 'right', 0.3);
  assert.deepEqual(secret.shown(), []);
});

test('a finger that moves to the left over an empty text names nothing', () => {
  const phone = new Phone(PRACTISED);
  phone.lean('g', 'left', 0.3);
  assert.deepEqual(phone.shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
});

test('a finger shows its swipe only after more than half of the way', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const [x, y] = phone.put('g');
  const at = (dx: number): number => {
    phone.keyboard.controller.move(1, x + dx, y);
    return phone.places()[1].share;
  };
  assert.deepEqual([at(8.1), at(15.9), at(16.1), at(20.1), at(4)].map((share) => share.toFixed(2)), ['0.00', '0.00', '0.57', '0.71', '0.00']);
});

test('a finger that moves to the left leaves the bar as it is', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const before = phone.places();
  phone.lean('g', 'left', 0.45);
  assert.deepEqual(phone.places(), before);
});

test('a finger that moves down on a key with a shortcut shows the shortcut', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hello');
  phone.lean('v', 'down', 0.3);
  assert.deepEqual(phone.shown(), ['down paste']);
  phone.keyboard.controller.cancel();
  phone.lean('g', 'down', 0.3);
  assert.ok(!phone.shown().includes('down paste'));
});

test('a finger that moves a little ends nothing that another held finger does', () => {
  const phone = new Phone({ ...PRACTISED, periodKey: true });
  const { controller } = phone.keyboard;
  phone.type('hi');
  const at = phone.put('period');
  phone.keyboard.bar();
  assert.ok(phone.shown().includes('?'), String(phone.shown()));
  controller.move(1, at[0] + 20, at[1]);
  assert.equal(phone.keyboard.text(), 'Hi');
  phone.lift();
  assert.match(phone.keyboard.text(), /^Hi[,?]$/);
});

test('a covered keyboard forgets where the finger was', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hello');
  phone.lean('g', 'right', 0.3);
  phone.keyboard.controller.open('statistics');
  phone.keyboard.controller.down(1, 100, 100, 0);
  phone.keyboard.controller.move(1, 118, 100);
  phone.keyboard.controller.open('letters');
  phone.keyboard.bar();
  assert.ok(!hasShape(phone.places()), String(phone.shown()));
});

test('after a swipe to another suggestion the next one follows from every key, also from one with a shortcut', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  phone.swipe('g', 'right');
  phone.swipe('g', 'up');
  assert.equal(phone.keyboard.text(), 'Hwllo ');
  phone.swipe('l', 'down');
  assert.equal(phone.keyboard.text(), 'Hello ');
  phone.swipe('g', 'down');
  const third = phone.keyboard.text();
  phone.swipe('l', 'down');
  assert.ok(!phone.keyboard.text().includes('😂') && third !== 'Hello ', phone.keyboard.text());
  phone.swipe('g', 'right');
  phone.swipe('l', 'down');
  assert.match(phone.keyboard.text(), /\. 😂$/);
});

test('a shortcut works right after a correction', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  phone.swipe('g', 'right');
  phone.swipe('l', 'down');
  assert.equal(phone.keyboard.text(), 'Hello 😂');
});

test('without a word the bar has the actions that no key shows', () => {
  const phone = new Phone(PRACTISED);
  assert.deepEqual(phone.shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
  phone.keyboard.controller.tapBar(0);
  assert.ok(phone.keyboard.view().emoji);
  phone.keyboard.controller.open('letters');
  phone.keyboard.controller.tapBar(2);
  assert.ok(phone.keyboard.view().layout.keys.some(({ kind }) => kind === 'paste'));
  phone.keyboard.controller.open('letters');
  phone.type('good');
  phone.swipe('g', 'left');
  assert.equal(phone.keyboard.text(), '');
  phone.keyboard.controller.tapBar(1);
  assert.equal(phone.keyboard.text(), 'Good');
  phone.swipe('g', 'left');
  phone.keyboard.controller.tapBar(4);
  assert.equal(phone.keyboard.page(), null);
  phone.keyboard.controller.tapBar(3);
  assert.equal(phone.keyboard.page()?.title, 'Settings');
});

test('each action in the bar has its icon', () => {
  assert.deepEqual(new Phone(PRACTISED).places().map(({ icon }) => icon), ['smile', 'undo', 'clip', 'sliders']);
});

test('the bar stays empty where it would tell something or where it is turned off', () => {
  const secret = new Phone(PRACTISED);
  secret.keyboard.session.start('', PLAIN_FIELD);
  secret.keyboard.controller.open('letters');
  assert.deepEqual(secret.shown(), []);
  assert.deepEqual(new Phone({ ...PRACTISED, bar: 'off' }).shown(), []);
});

test('the first swipe is explained until it corrected a word', () => {
  const phone = new Phone(defaultSettings());
  assert.deepEqual(phone.shown(), ['right Type roughly, swipe right']);
  phone.keyboard.controller.tapBar(0);
  assert.ok(!phone.keyboard.view().emoji);
  assert.deepEqual(new Phone({ ...defaultSettings(), corrects: false }).shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
  phone.swipe('g', 'right');
  phone.swipe('g', 'left');
  assert.equal(phone.shown().length, 1);
  phone.type('hwllo');
  phone.swipe('g', 'right');
  phone.swipe('g', 'left');
  assert.deepEqual(phone.shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
  phone.keyboard.controller.save();
  assert.equal(phone.keyboard.saved().hasSwiped, true);
});

test('a notice takes the whole bar', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  phone.keyboard.controller.say('The words are ready');
  assert.deepEqual(phone.shown(), ['The words are ready']);
});

test('a tap on a notice opens none of the tools below it', () => {
  const phone = new Phone(PRACTISED);
  phone.keyboard.controller.say('The words are ready');
  for (const at of [0, 1, 2, 3]) phone.keyboard.controller.tapBar(at);
  const { emoji, page, layout } = phone.keyboard.view();
  assert.deepEqual([emoji, page, layout.keys.filter(({ kind }) => kind === 'letter').length], [null, null, 26]);
});

test('the first swipe is explained until the space bar corrected a word', () => {
  const phone = new Phone(defaultSettings());
  phone.type('hello');
  phone.put('space');
  phone.lift();
  phone.keyboard.controller.save();
  assert.equal(phone.keyboard.saved().hasSwiped, false);
  phone.type('hwllo');
  phone.put('space');
  phone.lift();
  phone.keyboard.controller.save();
  assert.equal(phone.keyboard.saved().hasSwiped, true);
});

const LAYERS: Layer[] = ['letters', 'symbols', 'moreSymbols', 'emoji', 'settings', 'themes', 'clips', 'words', 'phrases', 'statistics', 'languages', 'characters', 'start'];
/** All that a screen reader may say about the keyboard in a private field. */
const CONTROL_NAMES = new Set(['', 'shift', 'Delete', '123', 'ABC', '#+=', 'English', 'Enter', 'Paste', 'Done', 'Search emoji', ...EN.labels.emojiGroups]);
const OWN_TEXTS: Settings = {
  ...PRACTISED, periodKey: true, numberRow: true, clips: ['copied secret'], phrases: ['kept secret'], emojis: ['🍕'], shortcuts: { ...PRACTISED.shortcuts, p: { kind: 'text', text: 'own secret' } },
};

/** The names of the keys, of the action button in the bar and of the places in the bar. */
function namesOf(phone: Phone): string[] {
  const { faces, action, bar } = phone.keyboard.view();
  return [...faces, ...(action === null ? [] : [action.face]), ...bar].map(({ name }) => name);
}

/** What a screen reader finds while the user goes through all that a field can show. */
function namesEverywhere(settings: Settings, rules: typeof PLAIN_FIELD): Set<string> {
  const phone = new Phone(settings);
  const { controller, session } = phone.keyboard;
  session.start('', rules);
  const names = new Set<string>();
  const look = (): void => namesOf(phone).forEach((name) => names.add(name));
  for (const layer of LAYERS) {
    controller.open(layer);
    look();
    for (const { kind, label } of phone.keyboard.view().layout.keys) {
      for (const to of ['none', 'left', 'right', 'up', 'down'] as const) {
        controller.open(layer);
        const name = kind === 'letter' || kind === 'digit' || kind === 'extra' ? label : kind;
        // A copied text that was held is gone.
        if (!phone.keyboard.view().layout.keys.some((key) => key.kind === kind && key.label === label)) continue;
        if (to === 'none') phone.put(name);
        else phone.lean(name, to, 0.5);
        look();
        // A key that stays down does what it does when it is held.
        phone.keyboard.tick();
        look();
        phone.lift();
        look();
      }
    }
  }
  controller.open('letters');
  controller.say('Something new');
  look();
  return names;
}

test('a screen reader hears only the names of controls in a private field, whatever it shows', () => {
  for (const bar of ['suggestions', 'shortcuts', 'off'] as const) for (const bottomRow of [true, false]) {
    const heard = namesEverywhere({ ...OWN_TEXTS, bar, bottomRow }, PLAIN_FIELD);
    assert.deepEqual([...heard].filter((name) => !CONTROL_NAMES.has(name)), [], `${bar} ${bottomRow}`);
    for (const name of ['shift', 'Delete', 'Enter', 'Paste', 'Search emoji']) assert.ok(heard.has(name), `${bar} ${bottomRow} ${name}`);
  }
});

test('a screen reader hears the texts, marks and words of any other field', () => {
  const heard = namesEverywhere(OWN_TEXTS, TEXT_FIELD);
  for (const name of ['q', '5', '€', 'copied secret', '…', 'Something new', 'Emoji']) assert.ok(heard.has(name), name);
});

/** A shape with more contrast to the background takes the eyes off the text. */
const MOST_CONTRAST = 1.7;

function assertReadable(palette: ReturnType<typeof paletteFor>, name: string): void {
  const { ink, shape, fill } = barColors(palette);
  for (const back of [shape, fill]) assert.ok(contrast(ink, back) >= 4.5, `${name}: ${ink} on ${back} is ${contrast(ink, back).toFixed(2)}`);
  assert.ok(contrast(fill, shape) >= 1.15, `${name}: the fill ${fill} does not show on ${shape}`);
  assert.ok(contrast(fill, palette.board[0]) <= MOST_CONTRAST, `${name}: the fill ${fill} is loud on ${palette.board[0]}`);
}

test('the words of the bar are readable in every theme, also half filled', () => {
  for (const theme of THEME_NAMES) for (const scheme of ['light', 'dark'] as Scheme[]) for (const keyLayout of KEY_LAYOUTS as KeyLayout[]) {
    assertReadable(paletteFor({ theme, scheme, hue: 0, keyLayout }, false), `${theme} ${scheme} ${keyLayout}`);
  }
  for (let hue = 0; hue < 360; hue += HUE_STEP) for (const isDark of [false, true]) assertReadable(paletteFromHue(hue, isDark), `${hue} ${isDark}`);
});

test('the bar is higher than on a short screen, where the keys need the room', () => {
  const phone = new Phone(PRACTISED);
  assert.equal(phone.keyboard.view().stripHeight, 48);
  for (const [height, strip] of [[360, 30], [479, 30], [480, 48]]) {
    phone.keyboard.controller.setScreen({ width: 780, height, halfFolded: false });
    assert.equal(phone.keyboard.view().stripHeight, strip, String(height));
  }
  assert.equal(new Phone({ ...PRACTISED, bar: 'off' }).keyboard.view().stripHeight, 30);
});
