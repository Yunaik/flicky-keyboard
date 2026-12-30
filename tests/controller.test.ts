import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { EmojiPanel, View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { buildLexicon } from '../scripts/lexicon';
import { centerOf } from '../entry/src/main/ets/engine/layout';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import { changed } from '../entry/src/main/ets/engine/page';
import type { Row, Tile } from '../entry/src/main/ets/engine/page';
import { GestureReader } from '../entry/src/main/ets/engine/gesture';
import type { Library } from '../entry/src/main/ets/engine/languages';
import { findEmoji } from '../entry/src/main/ets/engine/emojiSearch';
import type { Memory } from '../entry/src/main/ets/engine/session';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { ActionName, Screen, Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings, feelOf, parseSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { THEME_NAMES, themeLabel } from '../entry/src/main/ets/engine/theme';
import { LIBRARY } from './full';
import { libraryOf } from './library';
import { native } from './native';
import { ENGLISH, FRENCH, GERMAN, SPANISH } from './words';

const PHONE = { width: 360, height: 780, halfFolded: false };
const UNFOLDED = { width: 1008, height: 712, halfFolded: false };
let text = '';
let calls: string[] = [];
let textAtEnter = '';
let felt: string[] = [];
let heard: string[] = [];
let saved: Settings;
let view: View;
let clock = 0;
let width = PHONE.width;
let timers: { at: number; run: () => void }[] = [];
let controller: Controller;
let session: Session;

function advance(milliseconds: number): void {
  const end = clock + milliseconds;
  for (;;) {
    const due = timers.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at)[0];
    if (due === undefined) break;
    timers = timers.filter((timer) => timer !== due);
    clock = due.at;
    due.run();
  }
  clock = end;
}

function startOn(screen: Screen): void {
  start(defaultSettings());
  controller.setScreen(screen);
  width = screen.width;
}

const SMALL_LIBRARY = libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de'), fr: buildLexicon(FRENCH, 'fr'), es: buildLexicon(SPANISH, 'es') }, {});
let library: Library = SMALL_LIBRARY;
function start(settings: Settings): void {
  text = '';
  calls = [];
  felt = [];
  heard = [];
  timers = [];
  width = PHONE.width;
  saved = settings;
  const memory: Memory = { learned: () => {}, committed: (commit) => controller.wordFinished(commit) };
  session = new Session(native, library, [], memory);
  session.start('', TEXT_FIELD);
  controller = new Controller(
    session,
    {
      edit: ({ deleteBefore, insert }) => { text = text.slice(0, Math.max(0, text.length - deleteBefore)) + insert; },
      act: (action) => { calls.push(action); },
      moveCursor: (steps) => { calls.push(`move ${steps}`); },
      enter: () => { calls.push('enter'); textAtEnter = text; },
      hide: () => { calls.push('hide'); },
      switchKeyboard: () => { calls.push('switch'); },
      save: (next) => { saved = next; },
      now: () => new Date(2026, 11, 8, 9, 5),
      choosePhoto: () => { calls.push('photo'); },
      fetchWords: (downloads) => { calls.push(...downloads.map(({ name }) => name)); },
      paste: () => { calls.push('read clipboard'); },
      vibrate: (strength) => { felt.push(strength); },
      click: (sound) => { heard.push(sound); },
    },
    EN,
    settings,
    (run, milliseconds) => {
      const timer = { at: clock + milliseconds, run };
      timers.push(timer);
      return () => { timers = timers.filter((other) => other !== timer); };
    },
    (next) => { view = next; },
  );
  controller.setScreen(PHONE);
}

beforeEach(() => {
  library = SMALL_LIBRARY;
  start(defaultSettings());
});

const withGerman = (): Settings => ({ ...defaultSettings(), letters: { en: 'qwerty', de: 'qwertz' } });

function spots(label: string): [number, number][] {
  const { columns, rows, keys } = view.layout;
  const board = width - view.left - view.right;
  return keys.filter((key) => key.label === label || key.kind === label).map((key) => {
    const { x, y } = centerOf(key);
    return [view.left + (x / columns) * board, (y / rows) * view.boardHeight];
  });
}

function place(label: string): [number, number] {
  const [first] = spots(label);
  assert.ok(first, `no key ${label}`);
  return first;
}

function press(id: number, [x, y]: [number, number]): void {
  controller.down(id, x, y, clock);
}

function hold(label: string): void {
  press(0, place(label));
  advance(400);
}

function shownRows(): Row[] {
  return view.page?.sections.flatMap(({ rows }) => rows) ?? [];
}

/** Every row of the open page, from all of its tabs. */
function allRows(): Row[] {
  const { tabs } = view.page ?? {};
  if (tabs === undefined) return shownRows();
  const rows = tabs.names.flatMap((_name, tab) => {
    controller.choose('tab', tab);
    return shownRows();
  });
  controller.choose('tab', tabs.chosen);
  return rows;
}

/** Looks through the tabs of the page until one has the row. */
function row(title: string): Row {
  const { tabs } = view.page ?? {};
  for (let tab = 0; ; tab++) {
    const found = shownRows().find((candidate) => candidate.title === title);
    if (found !== undefined) return found;
    assert.ok(tabs !== undefined && tab < tabs.names.length, `no row ${title}`);
    controller.choose('tab', tab);
  }
}

function openTab(name: string): void {
  controller.choose('tab', view.page?.tabs?.names.indexOf(name) ?? -1);
}

function tiles(): Tile[] {
  return view.page?.sections.flatMap((section) => section.tiles ?? []) ?? [];
}

/** Taps the picture of a theme on the open page. */
function pickTheme(title: string): void {
  const tile = tiles().find((candidate) => candidate.title === title);
  assert.ok(tile, `no theme ${title}`);
  controller.choose(tile.id, 0);
}

function choose(title: string, option?: string): void {
  if (title === 'Done') controller.choose(view.page?.back ?? '', 0);
  else controller.choose(row(title).id, option === undefined ? 0 : row(title).options.indexOf(option));
}

function labels(): string {
  return view.faces.map((face) => face.label).join(' ');
}

function tap(...labels: string[]): void {
  for (const label of labels) {
    press(0, place(label));
    advance(40);
    controller.up(0);
    advance(40);
  }
}

function swipe(label: string, dx: number, dy: number): void {
  const [x, y] = place(label);
  press(0, [x, y]);
  controller.move(0, x + dx, y + dy);
  controller.up(0);
  advance(1);
}

test('taps and swipes write corrected text', () => {
  tap(...'hwllo');
  swipe('g', 30, 4);
  tap(...'wrold');
  swipe('g', 30, 4);
  swipe('g', 30, 4);
  assert.equal(text, 'Hello world. ');
  swipe('g', -30, 0);
  assert.equal(text, 'Hello world');
});

test('a swipe acts before the finger leaves the screen, and only once', () => {
  tap(...'hwllo');
  press(0, [180, 78]);
  controller.move(0, 207, 78);
  assert.equal(text, 'Hwllo');
  controller.move(0, 209, 78);
  assert.equal(text, 'Hello ');
  controller.move(0, 260, 78);
  controller.up(0);
  assert.equal(text, 'Hello ');
});

test('overlapping fingers keep the order in which keys were pressed', () => {
  press(1, place('t'));
  press(2, place('h'));
  controller.up(2);
  press(3, place('e'));
  controller.up(1);
  controller.up(3);
  assert.equal(text, 'The');
});

test('the correction is ready for drawing right after the key press', () => {
  tap(...'hwllo');
  assert.deepEqual([view.options.words[0], view.options.words[view.options.index]], ['Hwllo', 'Hello']);
  assert.equal(view.pressed, null);
  press(0, place('a'));
  assert.equal(view.pressed?.label, 'a');
});

test('holding a letter and sliding moves the cursor without typing', () => {
  press(0, [180, 78]);
  advance(400);
  controller.move(0, 200, 78);
  controller.move(0, 170, 78);
  controller.up(0);
  assert.deepEqual(calls, ['move 2', 'move -3']);
  assert.equal(text, '');
});

test('swipes on backspace and shift control the keyboard', () => {
  start(withGerman());
  tap(...'hwllo');
  swipe('back', 0, -30);
  assert.equal(text, 'Hello');
  swipe('back', 0, 30);
  swipe('shift', 0, 30);
  assert.deepEqual(calls, ['enter', 'hide', 'switch']);
  swipe('shift', 30, 0);
  assert.ok(view.layout.keys.some((key) => key.label === '1'));
  swipe('page', 30, 0);
  swipe('page', 0, -30);
  assert.match(labels(), /Deutsch/);
  assert.equal(view.layout.keys.find((key) => key.y === 0 && key.x === 5)?.label, 'z');
});

test('holding shift switches correction off', () => {
  press(0, place('shift'));
  advance(400);
  controller.up(0);
  assert.match(view.notice, /Correction is off/);
  assert.match(labels(), /Q W E/);
});

test('swiping up and down on letters walks through alternatives', () => {
  tap(...'hwllo');
  swipe('g', 30, 0);
  swipe('g', 0, 30);
  assert.equal(text, 'Help ');
  swipe('g', 0, -30);
  assert.equal(text, 'Hello ');
});

test('a cancelled touch types nothing', () => {
  press(0, place('a'));
  controller.cancel();
  advance(500);
  assert.equal(text, '');
  assert.equal(view.pressed, null);
});

test('tapping shift and backspace changes capitals and deletes', () => {
  tap('shift', ...'he');
  assert.equal(text, 'he');
  tap('back');
  assert.equal(text, 'h');
  tap('shift', 'e');
  assert.equal(text, 'hE');
});

test('swiping up and holding repeats the letter', () => {
  const [x, y] = place('o');
  tap('n');
  press(0, [x, y]);
  controller.move(0, x, y - 30);
  assert.equal(text, 'N');
  advance(320 + 55 * 2);
  controller.up(0);
  advance(300);
  assert.equal(text, 'Nooo');
});

/** Swipes up on two letters one after the other and holds both. */
function raiseBoth(first: string, second: string): void {
  for (const [id, label] of [first, second].entries()) {
    const [x, y] = place(label);
    press(id, [x, y]);
    controller.move(id, x, y - 30);
    advance(400);
  }
}

const RAISED_PAIRS = [['o', 'e'], ['e', 'o'], ['o', 'o']];

test('of two raised letters only the later one repeats, until either finger lifts', () => {
  for (const [first, second] of RAISED_PAIRS) {
    for (const lifted of [0, 1]) {
      start(defaultSettings());
      raiseBoth(first, second);
      const both = text;
      advance(55 * 4);
      assert.equal(text, both + second.repeat(4));
      controller.up(lifted);
      advance(1000);
      assert.equal(text, both + second.repeat(4), `${first} ${second}, finger ${lifted} lifted`);
    }
  }
});

test('closing the keyboard stops both of two raised letters', () => {
  for (const [first, second] of RAISED_PAIRS) {
    start(defaultSettings());
    raiseBoth(first, second);
    controller.close();
    const closed = text;
    advance(1000);
    assert.equal(text, closed);
  }
});

test('a new text field gets nothing from a finger that is still down', () => {
  const touches: Record<string, () => void> = {
    'raised letters': () => raiseBoth('o', 'e'),
    'held full stop': () => hold('period'),
    'held space bar': () => hold('space'),
    'pressed letter': () => press(0, place('a')),
  };
  for (const [name, touch] of Object.entries(touches)) {
    for (const layer of ['letters', 'symbols'] as const) {
      start({ ...defaultSettings(), periodKey: true });
      touch();
      const before = text;
      controller.open(layer);
      advance(1000);
      controller.move(0, 300, 20);
      controller.up(0);
      controller.up(1);
      advance(1000);
      assert.deepEqual([text, calls, view.pressed], [before, [], null], `${name}, ${layer}`);
      tap(layer === 'letters' ? 'b' : '1');
      assert.equal(text.length, before.length + 1, `typing after ${name}, ${layer}`);
    }
  }
});

test('a shortcut key runs its shortcut on a swipe down, even after a word', () => {
  swipe('c', 0, 30);
  assert.deepEqual(calls, ['copy']);
  tap(...'hello');
  swipe('g', 30, 0);
  swipe('l', 0, 30);
  assert.equal(text, 'Hello 😂');
});

test('holding backspace shows the shortcuts until release', () => {
  hold('back');
  assert.match(labels(), /copy/);
  assert.match(labels(), /😂/);
  const sizeOf = (label: string) => view.faces.find((face) => face.label === label)?.size;
  assert.deepEqual(['paste', '😂', '123'].map(sizeOf), [12, 22, 15]);
  controller.up(0);
  assert.doesNotMatch(labels(), /copy/);
  assert.equal(text, '');
});

test('a new shortcut takes the text before the cursor and the next key', () => {
  tap(...'zorg');
  hold('layer');
  controller.up(0);
  controller.choose(row('New shortcut').id, 0);
  assert.match(view.notice, /Tap a key for “Zorg”/);
  tap('q');
  assert.equal(text, 'Zorg');
  assert.deepEqual(saved.shortcuts.q, { kind: 'text', text: 'Zorg' });
  swipe('q', 0, 30);
  assert.equal(text, 'ZorgZorg');
});

test('swiping left on backspace opens all emoji, and they stay open', () => {
  swipe('back', -30, 0);
  assert.ok(view.emoji);
  controller.pickEmoji('👍');
  controller.pickEmoji('🫎');
  assert.equal(text, '👍🫎');
  tap('back');
  assert.equal(text, '👍');
  assert.ok(view.emoji);
  tap('ABC');
  assert.equal(view.emoji, null);
  assert.ok(view.layout.keys.some((key) => key.label === 'q'));
});

test('a second swipe to the left on backspace returns to the letters and deletes nothing', () => {
  type('hello');
  for (const distance of [-30, -200]) {
    swipe('back', distance, 0);
    assert.ok(view.emoji);
    swipe('back', distance, 0);
    assert.equal(view.emoji, null);
    assert.ok(place('q'));
  }
  assert.equal(text, 'Hello ');
});

test('backspace, the key for the letters and the height stay where they are when the emoji open', () => {
  const shapes: Partial<Settings>[] = [
    {}, { bottomRow: false }, { numberRow: true }, { split: 'on' }, { hand: 'left' }, { hand: 'right' }, { size: 4 }, { letters: { th: 'thai' }, language: 'th' },
  ];
  for (const shape of shapes) {
    start({ ...defaultSettings(), ...shape });
    const corner = shape.bottomRow === false ? 'shift' : 'layer';
    const before = [place('back'), place(corner), view.boardHeight, view.stripHeight, view.lift];
    swipe('back', -30, 0);
    assert.deepEqual([place('back'), place('layer'), view.boardHeight, view.stripHeight, view.lift], before, JSON.stringify(shape));
  }
});

test('the grid of emoji lies above the groups and beside backspace, and covers no key', () => {
  for (const shape of [{}, { bottomRow: false }, { numberRow: true }, { split: 'on' as const }, { hand: 'right' as const }]) {
    start({ ...defaultSettings(), ...shape });
    swipe('back', -30, 0);
    const { grid } = view.emoji as EmojiPanel;
    assert.ok(grid.left >= view.left && grid.width > width / 2 && grid.height >= 2 * 44, JSON.stringify(shape));
    for (const { kind, label } of view.layout.keys) {
      const [x, y] = place(kind === 'emojiGroup' ? label : kind);
      assert.ok(x > grid.left + grid.width || y > grid.height, `${kind} ${label}`);
    }
  }
});

test('the emoji open at the last used ones, whose key comes first after ABC', () => {
  swipe('back', -30, 0);
  const bottom = view.layout.keys.filter(({ y }) => y === view.layout.rows - 1).sort((a, b) => a.x - b.x);
  const icons = bottom.map((key) => view.faces[view.layout.keys.indexOf(key)].icon);
  assert.deepEqual(icons, ['', 'clock', 'smile', 'paw', 'food', 'ball', 'car', 'bulb', 'heart', 'flag']);
  assert.deepEqual([bottom[0].label, view.notice, view.emoji?.group, view.emoji?.jumps], ['ABC', 'Recently used', 0, 0]);
});

test('without used emoji the panel opens at the first group', () => {
  start({ ...defaultSettings(), emojis: [] });
  swipe('back', -30, 0);
  assert.deepEqual([view.emoji?.group, view.notice], [1, 'Smileys & People']);
  tap('0');
  assert.deepEqual([view.emoji?.group, view.notice, view.emoji?.jumps], [1, 'Smileys & People', 0]);
});

test('a tap on the heading of the emoji writes no suggestion', () => {
  tap(...'hwllo');
  swipe('back', -30, 0);
  controller.tapBar(0);
  assert.equal(text, 'Hwllo');
  assert.equal(view.notice, 'Recently used');
});

test('the heading and the marked group follow the grid, and a tap on a group moves it', () => {
  const marked = (): string[] => view.layout.keys.filter((_, i) => view.faces[i].color === view.palette.pressed).map(({ label }) => label);
  swipe('back', -30, 0);
  assert.deepEqual(marked(), ['0']);
  controller.scrolledTo(1);
  assert.deepEqual([view.notice, marked(), view.emoji?.jumps], ['Smileys & People', ['1'], 0]);
  tap('3');
  assert.deepEqual([view.notice, marked(), view.emoji?.jumps], ['Food & Drink', ['3'], 1]);
  tap('3');
  assert.equal(view.emoji?.jumps, 2);
  assert.equal(text, '');
  tap('ABC');
  controller.scrolledTo(4);
  assert.equal(view.notice, '');
});

test('holding backspace among the emoji deletes until the finger lifts', () => {
  swipe('back', -30, 0);
  for (let i = 0; i < 9; i++) controller.pickEmoji('🦄');
  const before = felt.length;
  hold('back');
  assert.deepEqual([text.length, felt.length - before], [8 * 2, 2]);
  advance(200);
  const left = text;
  assert.ok(left.length < 7 * 2 && left.length > 0, left);
  controller.up(0);
  advance(500);
  assert.equal(text, left);
  assert.ok(view.emoji);
});

test('swipes up and down on backspace mean the same among the emoji', () => {
  swipe('back', -30, 0);
  swipe('back', 0, -30);
  swipe('back', 0, 30);
  assert.deepEqual(calls, ['enter', 'hide']);
});

test('the search key looks for emoji, and an empty place between the keys does nothing', () => {
  swipe('back', -30, 0);
  const [x, y] = place('back');
  controller.down(1, x, y - view.boardHeight / view.layout.rows, clock);
  controller.up(1);
  assert.equal(view.search, null);
  assert.ok(view.emoji);
  tap('search');
  assert.equal(view.search?.text, '');
});

test('the user chooses among three sets of icons', () => {
  start({ ...defaultSettings(), action: 'agent' });
  const icons = (): string[] => ['shift', 'back', 'action'].map((kind) => view.faces[view.layout.keys.findIndex((key) => key.kind === kind)].icon);
  tap('a');
  assert.deepEqual(icons(), ['shift', 'backspace', 'agent']);
  controller.choose('icons', 1);
  assert.equal(saved.icons, 'tone');
  assert.deepEqual(icons(), ['shift_tone', 'backspace_tone', 'agent_tone']);
  controller.choose('icons', 2);
  assert.deepEqual(icons(), ['shift_arrow', 'backspace_arrow', 'agent']);
  tap('shift');
  assert.equal(icons()[0], 'shift_on_arrow');
});

test('the last used emoji come first the next time, once each, and the open panel does not move', () => {
  swipe('back', -30, 0);
  const before = view.emoji?.recent;
  controller.pickEmoji('🦄');
  controller.pickEmoji('🐸');
  controller.pickEmoji('🦄');
  assert.deepEqual(view.emoji?.recent, before);
  tap('layer');
  swipe('back', -30, 0);
  assert.deepEqual(view.emoji?.recent.slice(0, 3), ['🦄', '🐸', defaultSettings().emojis[0]]);
  for (const emoji of EMOJI_GROUPS[1].emojis) controller.pickEmoji(emoji);
  controller.save();
  assert.equal(saved.emojis.length, 32);
});

test('every emoji is offered once', () => {
  const all = EMOJI_GROUPS.flatMap(({ emojis }) => emojis);
  assert.ok(all.length > 1800);
  assert.equal(new Set(all).size, all.length);
  for (const emoji of defaultSettings().emojis) assert.ok(all.includes(emoji), emoji);
});

test('the skin tone applies to people only, also inside joined emoji', () => {
  start({ ...defaultSettings(), skinTone: 3 });
  swipe('back', -30, 0);
  ['👍', '🎉', '✌️', '🤷‍♀️'].forEach((emoji) => controller.pickEmoji(emoji));
  assert.equal(text, '👍🏽🎉✌🏽🤷🏽‍♀️');
});

test('a two-finger swipe moves the keys to one side and back', () => {
  const both = (dx: number): void => {
    press(1, [120, 60]);
    advance(20);
    press(2, [240, 60]);
    controller.move(1, 120 + dx, 60);
    controller.move(2, 240 + dx, 60);
    controller.up(1);
    controller.up(2);
  };
  both(-40);
  assert.deepEqual([view.left, view.right, text], [0, 72, '']);
  tap('p');
  assert.equal(text, 'P');
  both(40);
  assert.deepEqual([view.left, view.right], [0, 0]);
  both(40);
  assert.deepEqual([view.left, view.right], [72, 0]);
  press(0, [20, 60]);
  controller.up(0);
  assert.deepEqual([view.left, view.right, text], [0, 0, 'P']);
});

test('one finger of a fast pair may swipe while the other taps', () => {
  press(1, place('h'));
  press(2, place('g'));
  const [x, y] = place('g');
  controller.move(2, x + 30, y);
  controller.up(2);
  controller.up(1);
  assert.equal(text, 'H ');
});

test('the agent and talk keys say that they are not connected', () => {
  start({ ...defaultSettings(), action: 'agent' });
  tap('action');
  assert.match(view.notice, /agent is not connected/);
  hold('space');
  assert.match(view.notice, /Voice typing is not connected/);
  controller.up(0);
  tap('a');
  assert.equal(view.notice, '');
  assert.equal(text, 'A');
});

test('the space key corrects like a swipe to the right', () => {
  tap(...'hwllo', 'space', ...'wrold', 'space', 'space');
  assert.equal(text, 'Hello world. ');
});

test('an unfolded screen splits the keys and both G and V keys type', () => {
  width = UNFOLDED.width;
  controller.setScreen(UNFOLDED);
  for (const letter of ['g', 'v']) {
    const places = spots(letter);
    assert.equal(places.length, 2);
    assert.ok(places[0][0] < 400 && places[1][0] > 600);
    for (const spot of places) {
      press(0, spot);
      controller.up(0);
    }
  }
  assert.equal(text, 'Ggvv');
  controller.setScreen(PHONE);
  width = PHONE.width;
  assert.equal(spots('g').length, 1);
});

test('settings change in the keyboard and are saved', () => {
  hold('layer');
  controller.up(0);
  assert.equal(row('All words').value, '0');
  choose('Bottom row', 'action button only');
  assert.equal(saved.bottomRow, false);
  assert.equal(row('Bottom row').value, 'action button only');
  choose('Done');
  assert.ok(!view.layout.keys.some((key) => key.kind === 'space'));
  assert.equal(view.boardHeight, 3 * 52);
});

test('the bar shows three suggestions and always the chosen one', () => {
  tap(...'ther', 'space');
  for (let i = 0; i < 6; i++) {
    advance(1000);
    const { words, index } = view.options;
    assert.ok(words.length <= 3 && text.endsWith(`${words[index]} `), `${text}: ${words} ${index}`);
    swipe('g', 0, 30);
  }
});

test('typed words are counted', () => {
  tap(...'hwllo', 'space', ...'the', 'space');
  controller.save();
  assert.deepEqual([saved.counts.words, saved.counts.corrected, saved.counts.letters], [2, 1, 8]);
});

test('number fields open with symbols', () => {
  controller.open('symbols');
  tap('1', '2');
  assert.equal(text, '12');
  tap('layer');
  assert.ok(view.layout.keys.some((key) => key.label === 'q'));
});

test('a finger that leans while the other lifts keeps both actions in order', () => {
  press(1, place('h'));
  press(2, place('e'));
  const [x, y] = place('h');
  controller.move(1, x + 30, y);
  controller.up(2);
  controller.up(1);
  advance(500);
  assert.equal(text, ' E');
});

test('fingers that swipe apart are two swipes, not one-handed mode', () => {
  tap(...'hi');
  press(1, place('d'));
  press(2, place('k'));
  controller.move(1, place('d')[0] - 30, place('d')[1]);
  controller.move(2, place('k')[0] + 30, place('k')[1]);
  controller.up(1);
  controller.up(2);
  assert.deepEqual([view.left, view.right], [0, 0]);
  assert.equal(text, ' ');
});

test('a second finger that swipes up beside a resting one types both', () => {
  tap('h');
  press(1, place('i'));
  press(2, place('back'));
  const [x, y] = place('back');
  controller.move(2, x, y - 30);
  controller.up(2);
  controller.up(1);
  assert.equal(text, 'Hi');
  assert.deepEqual(calls, ['enter']);
});

test('settings in the place of the keys ignore touches and hide suggestions', () => {
  startOn({ width: 780, height: 360, halfFolded: false });
  tap(...'hwllo');
  hold('layer');
  controller.up(0);
  assert.deepEqual(view.options.words, []);
  press(0, [180, 60]);
  controller.move(0, 100, 60);
  controller.up(0);
  assert.equal(text, 'Hwllo');
});

test('an empty line gives a shortcut that removes', () => {
  hold('layer');
  controller.up(0);
  controller.choose(row('New shortcut').id, 0);
  assert.match(view.notice, /remove its shortcut/);
  assert.match(labels(), /copy/);
  tap('c');
  assert.equal(saved.shortcuts.c, undefined);
  swipe('c', 0, 30);
  assert.deepEqual(calls, []);
});

test('letters can be rearranged per language and still correct typing', () => {
  start(withGerman());
  tap(...'hwll');
  hold('layer');
  controller.up(0);
  choose('Languages');
  choose('English', 'DVORAK');
  assert.deepEqual(saved.letters, { en: 'dvorak', de: 'qwertz' });
  choose('Done');
  choose('Done');
  tap('o', 'space');
  assert.equal(text, 'Hello ');
  tap(...'wrold', 'space');
  assert.equal(text, 'Hello world ');
  swipe('shift', 0, -30);
  assert.equal(view.layout.keys.find((key) => key.y === 0 && key.x === 5)?.label, 'z');
});

test('the theme changes at once and is saved', () => {
  const flat = view.palette;
  hold('layer');
  controller.up(0);
  choose('Theme');
  openTab('Classic');
  pickTheme('Keys');
  assert.equal(saved.theme, 'keys');
  assert.notDeepEqual(view.palette, flat);
  const light = view.palette;
  controller.setSystemDark(true);
  assert.notDeepEqual(view.palette, light);
  choose('Done');
  hold('layer');
  controller.up(0);
  choose('Light or dark', 'light');
  assert.deepEqual(view.palette, light);
  choose('Done');
  tap('a');
  assert.equal(text, 'A');
});

function openSetting(title: string): void {
  hold('layer');
  controller.up(0);
  choose(title);
}

test('a picture of a theme has the colours that its keys get, and the chosen one is marked', () => {
  openSetting('Theme');
  openTab('Deep');
  assert.ok(!tiles().some(({ isChosen }) => isChosen));
  for (const { title } of tiles()) {
    pickTheme(title);
    const [picture] = tiles().filter(({ isChosen }) => isChosen);
    const { board, key, special, ink } = view.palette;
    assert.deepEqual([picture.title, picture.board, picture.key, picture.special, picture.ink], [title, board, key, special, ink]);
  }
});

test('the pictures follow the phone to the dark mode', () => {
  openSetting('Theme');
  const [light] = tiles();
  controller.setSystemDark(true);
  assert.notDeepEqual(tiles()[0].board, light.board);
});

test('another tap on my colour or another photo keeps the key layout', () => {
  start({ ...defaultSettings(), theme: 'color', keyLayout: 'pill' });
  openSetting('Theme');
  pickTheme('My colour');
  assert.deepEqual([saved.hue, saved.keyLayout], [210, 'pill']);
  controller.photoChosen('file://one.jpg');
  assert.equal(saved.keyLayout, 'theme');
  start({ ...defaultSettings(), theme: 'photo', keyLayout: 'pill' });
  controller.photoChosen('file://two.jpg');
  assert.deepEqual([saved.photo, saved.keyLayout], ['file://two.jpg', 'pill']);
});

test('the theme picker opens at the group of the theme and reaches every theme in two taps', () => {
  openSetting('Theme');
  assert.ok(tiles().some(({ title }) => title === 'Teal'));
  const names = view.page?.tabs?.names ?? [];
  const themes = names.flatMap((name) => {
    openTab(name);
    return tiles().map(({ title }) => title);
  });
  assert.deepEqual(themes.sort(), THEME_NAMES.map(themeLabel).sort());
  assert.equal(saved.theme, 'teal');
});

test('the key layout changes the keys and keeps the colours; a chosen theme brings its own', () => {
  const hasKeys = (): boolean => view.faces[view.layout.keys.findIndex(({ label }) => label === 'q')].color !== '';
  assert.equal(hasKeys(), true);
  const { board, ink } = view.palette;
  openSetting('Key layout');
  choose('Key layout', 'flat');
  assert.equal(hasKeys(), false);
  choose('Key layout', 'pill');
  choose('Done');
  assert.ok(hasKeys());
  assert.deepEqual([view.palette.board, view.palette.ink, view.palette.radius], [board, ink, 19]);
  openSetting('Theme');
  openTab('Deep');
  pickTheme('Storm');
  choose('Done');
  assert.deepEqual([saved.theme, saved.keyLayout, view.palette.radius], ['storm', 'theme', 3]);
});

test('my colour changes with every further tap', () => {
  openSetting('Theme');
  openTab('Classic');
  const seen = new Set<string>();
  for (let i = 0; i < 12; i++) {
    pickTheme('My colour');
    seen.add(view.palette.board[0]);
  }
  assert.equal(seen.size, 12);
  assert.equal(saved.theme, 'color');
});

test('my photo asks for a picture first, then keeps it', () => {
  openSetting('Theme');
  openTab('Classic');
  pickTheme('My photo');
  assert.deepEqual(calls, ['photo']);
  assert.equal(saved.theme, 'teal');
  controller.photoChosen('file://me.jpg');
  assert.deepEqual([saved.theme, view.photo, view.palette.backdrop], ['photo', 'file://me.jpg', 'photo']);
  pickTheme('Flat');
  pickTheme('My photo');
  assert.deepEqual([calls.length, saved.theme], [1, 'photo']);
  pickTheme('My photo');
  assert.equal(calls.length, 2);
});

test('pasted texts are listed, inserted again and removed', () => {
  swipe('layer', 0, -30);
  tap('Paste');
  assert.deepEqual(calls, ['read clipboard']);
  controller.pasted('first text', true);
  controller.pasted('a much longer second text for the list', true);
  controller.pasted('secret', false);
  assert.deepEqual(saved.clips, ['a much longer second text for the list', 'first text']);
  text = '';
  assert.match(labels(), /a much longer secon…/);
  tap('first text');
  assert.equal(text, 'first text');
  swipe('first text', -40, 0);
  assert.deepEqual(saved.clips, ['a much longer second text for the list']);
  tap('Done', 'a');
  assert.equal(text, 'first texta');
});

test('two fingers down hide the bottom row, up bring it back', () => {
  const both = (dy: number): void => {
    press(1, [120, 90]);
    advance(20);
    press(2, [240, 90]);
    controller.move(1, 120, 90 + dy);
    controller.move(2, 240, 90 + dy);
    controller.up(1);
    controller.up(2);
  };
  both(40);
  assert.equal(saved.bottomRow, false);
  assert.ok(!view.layout.keys.some((key) => key.kind === 'space'));
  both(-40);
  assert.equal(saved.bottomRow, true);
  assert.equal(text, '');
});

test('holding the space bar and sliding moves the cursor', () => {
  const [x, y] = place('space');
  press(0, [x, y]);
  advance(400);
  controller.move(0, x - 20, y);
  controller.up(0);
  assert.deepEqual(calls, ['move -2']);
  assert.equal(text, '');
});

test('a pop-up shows the pressed letter above the finger, inside the screen', () => {
  const [x, y] = spots('q')[0];
  controller.down(1, x, y, clock);
  assert.equal(view.popUp?.label, 'Q');
  assert.equal(view.popUp?.left, 0);
  assert.equal(view.popUp?.top, -44);
  assert.ok(view.stripHeight >= 44);
  controller.up(1);
  assert.equal(view.popUp, null);
  start({ ...defaultSettings(), popUps: false });
  controller.down(1, x, y, clock);
  assert.equal(view.popUp, null);
});

test('the bar offers shortcuts in place of suggestions', () => {
  start({ ...defaultSettings(), bar: 'shortcuts' });
  tap(...'hwllo');
  assert.deepEqual(view.options.words.slice(0, 3), ['undo', '😂', '❤️']);
  controller.tapBar(1);
  assert.equal(text, 'Hwllo😂');
  controller.tapBar(0);
  assert.equal(text, 'Hwllo');
});

test('the shift key has a picture for each of its states', () => {
  const icon = () => view.faces[view.layout.keys.findIndex((key) => key.kind === 'shift')].icon;
  const seen = [icon()];
  for (let i = 0; i < 3; i++) {
    tap('shift');
    seen.push(icon());
  }
  assert.deepEqual(seen, ['shift_on', 'shift', 'shift_on', 'shift_lock']);
  hold('shift');
  controller.up(0);
  assert.equal(icon(), 'shift_exact');
  assert.equal(saved.corrects, false);
});

test('swipe length and hold time change what counts as a swipe or a hold', () => {
  for (const [swipeReach, distance] of [28, 36, 44].entries()) {
    start({ ...defaultSettings(), swipeReach, holdTime: 0 });
    tap(...'hwllo');
    swipe('g', distance - 1, 0);
    assert.doesNotMatch(text, / $/);
    start({ ...defaultSettings(), swipeReach });
    tap(...'hwllo');
    swipe('g', distance, 0);
    assert.equal(text, 'Hello ');
  }
});

test('a swipe length from an older version becomes the normal one', () => {
  assert.equal(defaultSettings().swipeReach, 0);
  for (const swipeLength of [0, 1, 2]) assert.equal(parseSettings(JSON.stringify({ swipeLength })).swipeReach, 0);
});

test('every option of every setting can be chosen and is shown', () => {
  hold('layer');
  controller.up(0);
  const rows = allRows().filter(({ options }) => options.length > 0);
  assert.ok(rows.length > 20);
  for (const { id, title, options } of rows) {
    for (const option of options) {
      choose(title, option);
      assert.equal(row(title).value, option, title);
    }
    assert.equal(changed(saved, id, options.length), undefined);
  }
});

test('without the bottom row the action button is in the bar and leads everywhere', () => {
  start({ ...defaultSettings(), bottomRow: false, action: 'agent' });
  const at: [number, number] = [PHONE.width - 10, -10];
  assert.equal(view.action?.face.icon, 'agent');
  press(0, at);
  assert.equal(view.action?.isPressed, true);
  assert.equal(view.pressed, null);
  controller.up(0);
  assert.match(view.notice, /agent is not connected/);
  press(0, at);
  advance(400);
  controller.up(0);
  choose('Action button', 'Enter');
  choose('Done');
  tap(...'hwllo');
  press(0, at);
  controller.up(0);
  assert.deepEqual([text, calls], ['Hello', ['enter']]);
  press(0, at);
  controller.move(0, at[0], at[1] - 40);
  controller.up(0);
  assert.ok(view.layout.keys.some((key) => key.kind === 'paste'));
});

test('a tap on the corner of the symbols opens the second page, which stays open while symbols are typed', () => {
  tap('layer', 'page', '[', '%', ']');
  assert.equal(text, '[%]');
  tap('page', '1');
  assert.equal(text, '[%]1');
  tap('page', 'layer');
  assert.match(labels(), /q w e/);
});

test('closing brackets of the second page stand directly after a corrected word', () => {
  for (const [open, close] of ['[]', '{}']) {
    start(defaultSettings());
    tap('layer', 'page', open, 'layer', ...'hwllo', 'space', 'layer', 'page', close);
    assert.equal(text.toLowerCase(), `${open}hello${close}`);
  }
});

test('swipes on the corner go through the letters and both pages of symbols, and back', () => {
  const corner = (dx: number): void => swipe(view.layout.keys.some(({ kind }) => kind === 'page') ? 'page' : 'shift', dx, 0);
  const seen = (dx: number): string[] => ['1', '{', 'q'].map(() => {
    corner(dx);
    return ['1', '{', 'q'].find((label) => spots(label).length > 0) ?? '';
  });
  assert.deepEqual(seen(30), ['1', '{', 'q']);
  assert.deepEqual(seen(-30), ['{', '1', 'q']);
});

test('the corner of the symbols keeps the other swipes and the hold of shift', () => {
  start(withGerman());
  tap('layer');
  hold('page');
  controller.up(0);
  assert.equal(saved.corrects, false);
  swipe('page', 0, 30);
  assert.deepEqual(calls, ['switch']);
  tap('page');
  swipe('page', 0, -30);
  assert.match(labels(), /Deutsch/);
});

test('below accents a tap on shift still changes their case and a swipe opens the second page', () => {
  start({ ...defaultSettings(), letters: { fr: 'azerty' } });
  tap('layer');
  assert.match(labels(), /É È Ê/);
  tap('shift');
  assert.match(labels(), /é è ê/);
  swipe('shift', 30, 0);
  tap('{');
  assert.equal(text, '{');
});

test('without the bottom row swipes on the corner reach both pages of symbols', () => {
  start({ ...defaultSettings(), bottomRow: false });
  swipe('shift', 30, 0);
  swipe('layer', 30, 0);
  tap('{');
  assert.equal(text, '{');
  swipe('layer', -30, 0);
  tap('1');
  assert.equal(text, '{1');
  swipe('layer', 30, 0);
  tap('layer');
  assert.match(labels(), /q w e/);
});

test('swiping right on the layer key leads from the second page to the letters', () => {
  tap('layer', 'page');
  swipe('layer', 40, 0);
  assert.match(labels(), /Q W E/);
});

test('a new shortcut keeps waiting for its key on the second page of symbols', () => {
  tap(...'zorg');
  openSetting('New shortcut');
  tap('layer', 'page', '{', 'layer');
  assert.deepEqual([text, view.notice], ['Zorg', WAITING]);
});

test('without the bottom row symbols still lead back to the letters', () => {
  start({ ...defaultSettings(), bottomRow: false });
  swipe('shift', 30, 0);
  assert.match(labels(), /ABC/);
  tap('layer');
  assert.match(labels(), /Q W E/);
});

test('each action of the action button does what it says', () => {
  const does = (action: Settings['action']): void => {
    start({ ...withGerman(), action });
    tap(...'hwllo', 'space', 'action');
  };
  does('undo');
  assert.equal(text, 'Hwllo');
  does('hide');
  assert.deepEqual(calls, ['hide']);
  does('emoji');
  assert.ok(view.emoji);
  does('settings');
  assert.equal(view.page?.title, 'Settings');
  does('symbols');
  assert.match(labels(), /1 2 3/);
  does('clipboard');
  assert.ok(view.layout.keys.some((key) => key.kind === 'paste'));
  does('language');
  assert.match(labels(), /Deutsch/);
});

test('turning the current language off stores the one that is written then', () => {
  swipe('shift', 0, -30);
  openSetting('Languages');
  choose('Deutsch', 'off');
  assert.equal(saved.language, 'en');
  assert.deepEqual(saved.letters, { en: 'qwerty' });
  choose('Deutsch', 'QWERTZ');
  assert.equal(saved.language, 'en');
});

test('a stored language that is unknown or turned off gives way to the first one that is on', () => {
  const letters = { de: 'qwertz', fr: 'azerty' };
  const read = (language?: string): string => parseSettings(JSON.stringify({ letters, language })).language;
  assert.deepEqual([read('fr'), read('en'), read('later'), read()], ['fr', 'de', 'de', 'de']);
  assert.equal(parseSettings('{"theme":"sunset"}').language, 'en');
});

test('days that are older than 30 calendar days leave the storage when the keyboard closes', () => {
  const days = ['2026-01-05', '2026-11-08', '2026-11-09', '2026-12-08'].map((day) => ({ day, words: 5 }));
  start({ ...defaultSettings(), days });
  controller.save();
  assert.deepEqual(saved.days.map(({ day }) => day), ['2026-11-09', '2026-12-08']);
});

test('words are counted per day for a month', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, words: i + 1 }));
  start({ ...defaultSettings(), days });
  type('hello', 'the');
  controller.save();
  assert.deepEqual(saved.days, [...days.slice(8), { day: '2026-12-08', words: 2 }]);
  hold('layer');
  controller.up(0);
  openTab('Statistics');
  assert.deepEqual(view.page?.sections[0].bars.map(({ label, value }) => `${label} ${value}`), ['We 0', 'Th 0', 'Fr 0', 'Sa 0', 'Su 0', 'Mo 0', 'Tu 2']);
});

