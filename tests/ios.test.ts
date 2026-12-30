import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import type { View } from '../entry/src/main/ets/engine/controller';
import { isBundled } from '../entry/src/main/ets/engine/downloads';
import { hashOf } from '../entry/src/main/ets/engine/ownPairs';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import type { Keyboard, Phone } from '../bridge/bridge';
import { wholeContext } from '../bridge/bridge';
import { bundle } from '../scripts/bundle';
import { BRIDGE, SCRIPT } from '../scripts/build-ios-script';
import { wordFile } from '../scripts/word-files';
import { native } from './native';

/** Files that the phone has fetched have a checksum before their name. */
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(wordFile(name.replace(/^[0-9a-f]{8}-/, '')))).buffer;
const GERMAN_ON = '{"letters":{"en":"qwerty","de":"qwertz"}}';

/** The built script with a phone that applies the edits to a text. */
class FakePhone {
  text = '';
  drawn: object[] = [];
  view: Omit<View, 'pressed'> & { pressed: number } = JSON.parse('{}');
  kept: Record<string, string> = {};
  calls: string[] = [];
  felt: string[] = [];
  edits = 0;
  deleted = 0;
  readonly keyboard: Keyboard;
  private timers = new Map<number, () => void>();
  private time = 0;

  constructor(settings = '', learned = '', locale = 'en-US', has: (name: string) => boolean = isBundled) {
    const log = (name: string) => (): void => { this.calls.push(name); };
    const phone: Phone = {
      ...native,
      read,
      has,
      fetchWords: (downloads) => { this.calls.push(...(JSON.parse(downloads) as { name: string }[]).map(({ name }) => name)); },
      edit: (count, insert) => { this.edits++; this.deleted = count; this.text = this.text.slice(0, this.text.length - count) + insert; },
      act: (action) => { this.calls.push(action); },
      moveCursor: (steps) => { this.calls.push(`cursor ${steps}`); },
      enter: () => { this.text += '\n'; },
      hide: log('hide'),
      switchKeyboard: log('switch'),
      paste: log('paste'),
      vibrate: (strength) => { this.felt.push(strength); },
      click: (sound) => { this.felt.push(sound); },
      keep: (key, value) => { this.kept[key] = value; },
      draw: (view) => { this.drawn.push(JSON.parse(view)); this.view = { ...this.view, ...JSON.parse(view) }; },
      startTimer: (callback) => this.timers.set(++this.time, callback).size && this.time,
      stopTimer: (timer) => { this.timers.delete(timer); },
    };
    const scope: { flicky?: { start(phone: Phone, settings: string, learned: string, locale: string, phoneLocale: string): Keyboard } } = { };
    runInNewContext(readFileSync(SCRIPT, 'utf8'), scope);
    assert.ok(scope.flicky);
    this.keyboard = scope.flicky.start(phone, settings, learned, locale, locale);
    this.keyboard.setScreen(390, 844, false);
    this.keyboard.enterField(true, true, 'letters');
  }

  private place(name: string): [number, number] {
    const { layout, boardHeight } = this.view;
    const key = layout.keys.find(({ label, kind }) => label === name || kind === name);
    assert.ok(key, name);
    return [(key.x + key.w / 2) * (390 / layout.columns), (key.y + 0.5) * (boardHeight / layout.rows)];
  }

  touch(name: string, dx = 0, dy = 0): void {
    const [x, y] = this.place(name);
    this.time += 1000;
    this.keyboard.down(1, x, y, this.time);
    if (dx !== 0 || dy !== 0) this.keyboard.move(1, x + dx, y + dy);
    this.keyboard.up(1);
  }

  /** Swipes to the left and stays down until that many further words are away. */
  sweep(name: string, further: number): void {
    const [x, y] = this.place(name);
    this.keyboard.down(1, x, y, this.time += 1000);
    this.keyboard.move(1, x - 30, y);
    for (let i = 0; i < further; i++) this.runTimers();
    this.keyboard.up(1);
  }

  runTimers(): void {
    const waiting = [...this.timers.values()];
    this.timers.clear();
    waiting.forEach((callback) => callback());
  }

  type(word: string): void {
    [...word].forEach((letter) => this.touch(letter));
  }
}

