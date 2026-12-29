import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host, View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { buildLexicon } from '../scripts/lexicon';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { ARRANGEMENTS, centerOf } from '../entry/src/main/ets/engine/layout';
import { PLAIN_FIELD, Session } from '../entry/src/main/ets/engine/session';
import type { Screen, Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings, NAVIGATION_SPACE } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { CONFIRMED } from './devices';
import { libraryOf } from './library';
import { native } from './native';

/** Pixels per vp from a coarse tablet-sized panel to the largest text on a sharp phone. */
const DENSITIES = [1.7, 2, 2.6, 3, 3.5];
/** HarmonyOS allows a keyboard panel 70% of the screen height. */
const MOST_HEIGHT = 0.7;
const LEAST_KEY_WIDTH = 25;
const LEAST_ROW_HEIGHT = 28;
const EMPTY = buildLexicon([], 'en');

let view: View;
let text = '';
const nothing = (): void => {};
const host: Host = {
  edit: ({ insert }) => { text += insert; },
  now: () => new Date(0),
  act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, save: nothing,
  choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, showsKeysUnderPage: true, fetchWords: nothing,
};

function keyboardOn(screen: Screen, language: Language, letters: (typeof ARRANGEMENTS)[number], changes: Partial<Settings> = {}): Controller {
  const session = new Session(native, libraryOf({ en: EMPTY, de: EMPTY }, {}), [], { learned: nothing, committed: nothing });
  session.start('', PLAIN_FIELD);
  const settings = { ...defaultSettings(), language, letters: { en: letters, de: letters }, ...changes };
  const controller = new Controller(session, host, EN, settings, () => nothing, (next) => { view = next; });
  controller.setScreen(screen);
  return controller;
}

function assertFits(screen: Screen, name: string): void {
  const height = view.pageHeight + view.stripHeight + view.boardHeight + view.lift + NAVIGATION_SPACE;
  assert.ok(height <= screen.height * MOST_HEIGHT, `${name}: the keyboard takes ${Math.round(height)} of ${screen.height}`);
}

/** A page that covers the keys has a layout without keys and no height of its own. */
function checkSettings(controller: Controller, screen: Screen, name: string): void {
  for (const layer of ['settings', 'languages'] as const) {
    controller.open(layer);
    assertFits(screen, `${name} ${layer}`);
    assert.equal(view.pageHeight > 0, view.layout.keys.length > 0, name);
    assert.ok(view.pageHeight === 0 || view.pageHeight >= 180, `${name}: the page is ${view.pageHeight} high`);
  }
  controller.open('letters');
}

function checkLetters(screen: Screen, name: string, language: Language, letters: (typeof ARRANGEMENTS)[number]): void {
  const controller = keyboardOn(screen, language, letters);
  assertFits(screen, name);
  const { keys, columns, rows } = view.layout;
  const [unit, row] = [screen.width / columns, view.boardHeight / rows];
  assert.ok(row >= LEAST_ROW_HEIGHT, `${name}: rows of ${row.toFixed(1)} vp`);
  assert.ok(unit >= LEAST_KEY_WIDTH, `${name} ${language} ${letters}: keys of ${unit.toFixed(1)} vp`);
  text = '';
  const typed = keys.filter((key) => key.kind === 'letter');
  typed.forEach((key, i) => {
    const { x, y } = centerOf(key);
    controller.down(1, x * unit, y * row, i * 1000);
    controller.up(1);
  });
  assert.equal(text, typed.map((key) => key.label).join(''), name);
  checkSettings(controller, screen, name);
}

function screensOf(short: number, long: number, folds: boolean): Screen[] {
  return [
    { width: short, height: long, halfFolded: false },
    { width: long, height: short, halfFolded: false },
    ...(folds ? [{ width: short, height: long, halfFolded: true }, { width: long, height: short, halfFolded: true }] : []),
  ];
}

function checkScreen(screen: Screen, name: string): void {
  checkLetters(screen, name, 'en', 'qwerty');
  checkLetters(screen, name, 'de', 'qwertz');
}

for (const { name, short, long, folds } of CONFIRMED) {
  test(`${name}: every letter types, upright and on its side`, () => {
    for (const density of DENSITIES) {
      for (const screen of screensOf(short / density, long / density, folds === true)) {
        checkScreen(screen, `${name} ${Math.round(screen.width)} x ${Math.round(screen.height)}`);
      }
    }
  });
}

test('every aspect ratio from square to 1 : 2.5 works, upright and on its side', () => {
  for (let tenths = 10; tenths <= 25; tenths += 1) {
    const ratio = tenths / 10;
    for (const width of [300, 345, 390, 430, 610, 711, 860]) {
      for (const screen of screensOf(width, width * ratio, true)) {
        checkScreen(screen, `1 : ${ratio.toFixed(1)} at ${Math.round(screen.width)} x ${Math.round(screen.height)}`);
      }
    }
  }
});

test('every arrangement works on the narrowest and the widest screen', () => {
  for (const letters of ARRANGEMENTS) {
    for (const language of ['en', 'de'] as Language[]) {
      for (const [width, height] of [[300, 640], [1225, 858]]) {
        checkLetters({ width, height, halfFolded: false }, `${width} x ${height}`, language, letters);
      }
    }
  }
});

test('every size, position and extra row fits every confirmed screen', () => {
  for (const { name, short, long } of CONFIRMED) {
    for (const [width, height] of [[short / 3, long / 3], [long / 3, short / 3]]) {
      for (const size of [0, 4]) for (const lift of [0, 1, 2]) for (const numberRow of [false, true]) {
        const screen = { width, height, halfFolded: false };
        const controller = keyboardOn(screen, 'en', 'qwerty', { size, lift, numberRow });
        assertFits(screen, `${name} size ${size} position ${lift}`);
        checkSettings(controller, screen, `${name} size ${size} position ${lift}`);
      }
    }
  }
});

test('emoji, clipboard, settings and themes also fit', () => {
  for (const [width, height] of [[300, 300], [345, 801], [801, 345], [711, 798], [798, 711], [712, 1107], [1107, 776]]) {
    const screen = { width, height, halfFolded: false };
    const controller = keyboardOn(screen, 'en', 'qwerty');
    for (const layer of ['emoji', 'clips', 'settings', 'themes', 'start'] as const) {
      controller.open(layer);
      assertFits(screen, `${layer} on ${width} x ${height}`);
    }
  }
});