test('settings from an older version keep their values and get the new ones', () => {
  const old = parseSettings('{"theme":"sunset","numberRow":true}');
  assert.deepEqual(old, { ...defaultSettings(), theme: 'sunset', numberRow: true, hasChosenLanguage: true, hasSwiped: true });
  assert.deepEqual(parseSettings(JSON.stringify(old)), old);
  assert.equal(parseSettings('{"theme":"sunset","revises":"letter"}').theme, 'sunset');
  const letters = { en: 'dvorak', de: 'qwertz' };
  assert.deepEqual(parseSettings(JSON.stringify({ letters })).letters, letters);
});

test('a stored choice that this version does not know becomes the usual one, and the rest stays', () => {
  const usual = defaultSettings();
  const kept = { ...usual, theme: 'sunset', keyLayout: 'pill', action: 'emoji', size: 4, swipeReach: 2, holdTime: 0, numberRow: true };
  assert.deepEqual(parseSettings(JSON.stringify(kept)), kept);
  const unknown = {
    theme: ['later', usual.theme], keyLayout: ['later', 'theme'], action: ['later', usual.action],
    size: [5, usual.size], swipeReach: [3, usual.swipeReach], holdTime: [-1, usual.holdTime], deleteSpeed: [3, usual.deleteSpeed],
    letters: [{ fr: 'later', de: 'qwerty', later: 'qwerty' }, { fr: 'azerty', de: 'qwerty' }],
    scheme: ['later', usual.scheme], split: ['later', usual.split], hand: ['later', usual.hand], bar: ['later', usual.bar], lift: [3, usual.lift],
    vibration: ['later', usual.vibration], skinTone: [6, usual.skinTone],
    shortcuts: [{ c: { kind: 'action', action: 'later' }, x: { kind: 'action', action: 'cut' } }, { x: { kind: 'action', action: 'cut' } }],
  };
  for (const [field, [later, expected]] of Object.entries(unknown)) {
    const read = parseSettings(JSON.stringify({ ...kept, [field]: later }));
    assert.deepEqual(read, { ...kept, letters: usual.letters, [field]: expected, language: field === 'letters' ? 'de' : 'en' }, field);
    start(read);
    tap('a');
    assert.equal(text, 'A', field);
    assert.deepEqual(felt, ['light'], field);
    hold('layer');
    controller.up(0);
    const choices = allRows().filter(({ kind }) => kind === 'choice');
    assert.ok(choices.length > 10);
    for (const { title, value, options } of choices) assert.ok(options.includes(value), `${field}: ${title} is ${value}`);
  }
  assert.deepEqual(parseSettings('{"letters":{"later":"qwerty"}}').letters, usual.letters);
  assert.deepEqual(parseSettings('{"letters":{"fr":"azerty"}}').letters, { fr: 'azerty' });
});

