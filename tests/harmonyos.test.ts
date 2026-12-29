import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import type { Controller, View } from '../entry/src/main/ets/engine/controller';
import './kits/load';
import { calls, inputMethodEngine as ime, isHeard, keyboard, logged, phone, reset, send, stored, TextClient } from './kits/kits';

interface Service { onCreate(want: object): void; onDestroy(): void }
interface Runtime { controller: Controller | null; listen(listener: (view: View) => void): void; pasteTouched(isAllowed: boolean): void }

// Paths in variables, because TypeScript does not know files of ArkTS.
const [SERVICE, RUNTIME] = ['../entry/src/main/ets/ime/KeyboardService.ets', '../entry/src/main/ets/ime/Runtime.ets'];
const { default: KeyboardService } = await import(SERVICE) as { default: new () => Service };
const { runtime } = await import(RUNTIME) as { runtime: Runtime };
const WIDTH = 1280 / 3.5;

let service: Service;
let view: View;

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  reset();
  start();
});
afterEach(() => {
  service.onDestroy();
  mock.timers.reset();
  // A test that expects an error takes it out of the list.
  assert.deepEqual(logged, []);
});

function start(): void {
  service = new KeyboardService();
  service.onCreate({});
  runtime.listen((shown: View) => { view = shown; });
}

