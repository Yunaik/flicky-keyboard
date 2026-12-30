import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import type { View } from '../entry/src/main/ets/engine/controller';
import { bundle } from '../scripts/bundle';
import { BRIDGE, SCRIPT } from '../scripts/build-android-script';
import { wordFile } from '../scripts/word-files';
import { native } from './native';

interface Script {
  start(settings: string, learned: string, locale: string): void;
  call(name: string, values: string): string | undefined;
  fire(timer: number): void;
}

/** The built script with an app that applies the edits to a text, as Brain.kt does. */
class FakeApp {
  text = '';
  sent: string[][] = [];
  view: Omit<View, 'pressed'> & { pressed: number } = JSON.parse('{}');
  private readonly script: Script;
  private clock = 0;

  constructor(settings = '{"letters":{"en":"qwerty"}}', locale = 'en-GB') {
    const send = (name: string, ...values: (string | number)[]): string | undefined => {
      this.sent.push([name, ...values.map(String)]);
      if (name === 'draw') this.view = { ...this.view, ...JSON.parse(String(values[0])) };
      if (name === 'edit') this.text = this.text.slice(0, this.text.length - Number(values[0])) + values[1];
      return name === 'has' ? 'true' : undefined;
    };
    const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(wordFile(name))).buffer;
    const scope: { app: object; flicky?: Script } = { app: { ...native, read, send } };
    createContext(scope);
    // QuickJS has no Intl.
    runInContext('delete globalThis.Intl', scope);
    runInContext(readFileSync(SCRIPT, 'utf8'), scope);
    assert.ok(scope.flicky);
    this.script = scope.flicky;
    this.script.start(settings, '', locale);
    this.call('setScreen', 412, 915, false, false);
    this.call('enterField', true, true, 'letters');
    this.call('sync', '');
  }

  call(name: string, ...values: unknown[]): string | undefined {
    return this.script.call(name, JSON.stringify(values));
  }

  /** The timers that were started and not stopped. */
  runTimers(): void {
    const stopped = this.sent.filter(([name]) => name === 'stopTimer').map(([, number]) => number);
    const due = this.sent.filter(([name, number]) => name === 'startTimer' && !stopped.includes(number)).map(([, number]) => number);
    this.sent = this.sent.filter(([name]) => !name.endsWith('Timer'));
    due.forEach((number) => this.script.fire(Number(number)));
  }

  touch(name: string, dx = 0, dy = 0): void {
    const { layout, boardHeight } = this.view;
    const key = layout.keys.find(({ label, kind }) => label === name || kind === name);
    assert.ok(key, name);
    const [x, y] = [(key.x + key.w / 2) * (412 / layout.columns), (key.y + 0.5) * (boardHeight / layout.rows)];
    this.call('down', 1, x, y, this.clock += 1000);
    if (dx !== 0 || dy !== 0) this.call('move', 1, x + dx, y + dy);
    this.call('up', 1);
  }
}

test('the script for Android is built from the current code', () => {
  assert.equal(readFileSync(SCRIPT, 'utf8'), bundle(BRIDGE, 'flicky'), 'run npm run android');
});

test('the script corrects a word without Intl and offers other words', () => {
  const app = new FakeApp();
  for (const letter of 'tje') app.touch(letter);
  app.runTimers();
  assert.equal(app.view.options.words[app.view.options.index], 'The');
  app.touch('g', 60);
  assert.equal(app.text, 'The ');
});

test('the text of the field replaces what the keyboard remembers, also when it is shorter', () => {
  const app = new FakeApp();
  for (const letter of 'one') app.touch(letter);
  app.touch('space');
  for (const letter of 'one') app.touch(letter);
  app.text = 'One';
  app.call('sync', app.text);
  app.touch('g', -60);
  assert.equal(app.text, '');
  // The start of the field asks for a capital, which the text from before would not.
  app.touch('a');
  assert.equal(app.text, 'A');
});

test('own words open as a page, and the photo theme asks the app for a picture', () => {
  const app = new FakeApp();
  app.call('choose', 'words', 0);
  assert.equal(app.view.page?.title, 'Dictionary');
  app.call('photoChosen', '/data/photo');
  assert.deepEqual([app.view.photo, app.view.palette.backdrop], ['/data/photo', 'photo']);
  assert.equal(JSON.parse(app.call('emojiGroups') as string).length, 9);
});

test('a field whose text is unknown gets no capital and loses only what is asked for', () => {
  const app = new FakeApp();
  app.text = 'see you at the bar';
  app.call('loseText');
  app.touch('n');
  assert.equal(app.text, 'see you at the barn');
  app.call('loseText');
  app.sent = [];
  app.touch('back');
  assert.deepEqual(app.sent.filter(([name]) => name === 'edit'), [['edit', '1', '']]);
});

test('a secret is pasted without being kept', () => {
  const app = new FakeApp();
  app.call('pasted', 'S3cret!pw', true);
  app.call('stop');
  app.call('pasted', ' ordinary', false);
  app.call('stop');
  const kept = app.sent.filter(([name]) => name === 'keep').map(([, , value]) => JSON.parse(value).clips);
  assert.deepEqual([app.text, kept[kept.length - 1]], ['S3cret!pw ordinary', [' ordinary']]);
});

test('the photo theme lets the app pick a picture', () => {
  const app = new FakeApp();
  app.call('choose', 'themes', 0);
  app.call('choose', 'theme photo', 0);
  assert.ok(app.sent.some(([name]) => name === 'choosePhoto'));
});

test('the feedback row opens the app', () => {
  const app = new FakeApp();
  app.call('choose', 'settings', 0);
  app.call('choose', 'tab', app.view.page?.tabs?.names.indexOf('Words') ?? -1);
  const rows = app.view.page?.sections.flatMap((section) => section.rows) ?? [];
  app.call('choose', rows.find(({ title }) => title === 'Feedback')?.id ?? '', 0);
  assert.ok(app.sent.some(([name]) => name === 'openApp'));
});

test('a fresh install asks for the language in the language of the phone', () => {
  const app = new FakeApp('', 'fr-CA');
  assert.equal(app.view.labels.done, 'OK');
  assert.match(app.view.page?.sections[0].rows[0].title ?? '', /^Français/);
});

test('a phone that stands half folded gets taller keys', () => {
  const app = new FakeApp();
  const flat = app.view.boardHeight;
  app.call('setScreen', 412, 915, false, true);
  assert.ok(app.view.boardHeight > flat);
});

test('undo writes nothing into other text that the app put in the place of a deleted word', () => {
  const app = new FakeApp();
  app.touch('a');
  app.touch('s', -60);
  app.text = 'Other';
  app.call('sync', app.text);
  app.touch('z', 0, 45);
  assert.equal(app.text, 'Other');
});