test('a panel keeps the height of the letters, and its empty space does nothing', () => {
  const { boardHeight } = view;
  swipe('layer', 0, -30);
  assert.equal(view.boardHeight, boardHeight);
  controller.down(1, 20, boardHeight - 10, clock);
  assert.equal(view.pressed, null);
  controller.up(1);
  assert.deepEqual(calls, []);
  tap('Paste');
  assert.deepEqual(calls, ['read clipboard']);
});

test('a private field leaves no trace in the statistics', () => {
  const session = new Session(native, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), [], { learned: () => {}, committed: () => {} });
  session.start('', PLAIN_FIELD);
  const nothing = () => {};
  const own = new Controller(session, {
    edit: nothing, act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, choosePhoto: nothing, fetchWords: nothing, paste: nothing,
    vibrate: nothing, click: nothing, save: (settings) => { saved = settings; }, now: () => new Date(0),
  }, EN, defaultSettings(), () => nothing, nothing);
  own.setScreen(PHONE);
  for (const x of [20, 90, 200]) {
    own.down(1, x, 20, 0);
    own.up(1);
  }
  own.save();
  assert.deepEqual(saved, defaultSettings());
});

test('a language is turned on with a layout, and the shift key goes through those that are on', () => {
  start(withGerman());
  openSetting('Languages');
  choose('Français', 'AZERTY');
  assert.deepEqual(saved.letters, { en: 'qwerty', de: 'qwertz', fr: 'azerty' });
  choose('Done');
  assert.match(row('Languages').value, /^English, Deutsch, Français$/);
  choose('Done');
  const seen = [1, 2, 3].map(() => {
    swipe('shift', 0, -30);
    return session.currentLanguage();
  });
  assert.deepEqual(seen, ['de', 'fr', 'en']);
});