test('the script for iOS is built from the current code', () => {
  assert.equal(readFileSync(SCRIPT, 'utf8'), bundle(BRIDGE, 'flicky'), 'run npm run ios');
});

/** Keeps a word in a keyboard that starts with what an earlier one stored, and closes it. */
function keepOnce(word: string, { settings = '', learned = '' }: Record<string, string>): Record<string, string> {
  const phone = new FakePhone(settings, learned);
  phone.type(word);
  phone.touch('g', 0, -45);
  phone.keyboard.stop();
  return { settings, learned, ...phone.kept };
}

test('a word that is kept once in each of two starts of the keyboard is learned', () => {
  const first = keepOnce('zorgblat', {});
  assert.equal(first.learned, '');
  assert.equal(first.settings.toLowerCase().includes('zorgblat'), false);
  assert.equal(keepOnce('zorgblat', first).learned, '["zorgblat"]');
  assert.equal(keepOnce('flimsoid', first).learned, '');
});

test('stopping twice counts a word once', () => {
  const phone = new FakePhone();
  phone.type('zorgblat');
  phone.touch('g', 0, -45);
  phone.keyboard.stop();
  phone.keyboard.stop();
  assert.equal(phone.kept.learned, undefined);
});

test('settings without counts of kept words still work', () => {
  const old = keepOnce('zorgblat', { settings: '{"letters":{"en":"qwerty"},"language":"en"}' });
  assert.equal(keepOnce('zorgblat', old).learned, '["zorgblat"]');
});

test('turning off Learn words deletes the counts of kept words', () => {
  const first = keepOnce('zorgblat', {});
  assert.equal(JSON.parse(first.settings).ownUses.length, 1);
  const phone = new FakePhone(first.settings);
  phone.keyboard.choose('learnsWords', 0);
  assert.deepEqual([JSON.parse(phone.kept.settings).learnsWords, JSON.parse(phone.kept.settings).ownUses], [false, []]);
  phone.keyboard.choose('learnsWords', 1);
  assert.deepEqual([JSON.parse(phone.kept.settings).learnsWords, JSON.parse(phone.kept.settings).ownUses], [true, []]);
  phone.keyboard.choose('learnsWords', 0);
  phone.type('zorgblat');
  phone.touch('g', 0, -45);
  phone.keyboard.stop();
  assert.deepEqual(JSON.parse(phone.kept.settings).ownUses, []);
});

test('words that are kept while Learn words is off leave no count when it is turned on', () => {
  const phone = new FakePhone('{"learnsWords":false}');
  for (let i = 0; i < 2; i++) {
    phone.type('zorgblat');
    phone.touch('g', 0, -45);
  }
  phone.type('a');
  phone.keyboard.choose('learnsWords', 1);
  assert.deepEqual([JSON.parse(phone.kept.settings).learnsWords, JSON.parse(phone.kept.settings).ownUses], [true, []]);
});

test('the word before Learn words is turned on leaves no count, and the next one does', () => {
  const phone = new FakePhone('{"learnsWords":false}');
  phone.type('zorgblat');
  phone.touch('g', 0, -45);
  phone.keyboard.choose('learnsWords', 1);
  phone.keyboard.stop();
  assert.deepEqual(JSON.parse(phone.kept.settings).ownUses, []);
  phone.keyboard.choose('done', 0);
  phone.type('flimsoid');
  phone.touch('g', 0, -45);
  phone.keyboard.stop();
  assert.deepEqual(JSON.parse(phone.kept.settings).ownUses, [[hashOf('flimsoid'), 1]]);
});

test('a kept word counts also when another setting changes before the next word', () => {
  const phone = new FakePhone();
  phone.type('zorgblat');
  phone.touch('g', 0, -45);
  phone.keyboard.choose('popUps', 0);
  phone.keyboard.stop();
  assert.deepEqual(JSON.parse(phone.kept.settings).ownUses, [[hashOf('zorgblat'), 1]]);
});