/** Lets the calls that wait for the system end. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 60; turn++) await Promise.resolve();
}

async function enter(inputPattern = ime.PATTERN_TEXT, enterKeyType = ime.ENTER_KEY_TYPE_NEWLINE): Promise<TextClient> {
  const client = new TextClient(inputPattern, enterKeyType);
  send('inputStart', keyboard, client);
  await settle();
  return client;
}

function middle(name: string): [number, number] {
  const { layout, boardHeight, left, right } = view;
  const key = layout.keys.find(({ kind, label }) => kind === name || label.toLowerCase() === name);
  assert.ok(key, `there is no key ${name}`);
  const unit = (WIDTH - left - right) / layout.columns;
  return [left + (key.x + key.w / 2) * unit, (key.y + 0.5) * boardHeight / layout.rows];
}

async function touch(name: string, right = 0, down = 0): Promise<void> {
  const [x, y] = middle(name);
  runtime.controller?.down(1, x, y, Date.now());
  if (right !== 0 || down !== 0) runtime.controller?.move(1, x + right, y + down);
  runtime.controller?.up(1);
  await settle();
}

async function type(word: string): Promise<void> {
  for (const letter of word) await touch(letter);
}

const count = (name: string): number => calls.filter((call) => call.startsWith(name)).length;
const kinds = (): string[] => view.layout.keys.map(({ kind }) => kind);

test('touches write corrected text into the app', async () => {
  const client = await enter();
  await type('hwllo');
  mock.timers.tick(1);
  assert.equal(view.options.words[view.options.index], 'Hello');
  await touch('g', 60);
  assert.equal(client.text, 'Hello ');
  await touch('g', -60);
  assert.equal(client.text, '');
});

test('the settings field of the app opens the settings, and the keys below them write into it', async () => {
  const client = new TextClient(ime.PATTERN_TEXT, ime.ENTER_KEY_TYPE_PREVIOUS);
  client.attribute = { ...client.attribute, bundleName: 'app.flicky.keyboard' };
  send('inputStart', keyboard, client);
  await settle();
  assert.equal(view.page?.title, 'Settings');
  await type('hwllo');
  await touch('g', 60);
  assert.deepEqual([client.text, view.page?.title], ['Hello ', 'Settings']);
});

test('text and capitals continue what the field already has', async () => {
  const client = new TextClient(ime.PATTERN_TEXT, ime.ENTER_KEY_TYPE_NEWLINE);
  client.text = 'I like hwll';
  send('inputStart', keyboard, client);
  await settle();
  await type('o');
  await touch('g', 60);
  assert.equal(client.text, 'I like hello ');
});

test('a cursor that moves is read once after a pause', async () => {
  const client = await enter();
  const before = count('getForward');
  client.text = 'thank yoi';
  send('selectionChange');
  send('selectionChange');
  mock.timers.tick(120);
  await settle();
  assert.equal(count('getForward'), before + 1);
  await touch('g', 60);
  assert.equal(client.text, 'thank you ');
});

test('a password is neither corrected nor learned, and numbers open the symbols', async () => {
  const client = await enter(ime.PATTERN_PASSWORD);
  await type('hwllo');
  await touch('g', 60);
  assert.equal(client.text.trim(), 'hwllo');
  // The words of an ordinary field appear a moment after the last touch.
  mock.timers.tick(1);
  assert.deepEqual(view.options.words, []);
  assert.equal(stored.has('learned'), false);
  await enter(ime.PATTERN_PHONE);
  assert.ok(view.faces.some(({ label }) => label === '7'));
});

test('a field that changes to a password while the keyboard is open stops the correction', async () => {
  const client = await enter();
  client.attribute = { inputPattern: ime.PATTERN_PASSWORD, enterKeyType: ime.ENTER_KEY_TYPE_GO };
  send('editorAttributeChanged', client.attribute);
  await type('hwllo');
  await touch('g', 60);
  assert.equal(client.text.trim(), 'hwllo');
});

test('enter writes a line break or does what the app asks for', async () => {
  const client = await enter();
  await touch('back', 0, -60);
  assert.equal(client.text, '\n');
  send('editorAttributeChanged', { inputPattern: ime.PATTERN_TEXT, enterKeyType: ime.ENTER_KEY_TYPE_GO });
  await touch('back', 0, -60);
  assert.equal(calls.at(-1), `sendKeyFunction ${ime.ENTER_KEY_TYPE_GO}`);
});

test('swipes select all, cut and copy', async () => {
  await enter();
  for (const letter of ['a', 'x', 'c']) await touch(letter, 0, 60);
  assert.deepEqual(calls.filter((call) => call.startsWith('sendExtendAction')), [ime.ExtendAction.SELECT_ALL, ime.ExtendAction.CUT, ime.ExtendAction.COPY].map((action) => `sendExtendAction ${action}`));
});

test('the paste swipe shows the Paste button of the system, which writes the text', async () => {
  const client = await enter();
  await touch('v', 0, 60);
  assert.equal(count('sendExtendAction'), 0);
  assert.ok(kinds().includes('paste'));
  phone.clipboard = 'my address';
  runtime.pasteTouched(true);
  await settle();
  assert.equal(client.text, 'my address');
  assert.match(stored.get('settings') as string, /my address/);
});

test('pasting says why nothing was written', async () => {
  const client = await enter();
  runtime.pasteTouched(false);
  assert.match(view.notice, /not allow/);
  for (const empty of ['', undefined]) {
    phone.clipboard = empty;
    runtime.pasteTouched(true);
    await settle();
    assert.match(view.notice, /no text/);
  }
  phone.fails.add('getData');
  runtime.pasteTouched(true);
  await settle();
  assert.match(view.notice, /Pasting did not work/);
  assert.deepEqual(logged.splice(0), ['pasteFailed 201 getData was refused']);
  assert.equal(client.text, '');
});

test('a held letter moves the cursor in both directions', async () => {
  await enter();
  for (const right of [60, -60]) {
    const [x, y] = middle('g');
    runtime.controller?.down(1, x, y, Date.now());
    mock.timers.tick(700);
    runtime.controller?.move(1, x + right, y);
    runtime.controller?.up(1);
    await settle();
  }
  const moves = calls.filter((call) => call.startsWith('moveCursor'));
  assert.deepEqual([...new Set(moves)], [`moveCursor ${ime.CURSOR_RIGHT}`, `moveCursor ${ime.CURSOR_LEFT}`]);
});

test('settings and words are there after the next start', async () => {
  await enter();
  runtime.controller?.choose('bottomRow', 2);
  await type('zorgblat');
  await touch('g', 0, -60);
  await settle();
  service.onDestroy();
  start();
  const client = await enter();
  assert.ok(!kinds().includes('space'));
  await type('zorgblat');
  await touch('g', 60);
  assert.equal(client.text, 'Zorgblat ');
});

test('the panel is as high as the keys and follows the screen', async () => {
  await settle();
  assert.deepEqual(calls.filter((call) => /^(createPanel|setUiContent)/.test(call)), ['createPanel', 'setUiContent pages/Keyboard']);
  const height = view.stripHeight + view.boardHeight + view.lift + 28;
  assert.equal(calls.findLast((call) => call.startsWith('resize')), `resize 1280 ${Math.round(height * 3.5)}`);
  phone.width = 2832;
  send('change');
  await settle();
  assert.match(calls.findLast((call) => call.startsWith('resize')) as string, /^resize 2832 /);
});

test('the keys follow the dark look of the phone', async () => {
  const light = JSON.stringify(view.palette);
  phone.dark = true;
  send('environment');
  assert.notEqual(JSON.stringify(view.palette), light);
  phone.dark = false;
  send('environment');
  assert.equal(JSON.stringify(view.palette), light);
});

test('the next keyboard is chosen, and hiding asks the system', async () => {
  await enter();
  await touch('shift', 0, 60);
  assert.equal(calls.at(-1), 'switchInputMethod other');
  await touch('back', 0, 60);
  assert.equal(calls.at(-1), 'hide');
  phone.keyboards = ['flicky'];
  const before = count('switchInputMethod');
  await touch('shift', 0, 60);
  assert.equal(count('switchInputMethod'), before);
});

test('keys are felt and heard, and a failure is logged once', async () => {
  await enter();
  await type('a');
  assert.ok(calls.includes('vibrate 8') && calls.includes('play 1'));
  runtime.controller?.choose('vibration', 2);
  await type('a');
  runtime.controller?.choose('vibration', 3);
  await type('a');
  assert.deepEqual(calls.filter((call) => call.startsWith('vibrate')).slice(-2), ['vibrate 16', 'vibrate 28']);
  phone.fails.add('vibrate');
  await type('bcd');
  assert.deepEqual(logged.splice(0), ['vibration 201 vibrate was refused']);
});

test('a chosen photo is copied and replaces the last one', async () => {
  await enter();
  phone.files = ['background-1', 'notes'];
  phone.photos = ['photo://1'];
  mock.timers.tick(5);
  runtime.controller?.open('themes');
  const host = (runtime as unknown as { host: { choosePhoto(): void } }).host;
  host.choosePhoto();
  await settle();
  assert.deepEqual(phone.files, ['notes', 'background-5']);
  assert.equal(view.photo, 'file://files/background-5');
  phone.photos = [];
  host.choosePhoto();
  await settle();
  assert.equal(view.photo, 'file://files/background-5');
  phone.fails.add('select');
  host.choosePhoto();
  await settle();
  assert.match(view.notice, /Choosing a photo did not work/);
  assert.deepEqual(logged.splice(0), ['photoFailed 201 select was refused']);
});

test('a half folded phone splits the keys', async () => {
  service.onDestroy();
  phone.foldable = true;
  phone.width = 2400;
  start();
  const { columns } = view.layout;
  phone.halfFolded = true;
  send('foldStatusChange');
  assert.notEqual(view.layout.columns, columns);
  service.onDestroy();
  assert.equal(isHeard('foldStatusChange'), false);
  start();
});

test('what the system refuses is logged and does not stop the keyboard', async () => {
  service.onDestroy();
  await settle();
  logged.length = 0;
  for (const name of ['createPanel', 'flush', 'hide', 'getInputMethods', 'off']) phone.fails.add(name);
  start();
  const client = await enter();
  runtime.controller?.choose('sound', 0);
  await touch('back', 0, 60);
  await touch('shift', 0, 60);
  await type('a');
  service.onDestroy();
  await settle();
  assert.equal(client.text, 'A');
  assert.deepEqual([...new Set(logged.splice(0).map((line) => line.split(' ')[0]))].sort(), ['environment', 'hide', 'panel', 'settings', 'switch']);
  phone.fails.clear();
  start();
});

test('missing word pairs leave the correction of single words', async () => {
  service.onDestroy();
  phone.missing = 'en.pairs';
  start();
  const client = await enter();
  await type('hwllo');
  await touch('g', 60);
  assert.equal(client.text, 'Hello ');
  assert.match(logged.splice(0).join(), /^en.pairs is missing$/);
});

test('an edit that the app refuses does not stop the next one', async () => {
  const client = await enter();
  phone.fails.add('insertText');
  await type('a');
  phone.fails.clear();
  await type('b');
  assert.equal(client.text, 'b');
  assert.match(logged.splice(0).join(), /^edit 201 [^,]*$/);
});

test('a closed field gets no more text, and the service listens to nothing after its end', async () => {
  const client = await enter();
  send('inputStop');
  await type('a');
  assert.equal(client.text, '');
  service.onDestroy();
  await settle();
  const events = ['inputStart', 'inputStop', 'selectionChange', 'editorAttributeChanged', 'environment', 'change'];
  assert.deepEqual(events.filter(isHeard), []);
  assert.ok(calls.includes('destroyPanel') && calls.includes('release'));
  start();
});