test('a language that is turned off is left, and the last one stays', () => {
  swipe('shift', 0, -30);
  openSetting('Languages');
  choose('Deutsch', 'off');
  assert.deepEqual(saved.letters, { en: 'qwerty' });
  assert.equal(session.currentLanguage(), 'en');
  choose('English', 'off');
  assert.deepEqual(saved.letters, { en: 'qwerty' });
});

test('the keyboard starts in the language that was written last', () => {
  start({ ...defaultSettings(), language: 'fr', letters: { en: 'qwerty', fr: 'azerty' } });
  assert.deepEqual([session.currentLanguage(), view.faces[0].label.toLowerCase()], ['fr', 'a']);
  swipe('shift', 0, -45);
  assert.deepEqual([session.currentLanguage(), saved.language], ['en', 'en']);
  swipe('shift', 0, -45);
  start(saved);
  assert.equal(session.currentLanguage(), 'fr');
  hold('layer');
  controller.up(0);
  choose('Languages');
  choose('Français', 'off');
  assert.deepEqual([session.currentLanguage(), saved.language], ['en', 'en']);
});

test('a held key and the row of accents give the accents of the language', () => {
  start({ ...defaultSettings(), letters: { es: 'qwerty' } });
  tap('a');
  hold('n');
  controller.up(0);
  assert.equal(text, 'Añ');
  openDictionary();
  choose('Add a word');
  tap('n', 'layer', 'é');
  assert.equal(view.notice, 'New word: né');
  tap('space');
  assert.deepEqual([wordsOnPage(), text], [['né'], 'Añ']);
});

test('a letter without a key is written from the symbols, which then close', () => {
  start({ ...defaultSettings(), letters: { fr: 'azerty' } });
  tap('layer');
  assert.match(labels(), /É È Ê/);
  tap('é');
  assert.equal(text, 'É');
  tap(...'te');
  swipe('g', 30, 0);
  assert.equal(text, 'Été ');
  tap('layer');
  assert.match(labels(), /é è ê/);
  assert.equal(view.bandRow, 2);
  assert.equal(saved.counts.letters, 0);
  controller.save();
  assert.equal(saved.counts.letters, 3);
});

test('the row of accents swipes like the other keys and waits while a shortcut gets its key', () => {
  start({ ...defaultSettings(), letters: { fr: 'azerty' } });
  tap(...'il', 'layer');
  swipe('é', 30, 0);
  assert.equal(text, 'Il ');
  swipe('é', -30, 0);
  assert.equal(text, '');
  tap('layer', ...'il');
  openSetting('New shortcut');
  tap('layer', 'é');
  assert.equal(text, 'Il');
  assert.match(view.notice, /Tap a key for “Il”/);
});

test('an accent in a private field leaves its numbers and symbols open', () => {
  start({ ...defaultSettings(), letters: { fr: 'azerty' } });
  session.start('', PLAIN_FIELD);
  controller.open('symbols');
  tap('é', '1');
  assert.equal(text, 'é1');
});

test('a word with a typed accent is not changed to the one without', () => {
  start({ ...defaultSettings(), letters: { fr: 'azerty' } });
  tap(...'il', 'space', 'n', 'layer', 'é', 'space');
  assert.equal(text, 'Il né ');
});

test('a Spanish question starts with a capital after its opening mark', () => {
  start({ ...defaultSettings(), letters: { es: 'qwerty' } });
  tap('layer', '¿', ...'como');
  swipe('g', 30, 0);
  assert.equal(text, '¿Cómo ');
  tap('layer', '¿', ...'como');
  swipe('g', 30, 0);
  assert.equal(text, '¿Cómo ¿cómo ');
});

test('a pop-up is centred above its key, also with free space on one side', () => {
  for (const hand of ['both', 'left', 'right'] as const) {
    start({ ...defaultSettings(), hand });
    const [x, y] = spots('v')[0];
    controller.down(1, x, y, clock);
    const { popUp } = view;
    assert.ok(popUp);
    assert.ok(Math.abs(popUp.left + popUp.width / 2 - x) < 0.01, `${hand}: ${popUp.left + popUp.width / 2} above ${x}`);
    assert.ok(Math.abs(popUp.top + popUp.height + view.boardHeight / view.layout.rows / 2 - y) < 0.01, hand);
    controller.up(1);
  }
});

test('the strip lies behind the middle letters, with and without the number row', () => {
  const rowOf = (label: string) => view.layout.keys.find((key) => key.label === label)?.y;
  assert.equal(view.bandRow, rowOf('g'));
  start({ ...defaultSettings(), numberRow: true });
  assert.equal(view.bandRow, rowOf('g'));
  tap('layer');
  assert.equal(view.bandRow, 1);
  start({ ...defaultSettings(), highlightsRow: false });
  assert.equal(view.bandRow, -1);
});

test('a tap on the bar writes the word that is shown there, also after scrolling', () => {
  tap(...'thet');
  const [first] = view.options.words;
  for (let i = 0; i < 9 && view.options.words[0] === first; i++) {
    swipe('g', 0, 30);
    advance(1000);
  }
  const { words } = view.options;
  assert.notEqual(words[0], first);
  controller.tapBar(0);
  assert.equal(text, `${words[0]} `);
  controller.tapBar(9);
  assert.equal(text, `${words[0]} `);
});

test('marks take the place of the shortcut bar while the full stop key is held', () => {
  start({ ...defaultSettings(), bar: 'shortcuts', periodKey: true });
  hold('period');
  assert.equal(view.options.words[0], '.');
  controller.up(0);
  assert.equal(view.options.words[0], 'undo');
});

test('split keys teach the distance to the nearer one of two equal keys', () => {
  controller.setScreen(UNFOLDED);
  width = UNFOLDED.width;
  const unit = width / view.layout.columns;
  const touch = (label: string, nth: number) => {
    const [x, y] = spots(label)[nth];
    controller.down(1, x + 0.2 * unit, y, clock);
    controller.up(1);
    advance(50);
  };
  for (let i = 0; i < 5; i++) {
    touch('d', 0);
    touch('o', 0);
    touch('g', i % 2);
    swipe('h', 30, 0);
  }
  controller.save();
  width = PHONE.width;
  assert.ok(saved.touch.all.touches >= 15, JSON.stringify(saved.touch.all));
  assert.ok(Math.abs(saved.touch.all.x - 0.2) < 0.01 && Math.abs(saved.touch.all.y) < 0.01, JSON.stringify(saved.touch.all));
});

/** A point just inside the left edge of a key. */
function leftEdge(label: string): [number, number] {
  const [x, y] = place(label);
  return [x - 0.45 * (width / view.layout.columns), y];
}

function tapAt(point: [number, number]): void {
  press(0, point);
  controller.up(0);
  advance(40);
}

test('a border tap gives the likelier letter only while touch zones are on, and the drawn key is the typed one', () => {
  tap(...'th');
  press(0, leftEdge('r'));
  assert.equal(view.pressed?.label, 'e');
  controller.up(0);
  assert.equal(text, 'The');
  start({ ...defaultSettings(), touchZones: false });
  tap(...'th');
  tapAt(leftEdge('r'));
  assert.equal(text, 'Thr');
});

/** A point inside a key, up to half a key above (-) or below (+) its middle. */
function offMiddle(label: string, dy: number): [number, number] {
  const [x, y] = place(label);
  return [x, y + dy * (view.boardHeight / view.layout.rows)];
}

test('a tap anywhere on a digit or the full stop key writes that key, also beside a likely letter', () => {
  for (const dy of [-0.45, 0.22, 0.45]) {
    for (const digit of '1234567890') {
      start({ ...defaultSettings(), numberRow: true });
      tapAt(offMiddle(digit, dy));
      assert.equal(text, digit, `${digit} at ${dy}`);
    }
    start({ ...defaultSettings(), periodKey: true });
    tap('i');
    tapAt(offMiddle('period', dy));
    assert.equal(text, 'I.', `full stop at ${dy}`);
  }
});

test('a private field gets the letter under the finger, and a text field the likelier one', () => {
  for (const [rules, written] of [[TEXT_FIELD, 'The'], [PLAIN_FIELD, 'thr']] as const) {
    start(defaultSettings());
    session.start('', rules);
    controller.open('letters');
    tap(...'th');
    tapAt(leftEdge('r'));
    assert.equal(text, written);
  }
});

test('a private field gets the pinyin letter under the finger, and a text field the likelier start of a syllable', () => {
  for (const [rules, written] of [[TEXT_FIELD, 'd'], [PLAIN_FIELD, 'f']] as const) {
    library = LIBRARY;
    start({ ...defaultSettings(), language: 'zh', letters: { zh: 'qwerty' } });
    session.start('', rules);
    controller.open('letters');
    tapAt(leftEdge('f'));
    assert.equal(text, written);
  }
});

test('a new shortcut goes to the key under the finger, not to the likelier letter', () => {
  tap(...'th');
  openSetting('New shortcut');
  tapAt(leftEdge('r'));
  assert.deepEqual(saved.shortcuts.r, { kind: 'text', text: 'Th' });
});

test('a shortcut may be a single character', () => {
  tap('x');
  openSetting('New shortcut');
  assert.equal(view.notice, 'Tap a key for “X”');
  tap('q');
  assert.equal(view.notice, 'Swipe down on q for “X”');
});

test('a learned aim moves touches only while learning is on', () => {
  const touch = { all: { x: 0.4, y: 0, touches: 200 }, letters: {} };
  const right = (label: string): [number, number] => {
    const [x, y] = place(label);
    return [x + 0.6 * (width / view.layout.columns), y];
  };
  for (const [learnsTouch, letter] of [[true, 'D'], [false, 'F']] as const) {
    start({ ...defaultSettings(), touch, learnsTouch, touchZones: false });
    tapAt(right('d'));
    assert.equal(text, letter);
  }
});

test('sliding on the held full stop key stops at the first and the last mark', () => {
  for (const [slide, mark] of [[-400, '.'], [400, '…'], [9, ',']] as const) {
    start({ ...defaultSettings(), periodKey: true });
    const [x, y] = place('period');
    hold('period');
    controller.move(0, x + slide, y);
    controller.up(0);
    assert.equal(text, mark);
  }
});

test('sliding on a held shift key does not move the cursor', () => {
  const [x, y] = place('shift');
  hold('shift');
  controller.move(0, x + 60, y);
  controller.up(0);
  assert.deepEqual(calls, []);
});

test('only a swipe to the left removes a pasted text', () => {
  controller.pasted('keep me', true);
  swipe('layer', 0, -30);
  for (const [dx, dy] of [[40, 0], [0, 40], [0, -40]]) swipe('keep me', dx, dy);
  assert.deepEqual(saved.clips, ['keep me']);
});

test('a pop-up at the right edge stays inside the screen', () => {
  press(0, place('p'));
  assert.ok(view.popUp);
  assert.equal(view.popUp.left + view.popUp.width, PHONE.width);
});

test('a notice from the app is shown until the next key', () => {
  controller.say('The clipboard has no text');
  assert.equal(view.notice, 'The clipboard has no text');
  tap('a');
  assert.equal(view.notice, '');
});

test('nothing runs any more after the keyboard is closed', () => {
  const [x, y] = place('o');
  press(0, [x, y]);
  controller.move(0, x, y - 30);
  advance(320);
  const written = text;
  controller.close();
  assert.deepEqual(timers, []);
  advance(1000);
  assert.equal(text, written);
});

function type(...words: string[]): void {
  for (const word of words) tap(...word, 'space');
}

test('sliding back from beyond the start of the text brings back only what the swipe deleted', () => {
  type('hello', 'world');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(3000);
  assert.equal(text, '');
  controller.move(0, x + 25, y);
  controller.up(0);
  assert.equal(text, 'Hello ');
});

for (const length of [30, 80, 200, 330]) test(`a swipe of ${length} vp to the left deletes one word, however long it is`, () => {
  type('hello', 'world', 'the', 'help');
  const [x, y] = place('p');
  press(0, [x, y]);
  for (let step = 1; step <= 10; step++) {
    advance(25);
    controller.move(0, x - (length * step) / 10, y);
  }
  controller.up(0);
  advance(2000);
  assert.equal(text, 'Hello world the ');
});