for (const end of [[], ['a', 'back'], ['back']]) test(`a word that is forgotten with a tap and then ${JSON.stringify(end)} is learned when it is kept twice more`, () => {
  const phone = new FakePhone();
  phone.type('zorgblat');
  for (let i = 0; i < 2; i++) phone.touch('g', 0, -45);
  assert.equal(phone.kept.learned, '["zorgblat"]');
  if (end.length === 2) end.forEach((key) => phone.touch(key));
  phone.runTimers();
  phone.keyboard.tapBar(phone.view.bar.findIndex(({ isChosen }) => isChosen));
  if (end.length === 1) phone.touch('g', -60);
  phone.keyboard.stop();
  assert.deepEqual([phone.kept.learned, JSON.parse(phone.kept.settings).ownUses], ['[]', []]);
  assert.equal(keepOnce('zorgblat', keepOnce('zorgblat', phone.kept)).learned, '["zorgblat"]');
});

test('swipes up add nothing while the keyboard has no words to know a word by', () => {
  const german = '{"letters":{"de":"qwertz"},"language":"de"}';
  for (const [has, learned] of [[isBundled, undefined], [() => true, '["hxllq"]']] as const) {
    const phone = new FakePhone(german, '', 'de', has);
    phone.type('hxllq');
    for (let i = 0; i < 2; i++) phone.touch('g', 0, -45);
    assert.equal(phone.kept.learned, learned);
  }
});

test('undo takes back the last 50 edits', () => {
  const phone = new FakePhone();
  phone.type('a'.repeat(60));
  for (let i = 0; i < 60; i++) phone.touch('z', 0, 45);
  assert.equal(phone.text.length, 10);
});

test('a sweep over a line break that iOS does not show loses nothing for undo', () => {
  const phone = new FakePhone();
  phone.type('one');
  phone.touch('back', 0, -45);
  phone.type('two');
  phone.keyboard.sync('Two');
  phone.sweep('g', 1);
  assert.equal(phone.text, 'One');
  phone.touch('z', 0, 45);
  assert.equal(phone.text, 'One\n');
  phone.touch('z', 0, 45);
  assert.equal(phone.text, 'One\nTwo');
});

for (const [text, line, given] of [['Buy the\nmilk', 'milk', '\n'], ['Buy the\nmilk', 'milk', ''], ['One. Two', 'Two', 'One. ']]) {
  test(`undo brings back ${JSON.stringify(line)} when iOS then gives ${JSON.stringify(given)}`, () => {
    const phone = new FakePhone();
    phone.text = text;
    phone.keyboard.sync(line);
    phone.touch('g', -60);
    phone.keyboard.sync(given);
    phone.touch('z', 0, 45);
    assert.equal(phone.text, text);
  });
}

test('undo writes nothing after a deleted line when the cursor went to other text, or when the line is still there', () => {
  for (const given of [['', 'Other'], ['\n', 'Other'], ['milk']]) {
    const phone = new FakePhone();
    phone.text = 'Buy the\nmilk';
    phone.keyboard.sync('milk');
    phone.touch('g', -60);
    phone.text = given[given.length - 1];
    for (const line of given) phone.keyboard.sync(line);
    phone.touch('z', 0, 45);
    assert.equal(phone.text, given[given.length - 1]);
  }
});

for (const [text, left] of [['ab', 'ab'], ['the milk', 'the milk'], ['the milk', 'the ']]) test(`two deletions of ${JSON.stringify(text)} that leave ${JSON.stringify(left)} bring nothing back with undo`, () => {
  const phone = new FakePhone();
  phone.text = text;
  phone.keyboard.sync(text);
  for (let i = 0; i < 2; i++) phone.touch(text === 'ab' ? 'back' : 'g', text === 'ab' ? 0 : -60);
  phone.text = left;
  phone.keyboard.sync(left);
  phone.touch('z', 0, 45);
  assert.equal(phone.text, left);
});

test('undo writes nothing on a joined line whose break iOS did not show', () => {
  const phone = new FakePhone();
  phone.text = 'Buy the\nmilk';
  phone.keyboard.sync('milk');
  phone.touch('g', -60);
  phone.touch('back');
  assert.equal(phone.text, 'Buy the');
  phone.keyboard.sync(phone.text);
  for (let i = 0; i < 2; i++) phone.touch('z', 0, 45);
  assert.equal(phone.text, 'Buy the');
});

