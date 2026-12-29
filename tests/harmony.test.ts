import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { afterEach, test } from 'node:test';
import './kits/load';
import { logged } from './kits/kits';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { centerOf } from '../entry/src/main/ets/engine/layout';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { isHalfFolded, takesNumbers } from '../entry/src/main/ets/ime/codes';
import { buildLexicon } from '../scripts/lexicon';
import { libraryOf } from './library';
import { native } from './native';
import { ENGLISH } from './words';

// A path in a variable, because TypeScript does not know files of ArkTS.
const HOST = '../entry/src/main/ets/ime/HarmonyHost.ets';
const { HarmonyHost } = await import(HOST);

const [SEARCH, NEWLINE] = [3, 8];
const WIDTH = 360;
/** What HarmonyOS gives as the name of an Android app. */
const ANDROID = '';
afterEach(() => assert.deepEqual(logged, []));

const nothing = (): void => {};
const SILENT = { vibrate: nothing, click: nothing };

/** An app that keeps text and cursor when a function key arrives, and reports nothing then. */
class App {
  text: string;
  keys: number[] = [];
  actions: number[] = [];

  constructor(text: string) {
    this.text = text;
  }

  async insertText(text: string): Promise<void> { this.text += text; }
  async deleteForward(count: number): Promise<void> { this.text = this.text.slice(0, -count); }
  async getForward(): Promise<string> { return this.text; }
  async sendKeyFunction(key: number): Promise<void> { this.keys.push(key); }
  async sendExtendAction(action: number): Promise<void> { this.actions.push(action); }
}

/** The keyboard in a field of the app, with the part of Runtime that reads the text again. */
class Keyboard {
  private view!: View;
  private readonly controller: Controller;

  constructor(app: App, enterKey: number) {
    const session: Session = new Session(
      native, libraryOf({ en: buildLexicon(ENGLISH, 'en') }, {}), [], { learned: () => {}, committed: (commit) => this.controller.wordFinished(commit) },
    );
    const read = (): void => host.readBefore((text: string) => {
      session.sync(text);
      this.controller.refresh();
    });
    const host = new HarmonyHost(nothing, nothing, () => setTimeout(read, 1), () => this.controller.open('clips'), SILENT, nothing);
    host.attach({}, app, 'com.example.shop');
    host.setEnterKey(enterKey);
    this.controller = new Controller(session, host, EN, defaultSettings(), () => () => {}, (view) => { this.view = view; });
    this.controller.setScreen({ width: WIDTH, height: 780, halfFolded: false });
    session.start(app.text, TEXT_FIELD);
    this.controller.refresh();
  }

  shows(kind: string): boolean {
    return this.view.layout.keys.some((key) => key.kind === kind);
  }

  /** Touches a key, moves the finger by this far, and waits until the app has answered. */
  async touch(name: string, across: number, down: number): Promise<void> {
    const { columns, rows, keys } = this.view.layout;
    const key = keys.find(({ label, kind }) => label === name || kind === name);
    assert.ok(key, name);
    const { x, y } = centerOf(key);
    const [left, top] = [(x / columns) * WIDTH, (y / rows) * this.view.boardHeight];
    this.controller.down(1, left, top, 0);
    this.controller.move(1, left + across, top + down);
    this.controller.up(1);
    await wait(20);
  }
}

for (const [enterKey, letter, deleted] of [[SEARCH, 'the hellos', 'the '], [NEWLINE, 'the hello\nS', 'the ']] as const) {
  test(`after Enter with the function ${enterKey} the keyboard goes on with the text that the app has`, async () => {
    for (const [result, key, across] of [[letter, 's', 0], [deleted, 'g', -40]] as const) {
      const app = new App('the hello');
      const keyboard = new Keyboard(app, enterKey);
      await keyboard.touch('back', 0, -40);
      assert.deepEqual(app.keys, enterKey === SEARCH ? [SEARCH] : []);
      await keyboard.touch(key, across, 0);
      assert.equal(app.text, result);
    }
  });
}

for (const name of ['com.example.shop', ANDROID]) test(`an edit without a change leaves the news of a moved cursor from ${name === ANDROID ? 'an Android app' : 'an app'}`, async () => {
  const host = new HarmonyHost(nothing, nothing, nothing, nothing, SILENT, nothing);
  host.attach({}, new App('the'), name);
  const seen: string[] = [];
  host.cursor.moved(3, 3);
  host.readBefore((text: string) => seen.push(text));
  host.edit({ deleteBefore: 0, insert: '' });
  await wait(5);
  assert.deepEqual([host.cursor.look(), seen], ['unknown', name === ANDROID ? [] : ['the']]);
});

test('the paste swipe shows the Paste button, because most apps may not read the clipboard for a keyboard', async () => {
  const app = new App('the ');
  const keyboard = new Keyboard(app, NEWLINE);
  for (const key of ['a', 'x', 'c']) await keyboard.touch(key, 0, 40);
  assert.deepEqual([app.actions, keyboard.shows('paste')], [[0, 3, 4], false]);
  await keyboard.touch('v', 0, 40);
  assert.deepEqual([app.actions, keyboard.shows('paste')], [[0, 3, 4], true]);
});

test('fields for numbers, prices, PINs and codes open with digits, and no other field does', () => {
  // -1 to 13 are the documented patterns, 15 is the numeric code of newer versions.
  const patterns = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15];
  assert.deepEqual(patterns.filter(takesNumbers), [2, 3, 4, 8, 9, 12, 13, 15]);
});

test('a phone is half folded when a hinge under its open screen is', () => {
  // All values of FoldStatus; at 22 only the panel beside both hinges is on.
  const statuses = [0, 1, 2, 3, 11, 12, 13, 21, 22, 23];
  assert.deepEqual(statuses.filter(isHalfFolded), [3, 13, 21, 23]);
});