test('after the wait each further step to the left deletes a word, and sliding back brings them back', () => {
  type('hello', 'world', 'the', 'help', 'the');
  const [x, y] = place('p');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(640);
  assert.equal(text, 'Hello world the ');
  controller.move(0, x - 139, y);
  assert.equal(text, 'Hello world the ');
  controller.move(0, x - 140, y);
  assert.equal(text, 'Hello world ');
  controller.move(0, x - 60, y);
  assert.equal(text, 'Hello world the ');
  controller.move(0, x + 160, y);
  assert.equal(text, 'Hello world the help ');
  advance(2000);
  controller.up(0);
  assert.equal(text, 'Hello world the help ');
});

test('a swipe to the left that stays down keeps deleting words until the finger lifts', () => {
  type('hello', 'world', 'the', 'help');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 30, y);
  const seen = [0, 639, 1, 339, 1].map((time) => {
    advance(time);
    return text;
  });
  assert.deepEqual(seen, ['Hello world the ', 'Hello world the ', 'Hello world ', 'Hello world ', 'Hello ']);
  controller.up(0);
  advance(2000);
  assert.equal(text, 'Hello ');
});

test('words deleted by one long swipe are all counted', () => {
  type('hello', 'world', 'the');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 80, y);
  advance(640);
  controller.up(0);
  controller.save();
  assert.equal(saved.counts.deletedWords, 2);
});

test('each touch clicks and vibrates, and a gesture vibrates once more', () => {
  tap('a', 'back', 'shift');
  assert.deepEqual(heard, ['letter', 'delete', 'other']);
  assert.deepEqual(felt, ['light', 'light', 'light']);
  swipe('g', 30, 0);
  assert.deepEqual([heard.length, felt.length], [4, 5]);
});

test('sound and vibration can be turned off or made stronger', () => {
  start({ ...defaultSettings(), sound: false, vibration: 'off' });
  tap('a');
  assert.deepEqual([heard, felt], [[], []]);
  start({ ...defaultSettings(), sound: false, vibration: 'strong' });
  tap('a');
  assert.deepEqual([heard, felt], [[], ['strong']]);
});

test('German QWERTZ only swaps Z and Y; holding a vowel gives its umlaut', () => {
  start(withGerman());
  swipe('shift', 0, -30);
  const letters = view.layout.keys.filter(({ kind }) => kind === 'letter').map(({ label }) => label).join('');
  assert.equal(letters, 'qwertzuiopasdfghjklyxcvbnm');
  hold('u');
  assert.equal(view.popUp?.label, 'Ü');
  controller.up(0);
  assert.equal(text, 'Ü');
  tap('b');
  hold('s');
  controller.up(0);
  assert.equal(text, 'Übß');
});

test('sliding a held vowel moves the cursor and writes no umlaut', () => {
  swipe('shift', 0, -30);
  const [x, y] = place('o');
  press(0, [x, y]);
  advance(400);
  controller.move(0, x - 20, y);
  controller.up(0);
  assert.deepEqual([text, calls], ['', ['move -2']]);
});

test('a held letter without another letter stays as it is: in English, on a consonant, or as a shortcut', () => {
  hold('u');
  controller.up(0);
  assert.equal(text.toLowerCase(), '');
  swipe('shift', 0, -40);
  hold('b');
  controller.up(0);
  assert.equal(text, '');
  start({ ...defaultSettings(), holdsShortcut: true });
  swipe('shift', 0, -40);
  hold('a');
  controller.up(0);
  assert.equal(text, '');
});

test('a held S writes no ß where a capital belongs', () => {
  start(withGerman());
  swipe('shift', 0, -40);
  hold('s');
  controller.up(0);
  assert.equal(text, '');
  tap('a');
  hold('s');
  controller.up(0);
  assert.equal(text, 'Aß');
});

test('a long swipe to the left on backspace opens the emoji and deletes nothing', () => {
  type('hello', 'world');
  swipe('back', -200, 0);
  assert.notEqual(view.emoji, null);
  assert.equal(text, 'Hello world ');
});

test('a second finger ends the deleting of a finger that stays', () => {
  type('hello', 'world', 'the', 'help');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(200);
  const left = text;
  press(1, place('shift'));
  advance(1000);
  assert.equal(text, left);
});

test('swiping right on the layer key goes to the symbols and back', () => {
  swipe('layer', 40, 0);
  assert.ok(spots('1').length > 0);
  swipe('layer', 40, 0);
  assert.ok(spots('q').length > 0);
});

test('pages and boxes in the place of the keys have no action button, also without a bottom row', () => {
  start({ ...defaultSettings(), bottomRow: false });
  controller.setScreen({ width: PHONE.width, height: 330, halfFolded: false });
  controller.down(0, PHONE.width - 10, -10, clock);
  advance(500);
  controller.up(0);
  assert.equal(view.page?.title, 'Settings');
  assert.equal(view.action, null);
  choose('Theme');
  assert.equal(view.action, null);
});

/** Opens the page of the dictionary. */
function openDictionary(): void {
  openSetting('Dictionary');
  assert.equal(view.page?.title, 'Dictionary');
}

function wordsOnPage(): string[] {
  return (view.page?.sections ?? []).flatMap(({ rows }) => rows).filter(({ kind }) => kind === 'word').map(({ title }) => title);
}

/** Taps the word in the bar that is in the text. */
function tapWritten(): void {
  controller.tapBar(view.options.index);
}

test('a tap on the own word in the bar adds it to the dictionary, and another tap forgets it', () => {
  type('zorg');
  const seen = [1, 2, 3].map(() => {
    tapWritten();
    return [text, view.notice];
  });
  assert.deepEqual(seen, [['Zorg ', 'Added to dictionary: zorg'], ['Zorg ', 'Forgot from dictionary: zorg'], ['Zorg ', 'Added to dictionary: zorg']]);
  type('zorg');
  tapWritten();
  assert.deepEqual([text, view.notice], ['Zorg zorg ', 'Forgot from dictionary: zorg']);
});

test('a swipe up on the own word adds it to the dictionary, and further ones leave it there', () => {
  type('hwllo');
  swipe('g', 0, UP);
  assert.deepEqual([text, session.learnedWords()], ['Hwllo ', []]);
  for (const notice of ['Added to dictionary: hwllo', '']) {
    swipe('g', 0, UP);
    assert.deepEqual([text, view.notice, session.learnedWords()], ['Hwllo ', notice, ['hwllo']]);
  }
  tapWritten();
  assert.deepEqual([view.notice, session.learnedWords()], ['Forgot from dictionary: hwllo', []]);
});

test('a second swipe up adds the word that the first one finished, also without a bar', () => {
  start({ ...defaultSettings(), bar: 'off' });
  tap(...'zorg');
  swipe('g', 0, UP);
  assert.deepEqual([text, session.learnedWords()], ['Zorg ', []]);
  swipe('g', 0, UP);
  assert.deepEqual([text, view.notice, session.learnedWords()], ['Zorg ', 'Added to dictionary: zorg', ['zorg']]);
});

test('a kept word with digits, which may be a secret, leaves no count', () => {
  for (const [word, counts] of [['zorg', 1], ['zorg7', 0]] as const) {
    start({ ...defaultSettings(), numberRow: true });
    tap(...word);
    swipe('g', 0, UP);
    controller.save();
    assert.equal(saved.ownUses.length, counts, word);
  }
});

test('a swipe up adds no word that is known, and nothing in a private field', () => {
  type('hello');
  swipe('g', 0, UP);
  assert.deepEqual([text, view.notice, session.learnedWords()], ['Hello ', '', []]);
  session.start('', PLAIN_FIELD);
  controller.open('letters');
  tap(...'zorg');
  for (let i = 0; i < 3; i++) swipe('g', 0, UP);
  assert.deepEqual(session.learnedWords(), []);
});

test('the dictionary notice goes away by itself and leaves a newer notice alone', () => {
  type('zorg');
  tapWritten();
  advance(1000);
  assert.equal(view.notice, 'Added to dictionary: zorg');
  advance(1000);
  assert.equal(view.notice, '');
  tapWritten();
  controller.say('newer');
  advance(3000);
  assert.equal(view.notice, 'newer');
});

test('a swipe up on an unfinished word keeps it as typed and teaches nothing', () => {
  tap(...'hwllo');
  swipe('g', 0, -40);
  assert.deepEqual([text, view.options.words[view.options.index], session.learnedWords()], ['Hwllo ', 'Hwllo', []]);
});

test('a word is added by hand without touching the text', () => {
  tap(...'the');
  openDictionary();
  assert.deepEqual(wordsOnPage(), []);
  choose('Add a word');
  assert.equal(view.notice, 'New word: swipe right to add it, left to stop');
  tap('shift', 'k', 'a', 'i', 'x', 'back');
  assert.equal(view.notice, 'New word: Kai');
  swipe('g', 40, 0);
  assert.deepEqual([view.page?.title, wordsOnPage(), text], ['Dictionary', ['Kai'], 'The']);
  assert.deepEqual(calls, []);
});

test('stopping, or finishing without letters, adds nothing', () => {
  for (const stop of [() => swipe('g', -200, 0), () => tap('back'), () => tap('space')]) {
    openDictionary();
    choose('Add a word');
    stop();
    assert.deepEqual([view.page?.title, wordsOnPage(), text], ['Dictionary', [], '']);
    choose('Done');
    choose('Done');
  }
});

test('spelling a word ignores cursor slides, shortcuts and repeats, and takes marks inside a word', () => {
  openDictionary();
  choose('Add a word');
  const [x, y] = place('o');
  press(0, [x, y]);
  advance(400);
  controller.move(0, x + 40, y);
  controller.up(0);
  press(0, [x, y]);
  controller.move(0, x, y - 40);
  advance(1000);
  controller.up(0);
  assert.deepEqual([calls, text], [[], '']);
});

test('a new field ends the spelling of a word', () => {
  openDictionary();
  choose('Add a word');
  tap('k');
  controller.open('letters');
  tap('a');
  assert.deepEqual([text, view.notice], ['A', '']);
});

test('the dictionary is sorted by letter and a tap forgets a word', () => {
  for (const word of ['zorg', 'blorp', 'Arko', 'aflu']) {
    openDictionary();
    choose('Add a word');
    tap(...word.toLowerCase());
    swipe('g', 40, 0);
    choose('Done');
    choose('Done');
  }
  openDictionary();
  assert.deepEqual(view.page?.sections.slice(1).map(({ title }) => title), ['A', 'B', 'Z']);
  assert.deepEqual(wordsOnPage(), ['aflu', 'arko', 'blorp', 'zorg']);
  choose('blorp');
  assert.deepEqual(wordsOnPage(), ['aflu', 'arko', 'zorg']);
});

test('no key writes the date or the time, also with settings of an older version', () => {
  const older = JSON.stringify({ ...defaultSettings(), shortcuts: { d: { kind: 'moment', moment: 'date' }, l: { kind: 'text', text: 'x' } } });
  for (const settings of [defaultSettings(), parseSettings(older)]) {
    start(settings);
    swipe('d', 0, 40);
    swipe('t', 0, 40);
    assert.equal(text, '');
  }
  swipe('l', 0, 40);
  assert.equal(text, 'x');
});

test('a held letter is not written into the field that opens meanwhile', () => {
  swipe('shift', 0, -30);
  hold('a');
  controller.open('letters');
  assert.equal(text, '');
  controller.up(0);
  assert.equal(text, '');
});

test('a held letter comes before the letter of the next finger', () => {
  start(withGerman());
  swipe('shift', 0, -30);
  tap('g');
  hold('a');
  press(1, place('b'));
  controller.up(1);
  controller.up(0);
  assert.equal(text, 'Gäb');
});

test('a held mark comes before what the next finger does to the text', () => {
  const lift = (): void => controller.up(1);
  const slide = (dx: number, dy: number) => (): void => { const [x, y] = place('b'); controller.move(1, x + dx, y + dy); advance(330); };
  const nexts: [string, () => void, string, string][] = [
    ['b', lift, 'H.b', 'H?b'], ['b', slide(40, 0), 'H. ', 'H? '], ['b', slide(0, -40), 'H.b', 'H?b'],
    ['space', lift, 'H. ', 'H? '], ['back', lift, 'H', 'H'],
  ];
  for (const [key, next, ...written] of nexts) {
    for (const [nth, across] of [0, 20].entries()) {
      start({ ...defaultSettings(), periodKey: true });
      tap('h');
      const [x, y] = place('period');
      hold('period');
      controller.move(0, x + across, y);
      press(1, place(key));
      next();
      assert.equal(text, written[nth], key);
      controller.up(1);
      controller.up(0);
      assert.equal(text, written[nth], key);
    }
  }
});

test('a held mark comes before what the action button does to the text', () => {
  library = LIBRARY;
  const results = { enter: 'H.', undo: 'H', language: 'H.' } as const;
  for (const action of ['enter', 'undo', 'language'] as const) {
    start({ ...defaultSettings(), letters: { en: 'qwerty', zh: 'qwerty' }, periodKey: true, action });
    tap('h');
    hold('period');
    press(1, place('action'));
    controller.up(1);
    assert.equal(text, results[action], action);
    if (action === 'enter') assert.equal(textAtEnter, 'H.');
    controller.up(0);
    assert.equal(text, results[action], action);
  }
});

test('a touch that the system ends writes neither the held mark nor the held letter', () => {
  const ends: Record<string, () => void> = {
    cancel: () => controller.cancel(),
    'new screen': () => controller.setScreen({ ...PHONE, width: PHONE.height }),
    'new field': () => controller.open('letters'),
    close: () => controller.close(),
  };
  for (const [name, end] of Object.entries(ends)) {
    for (const [key, slide] of [['period', 0], ['period', 20], ['a', 0]] as const) {
      start({ ...withGerman(), periodKey: true });
      swipe('shift', 0, -30);
      tap('g');
      const [x, y] = place(key);
      hold(key);
      controller.move(0, x + slide, y);
      end();
      controller.up(0);
      advance(1000);
      assert.equal(text, 'G', `${key}, ${name}`);
    }
  }
});

test('words deleted by staying come back when the finger slides back', () => {
  type('hello', 'world', 'the', 'help');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(1040);
  assert.equal(text, 'Hello ');
  controller.move(0, x + 25, y);
  assert.equal(text, 'Hello world ');
  controller.move(0, x + 200, y);
  controller.up(0);
  assert.equal(text, 'Hello world the ');
});

test('a second finger ends the sweep, so that its letter stays', () => {
  type('hello', 'world', 'the');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 80, y);
  advance(700);
  press(1, place('a'));
  controller.up(1);
  controller.move(0, x, y);
  controller.up(0);
  assert.equal(text, 'Hello a');
});