test('a sweep over a line break never deletes half an emoji that iOS does not show', () => {
  const phone = new FakePhone();
  phone.text = 'hi 😀\nword';
  phone.keyboard.sync(phone.text);
  phone.keyboard.sync('word');
  phone.sweep('g', 2);
  assert.equal(phone.text, 'hi 😀');
  phone.touch('z', 0, 45);
  phone.touch('z', 0, 45);
  phone.touch('z', 0, 45);
  assert.equal(phone.text, 'hi 😀\nword');
});

test('the script corrects a word, writes a space and draws the board', () => {
  const phone = new FakePhone();
  phone.type('tje');
  phone.touch('g', 60);
  assert.equal(phone.text, 'The ');
  assert.equal(phone.view.faces.length, phone.view.layout.keys.length);
  assert.equal(phone.view.boardHeight, 4 * 52);
  phone.keyboard.down(9, 200, 60, 1e6);
  assert.equal(phone.view.layout.keys[phone.view.pressed].kind, 'letter');
  phone.keyboard.up(9);
  assert.equal(phone.view.pressed, -1);
});

test('a word that is reached by deleting the next one has its suggestions again', () => {
  const phone = new FakePhone();
  phone.type('tje');
  phone.touch('g', 60);
  phone.type('dog');
  phone.touch('g', -60);
  assert.equal(phone.text, 'The ');
  phone.touch('g', 0, -45);
  assert.equal(phone.text, 'Tje ');
});

test('a word corrected right after Enter keeps its suggestions when iOS gives only its line', () => {
  const phone = new FakePhone();
  phone.type('hello');
  phone.touch('back', 0, -45);
  phone.type('tje');
  phone.touch('g', 60);
  assert.equal(phone.text, 'Hello\nThe ');
  phone.keyboard.sync('The ');
  phone.touch('g', 0, -45);
  assert.notEqual(phone.text, 'Hello\nThe ');
});

for (const given of ['', '\n']) test(`on another blank line a swipe left deletes only the line break when iOS gives ${JSON.stringify(given)}`, () => {
  const phone = new FakePhone();
  phone.type('hello');
  phone.touch('back', 0, -45);
  phone.text = 'Remember the milk\n';
  phone.keyboard.sync(given);
  phone.touch('g', -60);
  assert.equal(phone.text, 'Remember the milk');
  phone.keyboard.sync(phone.text);
  phone.touch('g', -60);
  assert.equal(phone.text, 'Remember the ');
});

test('after joining two lines nothing is written over text that iOS has not shown', () => {
  const phone = new FakePhone();
  phone.type('tje');
  phone.touch('g', 60);
  phone.touch('back', 0, -45);
  phone.text = 'Remember the milk\n';
  phone.keyboard.sync('');
  phone.touch('back');
  phone.touch('g', 60);
  assert.equal(phone.text, 'Remember the milk');
  phone.keyboard.sync(phone.text);
  phone.touch('g', 60);
  assert.equal(phone.text, 'Remember the milk ');
});

test('words typed faster than iOS reports them are deleted completely', () => {
  const phone = new FakePhone();
  phone.keyboard.sync('');
  phone.type('tje');
  phone.touch('g', -60);
  assert.equal(phone.text, '');
});

test('known text completes a part of it and yields to other text', () => {
  assert.equal(wholeContext('One.\ntwo', 'two'), 'One.\ntwo');
  assert.equal(wholeContext('One.\ntwo', 'o'), 'One.\ntwo');
  assert.equal(wholeContext('One.\n', ''), 'One.\n');
  assert.equal(wholeContext('One', ''), '');
  assert.equal(wholeContext('One', 'Other'), 'Other');
});

test('a plain field is neither corrected nor stored', () => {
  const phone = new FakePhone();
  phone.keyboard.enterField(false, true, 'letters');
  phone.type('tje');
  phone.touch('g', 60);
  assert.equal(phone.text, 'tje ');
  phone.keyboard.pasted('secret');
  phone.keyboard.stop();
  assert.equal(phone.text, 'tje secret');
  assert.ok(!phone.kept.settings.includes('secret'));
});

test('changing the language corrects with the words of that language', () => {
  const phone = new FakePhone(GERMAN_ON, '', 'en-US', () => true);
  phone.touch('shift', 0, -45);
  phone.type('nciht');
  phone.touch('g', 60);
  assert.equal(phone.text, 'Nicht ');
});

