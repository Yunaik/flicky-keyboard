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

/** The chosen word is the one with a colour of its own. */
function chosen(places: Place[]): string[] {
  return places.filter(({ color }) => color.length > 0).map(({ label }) => label);
}

test('each word has the swipe that writes it', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const [own, best, ...others] = phone.shown();
  assert.deepEqual([own, best], ['up Hwllo', 'right Hello']);
  assert.ok(others.length > 0 && others.every((word) => !word.includes(' ')), String(others));
  assert.deepEqual(phone.places().map(({ text }) => text).slice(0, 2), ['↑ Hwllo', 'Hello →']);
  assert.ok(phone.places().every(({ share, fillsBack }) => share === 0 && !fillsBack));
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
  const shares = [0.2, 0.3, 0.45].map((share) => {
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
  assert.equal(marks.places()[0].color, barColors(marks.keyboard.view().palette).written.color);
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
  layer.lean('layer', 'left', 0.3);
  assert.ok(!layer.shown().some((text) => text.includes('Delete')));
  const assigning = new Phone(PRACTISED);
  assigning.type('hello');
  assigning.keyboard.controller.choose('shortcut', 0);
  assigning.lean('g', 'left', 0.3);
  assert.deepEqual(assigning.shown(), ['Tap a key for “Hello”']);
  const secret = new Phone(PRACTISED);
  secret.keyboard.session.start('', PLAIN_FIELD);
  secret.keyboard.controller.open('letters');
  secret.type('hello');
  secret.lean('g', 'left', 0.3);
  assert.deepEqual(secret.shown(), []);
});

test('a finger that moves to the left over an empty text names nothing', () => {
  const phone = new Phone(PRACTISED);
  phone.lean('g', 'left', 0.3);
  assert.deepEqual(phone.shown(), ['Emoji', 'Undo', 'Paste', 'Settings']);
});

test('the first step of a swipe that shows is a small one', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hwllo');
  const [x, y] = phone.put('g');
  const at = (dx: number): number => {
    phone.keyboard.controller.move(1, x + dx, y);
    return phone.places()[1].share;
  };
  assert.deepEqual([at(7), at(8.1), at(12.1), at(4)].map((share) => share.toFixed(2)), ['0.00', '0.29', '0.43', '0.00']);
});

test('a finger that moves to the left shows the word that goes, and one that hardly moves shows nothing', () => {
  const phone = new Phone(PRACTISED);
  phone.type('hello');
  phone.lean('g', 'left', 0.3);
  const [place] = phone.places();
  assert.deepEqual([phone.shown(), place.fillsBack], [['left Delete: Hello'], true]);
  phone.lift();
  phone.lean('g', 'left', 0.05);
  assert.ok(!phone.shown().some((text) => text.includes('Delete')));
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
  phone.lean('g', 'left', 0.3);
  phone.keyboard.controller.open('statistics');
  phone.keyboard.controller.down(1, 100, 100, 0);
  phone.keyboard.controller.move(1, 88, 100);
  phone.keyboard.controller.open('letters');
  assert.ok(!phone.shown().some((text) => text.includes('Delete')), String(phone.shown()));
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

function assertReadable(palette: ReturnType<typeof paletteFor>, name: string): void {
  const { next, written } = barColors(palette);
  for (const [what, { color, ink, fill }] of Object.entries({ next, written })) {
    for (const back of [color, fill]) assert.ok(contrast(ink, back) >= 4.5, `${name} ${what}: ${ink} on ${back} is ${contrast(ink, back).toFixed(2)}`);
    assert.ok(contrast(fill, color) >= 1.15, `${name} ${what}: the fill ${fill} does not show on ${color}`);
  }
  for (const board of palette.board) assert.ok(contrast(next.color, board) >= 1.5, `${name}: ${next.color} does not show on ${board}`);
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