test('a sweep vibrates and counts only while it deletes words', () => {
  type('hello', 'world');
  felt = [];
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 30, y);
  advance(3000);
  controller.up(0);
  assert.deepEqual([text, felt.length], ['', 3]);
  controller.save();
  assert.equal(saved.counts.deletedWords, 2);
  felt = [];
  const [shiftX, shiftY] = place('shift');
  press(0, [shiftX, shiftY]);
  controller.move(0, shiftX - 30, shiftY);
  advance(2000);
  controller.up(0);
  assert.equal(felt.length, 2);
});

for (const speed of [60, 100, 250, 600]) test(`sliding back at ${speed} vp a second brings words back and deletes none`, () => {
  type(...Array.from({ length: 16 }, () => 'the'));
  const words = (): number => text.trim().split(' ').length;
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(1040);
  const left = words();
  for (let back = 1; back <= 170; back++) {
    advance(1000 / speed);
    controller.move(0, x - 60 + back, y);
  }
  advance(2000);
  controller.up(0);
  assert.equal(words(), left + 2);
});

test('a finger that turns back and then goes on deletes again after the wait', () => {
  type('hello', 'world', 'the', 'help', 'the');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 30, y);
  controller.move(0, x - 20, y);
  advance(2000);
  controller.move(0, x - 190, y);
  advance(639);
  assert.equal(text, 'Hello world the help ');
  advance(1);
  controller.up(0);
  assert.equal(text, 'Hello world the ');
});

test('shift keeps its swipes while a word is spelled, and other keys do not end it', () => {
  start(withGerman());
  openDictionary();
  choose('Add a word');
  tap('k');
  swipe('shift', 0, -30);
  hold('a');
  controller.up(0);
  assert.equal(view.notice, 'New word: kä');
  swipe('shift', 30, 0);
  tap('1', 'page');
  assert.equal(view.notice, 'New word: kä');
  swipe('page', 30, 0);
  swipe('g', 30, 0);
  assert.deepEqual([wordsOnPage(), text], [['kä'], '']);
});

test('a tap on the bar writes nothing while a word is spelled', () => {
  tap('t');
  tap('h');
  openDictionary();
  choose('Add a word');
  tap('k');
  controller.tapBar(0);
  assert.deepEqual([text, view.notice], ['Th', 'New word: k']);
});

test('a tap on the word in the bar adds it also when words are not learned by themselves', () => {
  openSetting('Learn words');
  choose('Done');
  type('zorgblat');
  tapWritten();
  openDictionary();
  assert.deepEqual([wordsOnPage(), text], [['zorgblat'], 'Zorgblat ']);
});

test('a word that differs only in its capitals is replaced', () => {
  for (const isUpper of [false, true]) {
    if (!isUpper) openDictionary();
    choose('Add a word');
    if (isUpper) tap('shift');
    tap(...'kai');
    swipe('g', 30, 0);
  }
  assert.deepEqual(wordsOnPage(), ['Kai']);
});

test('a finger that turned back deletes on when it goes left again and rests', () => {
  type('hello', 'world', 'the', 'help', 'the', 'help');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 30, y);
  controller.move(0, x - 20, y);
  controller.move(0, x - 90, y);
  assert.equal(text, 'Hello world the help the ');
  advance(1600);
  assert.equal(text, 'Hello ');
  controller.move(0, x - 81, y);
  advance(1000);
  controller.up(0);
  assert.equal(text, 'Hello ');
});

for (const [finish, words] of [['space', ['kai']], ['back', []]] as const) test(`the ${finish} key ends the spelling of ${words.length === 0 ? 'no' : 'a'} word`, () => {
  openDictionary();
  choose('Add a word');
  if (words.length > 0) tap(...'kai');
  tap(finish);
  assert.deepEqual([view.page?.title, wordsOnPage(), text], ['Dictionary', words, '']);
});

test('while a word is spelled a swipe left on the space bar stops, and a shift tap makes a capital only once', () => {
  openDictionary();
  choose('Add a word');
  tap('shift');
  tap('shift');
  tap(...'ka');
  assert.equal(view.notice, 'New word: ka');
  swipe('space', -30, 0);
  assert.deepEqual([view.page?.title, wordsOnPage()], ['Dictionary', []]);
});

test('a swipe to the left on a letter with an accent goes on deleting', () => {
  start({ ...defaultSettings(), letters: { fr: 'azerty' } });
  type('un', 'deux', 'trois', 'six');
  tap('layer');
  const [x, y] = place('é');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(700);
  controller.up(0);
  assert.ok(text.length < 'Un deux trois '.length, text);
});

test('swipes up go to the own word at the left of the bar and swipes down to the last word, and both stop there', () => {
  type('the', 'hwllo');
  advance(1000);
  assert.deepEqual([view.options.words.slice(0, 2), view.options.index], [['hwllo', 'hello'], 1]);
  const { words } = session.options();
  for (const [dy, order] of [[-40, ['hwllo', 'hwllo']], [40, [...words.slice(1), words[words.length - 1]]]] as const) {
    const seen = order.map(() => {
      swipe('g', 0, dy);
      return text;
    });
    assert.deepEqual(seen, order.map((word) => `The ${word} `));
  }
  // The second swipe up added it.
  assert.deepEqual(session.learnedWords(), ['hwllo']);
});

test('a tap on a suggestion that is no own word, or on a right word, leaves the dictionary alone', () => {
  for (const word of ['hwllo', 'hello']) {
    start(defaultSettings());
    type(word);
    advance(1000);
    tapWritten();
    assert.deepEqual([text, view.notice, session.learnedWords()], ['Hello ', '', []]);
  }
});

test('a swipe up goes back over the alternatives before it brings back the own word', () => {
  type('hwllo');
  swipe('g', 0, 40);
  assert.equal(text, 'Help ');
  const seen = [1, 2].map(() => {
    swipe('g', 0, -40);
    return text;
  });
  assert.deepEqual(seen, ['Hello ', 'Hwllo ']);
});

function openSearch(): void {
  swipe('back', -30, 0);
  tap('search');
}

test('letters look for emoji and leave the text alone; a tap on the bar writes the emoji and goes on', () => {
  type('hello');
  openSearch();
  assert.deepEqual([view.emoji, view.search?.text, view.options.words.length], [null, '', 8]);
  tap(...'fiee', 'back', 'back', 'r');
  assert.deepEqual([view.search?.text, text], ['fir', 'Hello ']);
  tap('e');
  assert.equal(view.options.words[0], '🔥');
  controller.tapBar(0);
  controller.tapBar(8);
  assert.deepEqual([text, view.search?.text], ['Hello 🔥', 'fire']);
  controller.save();
  assert.equal(saved.emojis[0], '🔥');
});

test('swipes in the search write a space or delete a word, and the empty search leads back to the emoji', () => {
  openSearch();
  tap(...'red');
  swipe('g', 30, 0);
  tap(...'hear');
  assert.equal(view.options.words[0], '❤️');
  swipe('g', -30, 0);
  assert.equal(view.search?.text, 'red ');
  swipe('g', 0, -40);
  swipe('g', 0, 40);
  tap('space');
  swipe('g', -30, 0);
  assert.deepEqual([view.search?.text, text], ['', '']);
  swipe('g', -30, 0);
  assert.ok(view.emoji);
  assert.equal(view.search, null);
});

test('backspace, 123 and a new field end the search', () => {
  for (const end of [() => tap('back'), () => tap('layer'), () => controller.choose('emoji', 0)]) {
    openSearch();
    end();
    assert.ok(view.emoji);
    assert.equal(view.search, null);
    controller.choose('done', 0);
  }
  openSearch();
  controller.open('letters');
  tap('a');
  assert.deepEqual([view.search, text], [null, 'A']);
});

test('the search shows the skin tone, has more room than the bar and works without the bar', () => {
  start({ ...defaultSettings(), skinTone: 3, bar: 'off', bottomRow: false });
  const height = view.stripHeight;
  openSearch();
  tap(...'thumbs');
  assert.ok(view.options.words.includes('👍🏽'));
  assert.ok(view.stripHeight > height);
  assert.equal(view.action, null);
  controller.tapBar(view.options.words.indexOf('👍🏽'));
  assert.equal(text, '👍🏽');
});

test('common words find the emoji that people mean', () => {
  const first = (word: string): string => findEmoji(word, [], 1)[0];
  assert.deepEqual(['lol', 'car', 'cat', 'pizza', 'birthday', 'germany', 'thanks'].map(first), ['😂', '🚗', '🐈', '🍕', '🎂', '🇩🇪', '🙏']);
  assert.deepEqual(['hello', 'usa', 'uk', 'fire', 'coffee', 'home', 'dance'].map(first), ['👋', '🇺🇸', '🇬🇧', '🔥', '☕', '🏠', '💃']);
  assert.ok(findEmoji('smiley', [], 8).includes('😀'));
  assert.deepEqual(['love', 'heart'].map(first), ['❤️', '❤️']);
  assert.deepEqual(findEmoji('xyzq', [], 8), []);
  assert.deepEqual(findEmoji('constructor', [], 8), []);
  assert.deepEqual(findEmoji('heart', ['🔥', '💙'], 1), ['💙']);
});

test('every emoji has words to find it by', () => {
  for (const { emojis, names } of EMOJI_GROUPS) assert.deepEqual([names.length, names.filter((name) => name.length === 0)], [emojis.length, []]);
});

test('the bottom row can be hidden with its action button, and the settings stay reachable', () => {
  openSetting('Languages');
  choose('Done');
  choose('Bottom row', 'hidden');
  choose('Done');
  assert.equal(view.action, null);
  assert.ok(!view.layout.keys.some(({ kind }) => ['space', 'layer', 'action'].includes(kind)));
  tap(...'hwllo');
  swipe('g', 30, 0);
  assert.equal(text, 'Hello ');
  swipe('shift', 30, 0);
  hold('layer');
  controller.up(0);
  assert.equal(row('Bottom row').value, 'hidden');
  choose('Bottom row', 'action button only');
  choose('Done');
  assert.notEqual(view.action, null);
  openSettingsAgain();
  choose('Bottom row', 'shown');
  choose('Done');
  assert.ok(view.layout.keys.some(({ kind }) => kind === 'space'));
});

function openSettingsAgain(): void {
  swipe('shift', 30, 0);
  hold('layer');
  controller.up(0);
}

test('every setting that is no plain list of languages says what it does', () => {
  hold('layer');
  controller.up(0);
  const rows = view.page!.sections.slice(1).flatMap(({ rows: all }) => all);
  assert.deepEqual(rows.filter(({ hint }) => hint.length === 0).map(({ title }) => title), []);
});

test('a word with a digit is not added by a tap', () => {
  start({ ...defaultSettings(), numberRow: true });
  type('hell9o');
  tapWritten();
  assert.deepEqual([text, session.learnedWords()], ['Hell9o ', []]);
});

test('other swipes and held letters in the search write nothing into the text', () => {
  start({ ...defaultSettings(), letters: { de: 'qwertz' } });
  openSearch();
  tap(...'fir');
  swipe('back', -30, 0);
  swipe('shift', 30, 0);
  assert.deepEqual([view.search?.text, text], ['fir', '']);
  assert.ok(view.layout.keys.some(({ label }) => label === 'f'));
  hold('u');
  controller.up(0);
  assert.deepEqual([view.search?.text, text], ['firü', '']);
});

test('a swipe that leaves the empty search deletes nothing afterwards', () => {
  type('hello', 'world');
  openSearch();
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  controller.move(0, x - 200, y);
  controller.up(0);
  controller.choose('done', 0);
  advance(5000);
  tap(...'hi');
  advance(5000);
  assert.equal(text, 'Hello world hi');
});

test('a sweep that is cancelled in the middle deletes nothing more', () => {
  type('hello', 'world', 'the', 'help');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(700);
  controller.open('letters');
  const left = text;
  advance(5000);
  assert.equal(text, left);
});

test('a finger that is cancelled by the answer to its own gesture sends nothing more', () => {
  for (const steps of [1, 2, 3]) {
    const seen: string[] = [];
    const waiting = new Set<() => void>();
    const reader: GestureReader = new GestureReader((callback) => {
      waiting.add(callback);
      return () => { waiting.delete(callback); };
    }, () => false, ({ type: kind }) => {
      if (kind !== 'swipe' && kind !== 'sweep') return;
      seen.push(kind);
      if (seen.length === steps) reader.cancel();
    });
    reader.down(1, { x: 300, y: 50 }, 0);
    reader.move(1, { x: 250, y: 50 });
    for (let i = 0; i < 5; i++) {
      const due = [...waiting];
      waiting.clear();
      due.forEach((callback) => callback());
    }
    assert.deepEqual([waiting.size, seen.filter((name) => name === 'sweep').length], [0, steps - 1]);
  }
});

test('a report of the same screen during a touch loses neither the tap nor the swipe', () => {
  for (const letter of 'hwllo') {
    press(0, place(letter));
    controller.setScreen({ ...PHONE });
    controller.up(0);
  }
  assert.equal(text, 'Hwllo');
  const [x, y] = place('g');
  press(0, [x, y]);
  controller.setScreen({ ...PHONE });
  controller.move(0, x + 60, y);
  controller.up(0);
  assert.equal(text, 'Hello ');
});

test('a report of the same screen keeps a held key held', () => {
  controller.setScreen({ ...PHONE });
  press(0, place('g'));
  advance(200);
  controller.setScreen({ ...PHONE });
  advance(200);
  const [x, y] = place('g');
  controller.move(0, x + 30, y);
  assert.ok(calls.some((call) => call.startsWith('move ')), `${calls}`);
});

test('each change of the screen ends the touch, because the keys move', () => {
  for (const change of [{ width: PHONE.height }, { height: PHONE.width }, { halfFolded: !PHONE.halfFolded }]) {
    start(defaultSettings());
    press(0, place('h'));
    controller.setScreen({ ...PHONE, ...change });
    controller.up(0);
    assert.equal(text, '', JSON.stringify(change));
  }
});

test('the first report of a screen draws the keys, a repeated one draws nothing', () => {
  let draws = 0;
  const host = { edit: () => {}, act: () => {}, moveCursor: () => {}, enter: () => {}, hide: () => {}, switchKeyboard: () => {}, save: () => {}, now: () => new Date(2026, 11, 8), choosePhoto: () => {}, paste: () => {}, vibrate: () => {}, click: () => {} };
  const own = new Controller(session, host, EN, defaultSettings(), () => () => {}, () => { draws++; });
  own.setScreen(PHONE);
  assert.equal(draws, 1);
  own.setScreen({ ...PHONE });
  assert.equal(draws, 1);
});

/** What the bar says about a correction in the place of its word. */
function namedCorrection(): string {
  const label = view.options.words[view.options.index];
  return label.includes(' ') ? label : '';
}

function swipesSeen(...directions: number[]): [string, string][] {
  return directions.map((dy) => {
    swipe('g', 0, dy);
    return [text, namedCorrection()];
  });
}