test('settings and learned words come back after a restart', () => {
  const first = new FakePhone();
  first.keyboard.pasted('my address');
  const second = new FakePhone(first.kept.settings, '["flick"]');
  second.touch('layer', 0, -45);
  assert.ok(second.view.layout.keys.some(({ label }) => label === 'my address'));
  second.touch('Done');
  second.type('flick');
  second.touch('g', 60);
  assert.equal(second.text, 'Flick ');
});

test('actions reach the phone', () => {
  const phone = new FakePhone();
  phone.touch('shift', 0, 45);
  phone.touch('back', 0, 45);
  phone.touch('x', 0, 45);
  assert.deepEqual(phone.calls, ['switch', 'hide', 'cut']);
});

test('touches reach the phone as sound and vibration', () => {
  const phone = new FakePhone();
  phone.touch('back');
  assert.deepEqual(phone.felt, ['light', 'delete']);
});

test('a field that asks for no capitals gets none, but its words are corrected', () => {
  const phone = new FakePhone();
  phone.keyboard.enterField(true, false, 'letters');
  phone.type('tje');
  phone.touch('g', 60);
  assert.equal(phone.text, 'the ');
});

test('settings are chosen on a page', () => {
  const phone = new FakePhone();
  phone.keyboard.choose('settings', 0);
  assert.equal(phone.view.page?.title, 'Settings');
  phone.keyboard.choose('bottomRow', 1);
  assert.equal(JSON.parse(phone.kept.settings).bottomRow, false);
  phone.keyboard.choose('done', 0);
  assert.equal(phone.view.page, null);
  assert.equal(phone.view.action?.face.label, 'Enter');
});

test('the emoji groups start with the last used ones and show the skin tone', () => {
  const phone = new FakePhone('{"skinTone":3,"emojis":["👍"]}');
  phone.touch('back', -40);
  const groups = JSON.parse(phone.keyboard.emojiGroups()) as { name: string; emojis: string[]; shown: string[] }[];
  assert.deepEqual([groups.length, groups[0].emojis, groups[0].shown], [9, ['👍'], ['👍🏽']]);
  phone.keyboard.pickEmoji('👍');
  assert.equal(phone.text, '👍🏽');
  phone.touch('back');
  assert.equal(phone.text, '');
  phone.keyboard.scrolledTo(8);
  assert.deepEqual([phone.view.emoji?.group, phone.view.notice], [8, 'Flags']);
});

test('a new cursor position drops the text that was known', () => {
  const phone = new FakePhone();
  phone.type('a');
  phone.touch('space');
  phone.type('a');
  phone.keyboard.down(9, 200, 60, 1e6);
  phone.runTimers();
  phone.keyboard.move(9, 180, 60);
  phone.keyboard.up(9);
  assert.deepEqual(phone.calls, ['cursor -2']);
  phone.keyboard.sync('a');
  phone.touch('g', -60);
  phone.touch('g', -60);
  assert.ok(phone.deleted <= 1, `${phone.deleted} characters deleted before the start of the text`);
});

test('deleting after a move of the cursor keeps small letters', () => {
  const phone = new FakePhone();
  phone.type('hello');
  phone.keyboard.down(9, 200, 60, 1e6);
  phone.runTimers();
  phone.keyboard.move(9, 180, 60);
  phone.keyboard.up(9);
  phone.touch('back');
  phone.type('l');
  assert.equal(phone.text, 'Helll');
});

test('an action that changes nothing sends no edit', () => {
  const phone = new FakePhone();
  phone.touch('g', 0, -45);
  assert.equal(phone.edits, 0);
  phone.type('a');
  assert.equal(phone.edits, 1);
  phone.touch('back');
  assert.equal(phone.edits, 2);
  assert.equal(phone.text, '');
});

test('correcting on the first line keeps the start of a long text', () => {
  const phone = new FakePhone();
  for (let i = 0; i < 40; i++) {
    phone.type('tje');
    phone.touch('g', 60);
    phone.keyboard.sync(phone.text);
  }
  assert.equal(phone.text, `The ${'the '.repeat(39)}`);
});

test('the bundler rejects files that import each other', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flicky-'));
  try {
    writeFileSync(join(folder, 'a.ts'), "import { b } from './b';\nexport const a = b;\n");
    writeFileSync(join(folder, 'b.ts'), "import { a } from './a';\nexport const b = a;\n");
    assert.throws(() => bundle(join(folder, 'a.ts'), 'x'), /imports itself/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('a touch sends only the parts of the board that changed', () => {
  const phone = new FakePhone();
  const parts = (act: () => void): string[] => {
    phone.drawn = [];
    act();
    return ['palette', 'layout', 'faces'].filter((part) => phone.drawn.some((view) => part in view));
  };
  phone.type('a');
  assert.deepEqual(parts(() => phone.type('b')), []);
  assert.deepEqual(parts(() => phone.touch('shift')), ['faces']);
  assert.deepEqual(parts(() => phone.touch('layer')), ['layout', 'faces']);
  assert.deepEqual(parts(() => phone.keyboard.setScreen(390, 844, true)), ['palette', 'faces']);
});

test('a fresh install asks for the language of the phone, and a change of it survives a restart', () => {
  const first = new FakePhone('', '', 'fr-FR', () => true);
  first.keyboard.choose('start fr', 0);
  assert.equal(first.view.layout.keys[0].label, 'a');
  first.type('aujourdhii');
  first.touch('g', 60);
  assert.equal(first.text, 'Aujourd\'hui ');
  first.touch('shift', 0, -45);
  const second = new FakePhone(first.kept.settings, '', 'fr-FR', () => true);
  second.type('tje');
  second.touch('g', 60);
  assert.equal(second.text, 'The ');
});

test('the keyboard speaks the language of the phone', () => {
  const phone = new FakePhone('', '', 'fr-FR');
  phone.keyboard.choose('emoji', 0);
  assert.equal(JSON.parse(phone.keyboard.emojiGroups())[0].name, 'Récents');
  phone.touch('layer');
  phone.keyboard.tell('selectFirst');
  assert.equal(phone.view.notice, 'Sélectionnez d’abord du texte');
});

test('a message that Return sent is noticed, and the empty field offers the pinned phrases', () => {
  const settings = { ...defaultSettings(), pinsPhrases: true, phrases: ['On my way'] };
  const phone = new FakePhone(JSON.stringify(settings));
  for (let i = 0; i < 3; i++) {
    phone.text = '';
    phone.keyboard.sync('', false);
    phone.runTimers();
    if (i === 0) assert.deepEqual(phone.view.options.words, ['On my way']);
    phone.text = 'See you soon';
    phone.keyboard.sync(phone.text, false);
    phone.touch('back', 0, -45);
    assert.equal(phone.text, 'See you soon\n');
  }
  phone.keyboard.sync('', false);
  phone.runTimers();
  assert.deepEqual(phone.view.options.words, ['Pin “See you soon”', 'No']);
  phone.keyboard.sync('', true);
  phone.runTimers();
  assert.ok(!phone.view.options.words.includes('No'));
});

test('a message that is sent from its middle, or left for another field, is not counted', () => {
  const phone = new FakePhone(JSON.stringify({ ...defaultSettings(), pinsPhrases: true }));
  const leave: (() => void)[] = [
    () => phone.keyboard.sync('See you', true),
    () => phone.keyboard.enterField(true, true, 'letters'),
  ];
  for (const step of leave) for (let i = 0; i < 3; i++) {
    phone.keyboard.sync('See you soon', false);
    step();
    phone.keyboard.sync('', false);
    phone.runTimers();
    assert.deepEqual(phone.view.options.words, []);
  }
  phone.keyboard.stop();
  assert.deepEqual(JSON.parse(phone.kept.settings).sentences, []);
});

test('the feedback row is only text on iPhone, and New shortcut leads back to the keys', () => {
  const phone = new FakePhone();
  phone.keyboard.choose('settings', 0);
  phone.keyboard.choose('tab', phone.view.page?.tabs?.names.indexOf('Words') ?? -1);
  const rows = phone.view.page?.sections.flatMap((section) => section.rows) ?? [];
  assert.equal(rows.find(({ title }) => title === 'Feedback')?.kind, 'info');
  phone.keyboard.choose('shortcut', 0);
  assert.ok(!phone.view.page);
});