const UP = -40;
const DOWN = 40;

test('swipes right after a correction change the corrected word, and the bar names each change', () => {
  type('hwllo');
  assert.deepEqual(swipesSeen(DOWN, UP, UP, UP), [
    ['Help ', 'Hwllo → Help'], ['Hello ', 'Hwllo → Hello'], ['Hwllo ', 'Back to Hwllo'], ['Hwllo ', ''],
  ]);
});

test('after a swiped full stop the bar shows the marks, and swipes change the mark', () => {
  type('hwllo');
  swipe('g', 30, 0);
  assert.deepEqual([text, view.options.words[0]], ['Hello. ', '.']);
  assert.deepEqual(swipesSeen(DOWN, UP), [['Hello, ', ''], ['Hello. ', '']]);
});

test('a swipe right after a revised word goes on with the punctuation', () => {
  type('hwllo');
  swipe('g', 30, 0);
  swipe('g', 0, DOWN);
  swipe('g', 30, 0);
  assert.equal(text, 'Hello? ');
});

test('swipes after a finished next word act on that word', () => {
  type('hwllo', 'wrold');
  assert.deepEqual(swipesSeen(UP), [['Hello wrold ', 'Back to wrold']]);
});

test('undo takes back a revised word', () => {
  type('hwllo');
  swipe('g', 0, UP);
  swipe('z', 0, DOWN);
  assert.equal(text, 'Hello ');
});

test('swipes with the next word begun act on that word', () => {
  type('hwllo');
  tap(...'wrold');
  assert.deepEqual(swipesSeen(UP, DOWN), [['Hello wrold ', ''], ['Hello world ', 'wrold → world']]);
  assert.deepEqual(session.learnedWords(), []);
});

test('a swipe left on the next word shows the suggestions of the corrected word, which swipes and taps change', () => {
  type('hwllo', 'dog');
  swipe('g', -60, 0);
  advance(1000);
  assert.deepEqual([text, view.options], ['Hello ', { words: ['Hwllo', 'Hello', 'Help'], index: 1 }]);
  swipe('g', 0, DOWN);
  assert.equal(text, 'Help ');
  advance(1000);
  controller.tapBar(0);
  assert.equal(text, 'Hwllo ');
});

test('without its space the corrected word still changes, and after a line end the text before stays', () => {
  type('hwllo');
  tap('back');
  swipe('g', 0, UP);
  assert.equal(text, 'Hwllo ');
  start(defaultSettings());
  type('hwllo');
  swipe('back', 0, UP);
  assert.ok(calls.includes('enter'));
  const before = text;
  swipe('g', 0, UP);
  swipe('g', 0, DOWN);
  assert.equal(text, before);
});

test('the bar names a correction for a moment and then shows the other words', () => {
  type('hwllo');
  assert.deepEqual([view.notice, view.options.words.slice(0, 2)], ['', ['Hwllo', 'Hwllo → Hello']]);
  advance(1000);
  assert.deepEqual([view.notice, view.options.words.slice(0, 3)], ['', ['Hwllo', 'Hello', 'Help']]);
});

test('another word can be tapped while the bar names the correction', () => {
  type('hwllo');
  controller.tapBar(2);
  assert.deepEqual([text, view.options.words[2]], ['Help ', 'Hwllo → Help']);
});

test('a word picked in the bar can be swiped back', () => {
  type('hwllo');
  advance(1000);
  controller.tapBar(2);
  assert.deepEqual([text, view.options.words[2]], ['Help ', 'Hwllo → Help']);
  swipe('g', 0, UP);
  assert.equal(text, 'Hello ');
});

/** Milliseconds between the words that a resting sweep deletes, from the first further word on. */
function pausesOf(words: number): number[] {
  const deletedAt: number[] = [];
  let left = text.length;
  for (let time = 0; deletedAt.length < words && time < 10000; time++) {
    advance(1);
    if (text.length < left) deletedAt.push(time);
    left = text.length;
  }
  return deletedAt.slice(1).map((time, i) => time - deletedAt[i]);
}

for (const [speed, first, last] of [['slow', 400, 400], ['normal', 340, 140], ['fast', 240, 70]] as const) test(`delete speed ${speed}: a sweep that stays down pauses ${first} and later ${last} milliseconds, and a new one starts again`, () => {
  openSetting('Delete speed');
  choose('Delete speed', speed);
  choose('Done');
  type(...Array.from({ length: 40 }, () => 'the'));
  const [x, y] = place('l');
  const sweep = (): number[] => {
    press(0, [x, y]);
    controller.move(0, x - 60, y);
    const pauses = pausesOf(14);
    controller.up(0);
    advance(100);
    return pauses;
  };
  const pauses = sweep();
  assert.equal(pauses[0], first);
  for (let i = 1; i < pauses.length; i++) assert.ok(pauses[i] <= pauses[i - 1], `${pauses}`);
  assert.equal(pauses[pauses.length - 1], last);
  assert.deepEqual(sweep(), pauses);
});

test('a finger that slid back and goes on deletes slowly again', () => {
  type(...Array.from({ length: 40 }, () => 'the'));
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(4000);
  controller.move(0, x - 45, y);
  controller.move(0, x - 65, y);
  assert.equal(pausesOf(3)[0], 340);
  controller.up(0);
});

test('after an emoji, a mark behind the next word or a very long row of marks, swipes leave the corrected word alone', () => {
  type('hwllo');
  controller.pasted('😂', false);
  swipe('g', 0, UP);
  assert.equal(text, 'Hello 😂');
  swipe('g', 0, DOWN);
  assert.equal(text, 'Hello 😂');
  start(defaultSettings());
  type('hwllo');
  tap(...'wo');
  text += session.typeSymbol('/').insert;
  swipe('g', 0, UP);
  assert.equal(text, 'Hello wo/');
  start(defaultSettings());
  type('hwllo');
  for (let i = 0; i < 300; i++) text += session.typeSymbol('/').insert;
  swipe('g', 0, UP);
  assert.equal(text, `Hello ${'/'.repeat(300)}`);
});

test('a word without other suggestions leaves the swipe to the next word', () => {
  type('xqzvk');
  swipe('g', 0, DOWN);
  assert.equal(text, 'Xqzvk ');
  tap(...'zorg');
  swipe('g', 0, UP);
  assert.deepEqual([text, session.learnedWords()], ['Xqzvk zorg ', []]);
});

test('undoing the letters of the next word leads back to the corrected word', () => {
  type('hwllo');
  tap('w');
  swipe('z', 0, DOWN);
  assert.equal(text, 'Hello ');
  swipe('g', 0, UP);
  assert.equal(text, 'Hwllo ');
});

test('a corrected word that is brought back can be added with a tap', () => {
  type('hwllo');
  tap(...'wo');
  swipe('g', -60, 0);
  swipe('g', 0, UP);
  advance(1000);
  assert.deepEqual([text, view.options.words[view.options.index]], ['Hwllo ', 'Hwllo']);
  tapWritten();
  assert.deepEqual([text, view.notice, session.learnedWords()], ['Hwllo ', 'Added to dictionary: hwllo', ['hwllo']]);
  controller.tapBar(1);
  assert.equal(text, 'Hello ');
  tap('r');
  assert.equal(view.options.words.includes('Hello'), false);
});

for (const layer of ['settings', 'languages'] as const) test(`the ${layer} stand above the keys, which show a changed setting at once`, () => {
  startOn(PHONE);
  controller.open('letters');
  const { layout, boardHeight, faces } = view;
  controller.open(layer);
  assert.deepEqual([view.layout, view.boardHeight, view.faces], [layout, boardHeight, faces]);
  assert.ok(view.pageHeight >= 180, String(view.pageHeight));
  controller.open('settings');
  const total = view.pageHeight + view.boardHeight;
  choose('Number row', 'on');
  assert.ok(view.layout.keys.some(({ kind }) => kind === 'digit'));
  assert.ok(view.boardHeight > boardHeight);
  assert.ok(view.pageHeight + view.boardHeight > total - 1);
});

test('on a short screen the keys below the settings get lower, also with one more row', () => {
  startOn({ width: 421, height: 616, halfFolded: false });
  const { boardHeight } = view;
  controller.open('settings');
  assert.ok(view.boardHeight < boardHeight);
  choose('Number row', 'on');
  assert.ok(view.pageHeight >= 180, String(view.pageHeight));
  assert.ok(view.boardHeight / view.layout.rows >= 28);
});

test('every key height looks different below the settings, also on a short screen', () => {
  startOn({ width: 421, height: 616, halfFolded: false });
  controller.open('settings');
  const heights = ['tiny', 'small', 'normal', 'large', 'huge'].map((name) => {
    choose('Key height', name);
    assert.ok(view.pageHeight >= 180, String(view.pageHeight));
    return Math.round(view.boardHeight);
  });
  assert.equal(new Set(heights).size, 5, String(heights));
  assert.deepEqual([...heights].sort((a, b) => a - b), heights);
});

test('the settings above the keys keep their least height on every screen', () => {
  startOn({ width: 421, height: 671, halfFolded: false });
  controller.open('settings');
  choose('Number row', 'on');
  choose('Key height', 'huge');
  assert.equal(view.pageHeight, 180);
});

test('settings cover the keys on a screen without room, and in other pages', () => {
  startOn({ width: 780, height: 360, halfFolded: false });
  controller.open('settings');
  assert.deepEqual([view.pageHeight, view.layout.keys], [0, []]);
  startOn(PHONE);
  for (const layer of ['statistics', 'words', 'letters'] as const) {
    controller.open(layer);
    assert.equal(view.pageHeight, 0);
  }
});

for (const layer of ['settings', 'languages'] as const) {
  test(`the keys below the ${layer} write, correct and delete, and the page stays open`, () => {
    startOn(PHONE);
    controller.open(layer);
    const { page } = view;
    tap(...'hwllo');
    assert.equal(text, 'Hwllo');
    swipe('g', 60, 0);
    assert.equal(text, 'Hello ');
    tap(...'wrold');
    swipe('g', 60, 0);
    assert.equal(text, 'Hello world ');
    swipe('g', -60, 0);
    tap('back');
    assert.deepEqual([text, view.page?.title], ['Hello', page?.title]);
  });
}

test('below the settings a pressed letter pops up, a held one gives its other letter, and shortcuts work', () => {
  start({ ...defaultSettings(), language: 'de', letters: { de: 'qwertz' } });
  controller.open('settings');
  press(0, place('a'));
  assert.equal(view.popUp?.label, 'A');
  advance(400);
  controller.up(0);
  assert.equal(text, 'Ä');
  swipe('a', 0, 40);
  assert.deepEqual(calls, ['selectAll']);
  assert.equal(view.page?.title, 'Settings');
});

test('a tap on the bar below the settings writes the suggestion', () => {
  startOn(PHONE);
  controller.open('settings');
  tap(...'hwllo');
  controller.tapBar(view.options.words.indexOf('Hello'));
  assert.deepEqual([text.trim(), view.page?.title], ['Hello', 'Settings']);
});

test('the 123 key below the settings opens the symbols in one tap', () => {
  startOn(PHONE);
  controller.open('settings');
  tap('layer');
  assert.deepEqual([view.page, view.layout.keys.some(({ label }) => label === '7')], [null, true]);
});

test('a finger that is down while a setting changes the size of the keys writes nothing', () => {
  startOn(PHONE);
  controller.open('settings');
  press(0, place('g'));
  choose('Number row', 'on');
  controller.up(0);
  assert.deepEqual([text, view.pressed], ['', null]);
  tap('g');
  assert.equal(text, 'G');
});

test('a letter that is down while another finger opens the symbols still takes effect', () => {
  press(0, place('layer'));
  advance(5);
  press(1, place('g'));
  controller.up(0);
  assert.match(labels(), /7/);
  controller.up(1);
  assert.equal(text.length, 1);
});

test('a swipe up on backspace takes effect before the finger lifts', () => {
  const [x, y] = place('back');
  press(0, [x, y]);
  controller.move(0, x, y - 40);
  assert.deepEqual(calls, ['enter']);
  controller.up(0);
});

test('a swipe on a digit changes nothing, also below the settings', () => {
  startOn(PHONE);
  controller.open('settings');
  choose('Number row', 'on');
  swipe('5', 60, 0);
  assert.deepEqual([text, calls], ['', []]);
});

test('a finger that stays down after a swipe left below the settings deletes more words', () => {
  startOn(PHONE);
  controller.open('settings');
  type('one', 'two', 'three');
  const [x, y] = place('l');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(3000);
  controller.up(0);
  assert.deepEqual([text, view.page?.title], ['', 'Settings']);
});

test('a swipe left on the 123 key deletes no words, however long the finger stays', () => {
  type('hello', 'world');
  const [x, y] = place('layer');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  advance(3000);
  controller.up(0);
  assert.equal(text, 'Hello world ');
});

test('a held letter uses its shortcut below the settings when the user wants that', () => {
  start({ ...defaultSettings(), holdsShortcut: true });
  controller.open('settings');
  hold('a');
  controller.up(0);
  assert.deepEqual([calls, text], [['selectAll'], '']);
});

for (const [name, dy] of [['held', 0], ['swiped up and held', -40]] as const) {
  test(`a letter that is ${name} while the action key opens the settings leaves nothing behind`, () => {
    start({ ...defaultSettings(), language: 'de', letters: { de: 'qwertz' }, action: 'settings' });
    const [x, y] = place('a');
    press(0, [x, y]);
    if (dy !== 0) controller.move(0, x, y + dy);
    advance(5);
    press(1, place('action'));
    advance(1000);
    controller.up(0);
    controller.up(1);
    advance(1000);
    assert.deepEqual([text, view.page?.title], ['', 'Settings']);
    tap('b');
    assert.equal(text, 'B');
  });
}

test('a swipe to the next language below the settings leaves them open', () => {
  start(withGerman());
  controller.open('settings');
  swipe('shift', 0, -40);
  assert.deepEqual([saved.language, view.page?.title], ['de', 'Settings']);
  tap('z');
  assert.equal(text, 'Z');
});

test('settings of the bar show at once below the settings', () => {
  startOn(PHONE);
  type('hwllo');
  controller.open('settings');
  assert.deepEqual(view.options.words.slice(0, 2), ['Hwllo', 'Hello']);
  choose('Line above the keys', 'shortcuts');
  assert.ok(view.options.words.length > 0);
  assert.ok(!view.options.words.includes('Hello'));
});

test('a finger that was on a letter when the settings opened above the keys writes nothing', () => {
  start({ ...defaultSettings(), action: 'settings' });
  press(0, place('action'));
  advance(5);
  press(1, place('g'));
  advance(5);
  controller.up(0);
  assert.ok(view.pageHeight > 0);
  controller.up(1);
  assert.deepEqual([text, view.pressed], ['', null]);
});

test('no key looks pressed after a held key opened the settings', () => {
  startOn(PHONE);
  hold('layer');
  controller.up(0);
  assert.equal(view.pressed, null);
});

test('without suggestions in the bar a correction is named in its place', () => {
  start({ ...defaultSettings(), bar: 'shortcuts' });
  type('hwllo');
  assert.equal(view.notice, 'Hwllo → Hello');
  advance(1000);
  assert.equal(view.notice, '');
});

test('a message replaces the name of a correction, which does not come back', () => {
  type('hwllo');
  controller.say('newer');
  controller.say('');
  assert.equal(view.options.words[1], 'Hello');
});

test('a correction that is too long for its place takes the whole bar for a moment', () => {
  width = 300;
  controller.setScreen({ width, height: 640, halfFolded: false });
  type('definately');
  assert.equal(view.notice, 'Definately → Definitely');
  advance(1000);
  assert.deepEqual([view.notice, view.options.words[view.options.index]], ['', 'Definitely']);
  controller.setScreen(UNFOLDED);
  width = UNFOLDED.width;
  swipe('g', 0, UP);
  assert.deepEqual([view.notice, view.options.words[view.options.index]], ['', 'Back to Definately']);
});

test('the name of a correction leaves when the text behind it changes', () => {
  type('hwllo');
  session.sync('something wo');
  controller.refresh();
  assert.equal(view.options.words.includes('Hwllo → Hello'), false);
  type('hwllo');
  controller.pasted('abc', false);
  assert.equal(view.options.words.some((word) => word.includes('→')), false);
});

for (const opener of ['action', 'layer']) test(`a full stop that is held while ${opener} opens the settings is not written`, () => {
  start({ ...defaultSettings(), periodKey: true, action: 'settings' });
  tap(...'the');
  press(0, place('period'));
  advance(400);
  press(1, place(opener));
  advance(opener === 'layer' ? 400 : 40);
  controller.up(1);
  assert.ok(view.pageHeight > 0);
  controller.up(0);
  assert.equal(text, 'The');
});

const WAITING = 'Tap a key for “Zorg”';

test('a tap in the free space gives the full width back also in the search and while a word is spelled', () => {
  const ways: Record<string, () => void> = {
    text: () => {},
    search: openSearch,
    spelling: () => { openDictionary(); choose('Add a word'); },
    shortcut: () => openSetting('New shortcut'),
  };
  for (const hand of ['left', 'right'] as const) {
    for (const [name, open] of Object.entries(ways)) {
      start({ ...defaultSettings(), hand });
      open();
      const notice = view.notice;
      const [, y] = place('q');
      tapAt([hand === 'right' ? 10 : PHONE.width - 10, y]);
      assert.deepEqual([view.left, view.right, view.search?.text ?? '', view.notice, text], [0, 0, '', notice, ''], `${name}, ${hand}`);
    }
  }
});

test('backspace takes back the request for a shortcut and leaves the text alone', () => {
  tap(...'zorg');
  openSetting('New shortcut');
  const { shortcuts } = saved;
  tap('back');
  assert.deepEqual([text, view.notice, saved.shortcuts], ['Zorg', '', shortcuts]);
  tap('s');
  assert.equal(text, 'Zorgs');
});

test('while a shortcut waits for its key, the action button works unless it changes the text', () => {
  const sees: [ActionName, () => boolean, string][] = [
    ['emoji', () => view.emoji !== null, 'Recently used'], ['settings', () => view.page?.title === 'Settings', ''],
    ['dictionary', () => view.page?.title === 'Dictionary', ''], ['clipboard', () => view.faces.some(({ label }) => label === 'Paste'), EN.notices.clips],
    ['symbols', () => spots('@').length > 0, WAITING], ['hide', () => calls.includes('hide'), WAITING],
    ['undo', () => spots('q').length > 0, WAITING], ['language', () => saved.language === 'de', WAITING],
  ];
  for (const [action, isDone, notice] of sees) {
    start({ ...withGerman(), action });
    tap(...'zorg');
    openSetting('New shortcut');
    tap('action');
    assert.deepEqual([isDone(), text, view.notice], [true, 'Zorg', notice], action);
  }
});

test('a message does not hide what the bar asks for or spells, and shows no more after the next key', () => {
  tap(...'zorg');
  openSetting('New shortcut');
  controller.tell('wordsReady');
  assert.equal(view.notice, WAITING);
  controller.wordsFailed([], 'wordsMissing');
  assert.equal(view.notice, WAITING);
  controller.open('letters');
  openDictionary();
  choose('Add a word');
  tap(...'ka');
  controller.wordsArrived([]);
  assert.equal(view.notice, 'New word: ka');
  tap('i');
  assert.equal(view.notice, 'New word: kai');
});

test('a tap on the bar comes after the letter whose finger is still down', () => {
  tap(...'hel');
  press(0, place('l'));
  controller.tapBar(view.options.words.indexOf('Help'));
  controller.up(0);
  assert.equal(text, 'Help ');
  start({ ...defaultSettings(), bar: 'shortcuts', shortcuts: { k: { kind: 'text', text: 'home' } } });
  tap('a');
  press(0, place('b'));
  controller.tapBar(0);
  controller.up(0);
  assert.equal(text, 'Abhome');
});

test('a tap on the bar comes after a held letter', () => {
  start({ ...withGerman(), language: 'de', periodKey: true, bar: 'shortcuts', shortcuts: { k: { kind: 'text', text: 'home' } } });
  tap('g');
  hold('a');
  controller.tapBar(0);
  controller.up(0);
  assert.equal(text, 'Gähome');
});

test('a tap on the bar does nothing while the marks are shown', () => {
  for (const bar of ['suggestions', 'shortcuts'] as const) {
    start({ ...defaultSettings(), periodKey: true, bar });
    tap(...'hel');
    hold('period');
    controller.tapBar(1);
    assert.equal(text, 'Hel', bar);
    controller.up(0);
    assert.equal(text, 'Hel.', bar);
  }
});

test('a tap on the own word teaches it only when the bar already showed it as written', () => {
  const nexts: Record<string, () => void> = {
    'space still down': () => press(0, place('space')),
    'space just lifted': () => { press(0, place('space')); controller.up(0); },
  };
  for (const [name, next] of Object.entries(nexts)) {
    start(defaultSettings());
    tap(...'zorg');
    next();
    controller.tapBar(view.options.words.indexOf('Zorg'));
    controller.up(0);
    assert.deepEqual([text, view.notice], ['Zorg ', ''], name);
    advance(100);
    controller.tapBar(view.options.index);
    assert.deepEqual([text, view.notice], ['Zorg ', 'Added to dictionary: zorg'], name);
  }
  start(defaultSettings());
  type('zorg');
  press(0, place('a'));
  controller.tapBar(view.options.index);
  controller.up(0);
  openDictionary();
  assert.deepEqual([text, wordsOnPage()], ['Zorg a', []]);
});

test('a tap on the written word teaches nothing when the finger before it swipes back to the own word', () => {
  type('hwllo');
  advance(1000);
  const { words, index } = view.options;
  assert.equal(words[index], 'Hello');
  const [x, y] = place('g');
  press(0, [x, y]);
  controller.move(0, x, y - 40);
  controller.tapBar(index);
  controller.up(0);
  assert.equal(text, 'Hwllo ');
  openDictionary();
  assert.deepEqual(wordsOnPage(), []);
});

test('a tap on the bar ends a swipe that goes on deleting', () => {
  start({ ...defaultSettings(), bar: 'shortcuts', shortcuts: { k: { kind: 'text', text: 'home' } } });
  type('the', 'the', 'the');
  const [x, y] = place('g');
  press(0, [x, y]);
  controller.move(0, x - 60, y);
  const left = text;
  controller.tapBar(0);
  advance(3000);
  assert.equal(text, `${left}home`);
});

test('a tap on the bar writes the word that is drawn there, or nothing, also before the next words are ready', () => {
  for (const [index, word, written] of [[0, 'He', 'He '], [1, 'The', 'Hel']] as const) {
    start(defaultSettings());
    tap(...'he');
    const drawn = [...view.options.words];
    press(0, place('l'));
    controller.up(0);
    assert.deepEqual(view.options.words, drawn);
    controller.tapBar(index);
    assert.equal(drawn[index], word);
    assert.equal(text, written);
  }
});

test('a tap on a found emoji writes the one that is drawn, also with a letter still down', () => {
  openSearch();
  tap(...'fir');
  const [, drawn] = view.options.words;
  press(0, place('s'));
  controller.tapBar(1);
  controller.up(0);
  assert.deepEqual([text, view.search?.text], [drawn, 'firs']);
});

test('while a shortcut waits for its key nothing writes, deletes or moves the cursor, and the request stays', () => {
  const holdAndLift = (label: string, dx: number): void => {
    const [x, y] = place(label);
    hold(label);
    controller.move(0, x + dx, y);
    controller.up(0);
  };
  const touches: Record<string, () => void> = {
    digit: () => tap('5'),
    'full stop': () => tap('period'),
    symbol: () => tap('layer', '@', 'layer'),
    space: () => tap('space'),
    enter: () => tap('action'),
    bar: () => controller.tapBar(0),
    'raised letter': () => { const [x, y] = place('q'); press(0, [x, y]); controller.move(0, x, y - 30); advance(700); controller.up(0); },
    'held letter': () => holdAndLift('u', 0),
    'held shortcut': () => holdAndLift('x', 0),
    'held full stop': () => holdAndLift('period', 20),
    'cursor from a letter': () => holdAndLift('g', 40),
    'cursor from the space bar': () => holdAndLift('space', 40),
    'held shift': () => holdAndLift('shift', 0),
    'long swipe': () => { const [x, y] = place('g'); press(0, [x, y]); controller.move(0, x - 60, y); advance(2000); controller.up(0); },
  };
  for (const [name, touch] of Object.entries(touches)) {
    start({ ...withGerman(), language: 'de', numberRow: true, periodKey: true, holdsShortcut: true, action: 'enter' });
    tap(...'zorg');
    openSetting('New shortcut');
    const { shortcuts, corrects } = saved;
    touch();
    assert.deepEqual([text, calls, view.notice, saved.shortcuts, saved.corrects], ['Zorg', [], WAITING, shortcuts, corrects], name);
    tap('k');
    assert.deepEqual(saved.shortcuts.k, { kind: 'text', text: 'Zorg' }, `the key after ${name}`);
  }
});

test('while a shortcut waits for its key, holding 123 opens the settings', () => {
  tap(...'zorg');
  openSetting('New shortcut');
  openSetting('Done');
  assert.deepEqual([view.page, view.notice], [null, '']);
  tap('s');
  assert.equal(text, 'Zorgs');
});

test('holding shift says what the setting is, and changes nothing where no word can be corrected', () => {
  const says = (): string => { hold('shift'); controller.up(0); return view.notice; };
  const { correctionOn, correctionOff } = EN.notices;
  library = { ...SMALL_LIBRARY, has: (name) => !name.startsWith('de') };
  start({ ...withGerman(), language: 'de' });
  library = SMALL_LIBRARY;
  assert.deepEqual([says(), saved.corrects, says(), saved.corrects], [correctionOff, false, correctionOn, true]);
  start({ ...defaultSettings(), letters: { mn: 'mongolian' }, language: 'mn' });
  assert.deepEqual([says(), saved.corrects], ['', true]);
  start(defaultSettings());
  session.start('', PLAIN_FIELD);
  controller.open('letters');
  assert.deepEqual([says(), saved.corrects], ['', true]);
});

test('the search takes digits, and a swipe up on shift changes the language of its keys', () => {
  start({ ...defaultSettings(), letters: { mn: 'mongolian', en: 'qwerty' }, language: 'mn', numberRow: true });
  openSearch();
  tap('ᠬ');
  assert.equal(view.search?.text, 'ᠬ');
  tap('back');
  swipe('shift', 0, -30);
  tap('1', 's', 't');
  assert.deepEqual([view.search?.text, view.options.words.includes('🥇'), text], ['1st', true, '']);
  assert.equal(saved.language, 'en');
});

test('the settings tell a keyboard without an app where to send feedback', () => {
  hold('123');
  const feedback = allRows().find(({ title }) => title === 'Feedback');
  assert.equal(feedback?.kind, 'info');
});

test('the panel of a full clipboard takes at most its share of a low screen', () => {
  start({ ...defaultSettings(), clips: Array.from({ length: 12 }, (_, i) => `copied text ${i}`) });
  const low = { ...PHONE, height: 560 };
  controller.setScreen(low);
  controller.choose('clips', 0);
  assert.equal(Math.round(view.stripHeight + view.boardHeight), Math.round(low.height * 0.58));
});

test('a finger that starts to move up shows its word at once', () => {
  const shares: number[] = [];
  const reader = new GestureReader(() => () => {}, () => true, (gesture) => { if (gesture.type === 'lean') shares.push(gesture.share); });
  reader.setFeel({ ...feelOf(defaultSettings()), swipeDistance: 28 });
  reader.down(1, { x: 100, y: 100 }, 0);
  reader.move(1, { x: 100, y: 97 });
  assert.deepEqual(shares, []);
  reader.move(1, { x: 100, y: 95 });
  assert.deepEqual(shares, [0]);
});

test('a sweep stops when the finger is 8 back from its farthest place, and goes on only past that place', () => {
  const waiting = new Set<() => void>();
  let sweeps = 0;
  const reader = new GestureReader((callback) => {
    waiting.add(callback);
    return () => { waiting.delete(callback); };
  }, () => false, ({ type }) => { if (type === 'sweep') sweeps++; });
  const deletesAt = (x: number): boolean => {
    reader.move(1, { x, y: 50 });
    return waiting.size > 0;
  };
  reader.down(1, { x: 300, y: 50 }, 0);
  assert.deepEqual([250, 257, 258, 250, 249].map(deletesAt), [true, true, false, false, true]);
  assert.equal(sweeps, 0);
});

test('the keys stay below the settings down to rows of 28 and a page of 180', () => {
  const sizes: { keys: number; page: number }[] = [];
  for (let height = 380; height < 560; height += 0.5) {
    start({ ...defaultSettings(), size: 4 });
    controller.setScreen({ ...PHONE, height });
    hold('123');
    if (view.pageHeight > 0) sizes.push({ keys: view.boardHeight, page: view.pageHeight });
  }
  assert.deepEqual(sizes[0], { keys: 4 * 28, page: 180 });
});
