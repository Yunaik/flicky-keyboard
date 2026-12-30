import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LANGUAGE_CODES } from '../entry/src/main/ets/engine/languages';
import type { Arrangement, Layout, Shape } from '../entry/src/main/ets/engine/layout';
import { aimedKey, ARRANGEMENTS, centerOf, emojiLayout, gridLayout, keyAt, letterKeyAt, letterLayout, moreSymbolLayout, symbolLayout } from '../entry/src/main/ets/engine/layout';
import { statisticsPage } from '../entry/src/main/ets/engine/page';
import { defaultSettings, liftHeight, panelShape, parseSettings, startedIn, withClip } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { shapeOf } from './shape';

const WHOLE: Shape = shapeOf(0, true);
const SPLIT: Shape = shapeOf(16, true);

function rowOf(layout: Layout, y: number): string {
  return layout.keys.filter((key) => key.y === y).sort((a, b) => a.x - b.x).map((key) => key.label).join(' ');
}

test('split halves repeat G and V on both sides', () => {
  const english = letterLayout('en', SPLIT);
  assert.equal(rowOf(english, 1), 'a s d f g g h j k l');
  assert.equal(rowOf(english, 2), 'shift z x c v v b n m back');
  const german = letterLayout('de', SPLIT);
  assert.equal(rowOf(german, 0), 'q w e r t z u i o p');
  assert.equal(rowOf(german, 1), 'a s d f g g h j k l');
  assert.equal(rowOf(german, 2), 'shift y x c v v b n m back');
});

function withLetters(letters: Arrangement, columns: number): Shape {
  return { ...shapeOf(columns, true), letters: { en: letters, de: letters } };
}

test('every arrangement has all letters, whole and split', () => {
  for (const letters of ARRANGEMENTS) {
    for (const columns of [0, 16]) {
      const { keys } = letterLayout('en', withLetters(letters, columns));
      const labels = keys.filter((key) => key.kind === 'letter').map((key) => key.label);
      const wanted = letters === 'turkish' ? 'abcçdefgğhıijklmnoöpqrsştuüvwxyz' : letters === 'spanish' ? 'abcdefghijklmnñopqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz';
      assert.deepEqual([...new Set(labels)].sort(), wanted.split('').sort(), `${letters} ${columns}`);
      if (columns === 0) assert.equal(labels.length, wanted.length, letters);
    }
  }
});

test('Turkish has its own letters at the right end of each row', () => {
  const turkish = letterLayout('tr', WHOLE);
  assert.equal(rowOf(turkish, 0), 'q w e r t y u ı o p ğ ü');
  assert.equal(rowOf(turkish, 1), 'a s d f g h j k l ş i');
  assert.equal(rowOf(turkish, 2), 'shift z x c v b n m ö ç back');
});

test('Spanish has ñ beside l, and qwerty can still be chosen', () => {
  for (const language of ['es', 'es_419'] as const) {
    const spanish = letterLayout(language, WHOLE);
    assert.equal(rowOf(spanish, 0), 'q w e r t y u i o p');
    assert.equal(rowOf(spanish, 1), 'a s d f g h j k l ñ');
    assert.equal(rowOf(spanish, 2), 'shift z x c v b n m back');
  }
  assert.equal(rowOf(letterLayout('es', { ...WHOLE, letters: { es: 'qwerty' } }), 1), 'a s d f g h j k l');
});

test('shift and backspace stay wide enough beside the long last row of Dvorak', () => {
  for (const columns of [0, 16]) {
    const { keys } = letterLayout('en', withLetters('dvorak', columns));
    for (const key of keys.filter((k) => k.kind === 'shift' || k.kind === 'back')) assert.ok(key.w >= 1, `${key.label} ${key.w}`);
  }
});

test('keys never overlap and stay on the board', () => {
  const extras = { numberRow: true, periodKey: true };
  const layouts = [
    ...ARRANGEMENTS.flatMap((l) => [0, 16].map((columns) => letterLayout('de', { ...withLetters(l, columns), ...extras }))),
    ...ARRANGEMENTS.flatMap((letters) => [0, 16].map((columns) => letterLayout('de', withLetters(letters, columns)))),
    ...LANGUAGE_CODES.flatMap((l) => [WHOLE, SPLIT, shapeOf(5, false)].flatMap((shape) => [letterLayout(l, shape), symbolLayout(l, shape), moreSymbolLayout(shape)])),
    symbolLayout('en', { ...WHOLE, bottomRow: false }), gridLayout(4, 'abcdefg'.split('').map((label) => ({ kind: 'theme', label }))),
  ];
  for (const { columns, rows, keys } of layouts) {
    for (const key of keys) {
      assert.ok(key.w > 0 && key.x >= 0 && key.x + key.w <= columns + 1e-9 && key.y < rows, JSON.stringify(key));
      const touching = keys.filter((o) => o !== key && o.y === key.y && o.x < key.x + key.w - 1e-9 && key.x < o.x + o.w - 1e-9);
      assert.deepEqual(touching, [], JSON.stringify(key));
    }
  }
});

test('letters with accents share a row above the symbols, in both halves of a split board', () => {
  const spanish = (columns: number) => symbolLayout('es', shapeOf(columns, true));
  assert.equal(rowOf(spanish(0), 0), 'á é í ó ú ü ñ ¿ ¡');
  assert.equal(rowOf(spanish(0), 1), rowOf(symbolLayout('en', WHOLE), 0));
  const { columns, keys } = spanish(16);
  const top = keys.filter((key) => key.kind === 'extra');
  assert.equal(top[0].x, 0);
  assert.equal(top.filter((key) => key.x + key.w <= columns / 2).map((key) => key.label).join(''), 'áéíóú');
  assert.equal(top.filter((key) => key.x >= columns / 2).map((key) => key.label).join(''), 'üñ¿¡');
});

test('the two pages of symbols have every mark of a computer keyboard, each once', () => {
  for (const columns of [0, 16]) {
    const pages = [symbolLayout('en', shapeOf(columns, true)), moreSymbolLayout(shapeOf(columns, true))];
    const labels = pages.flatMap(({ keys }) => keys.filter(({ kind }) => kind === 'letter').map(({ label }) => label));
    assert.equal(new Set(labels).size, labels.length);
    const missing = '!"#$%&\'()*+,-./0123456789:;<=>?@[\\]^_`{|}~'.split('').filter((mark) => !labels.includes(mark));
    assert.deepEqual(missing, [], `${columns}`);
  }
});

test('the key in the corner of the symbols leads to the other page, and stays shift below accents', () => {
  const corner = (layout: Layout) => layout.keys.find(({ x, y }) => x === 0 && y === layout.rows - 2);
  assert.deepEqual([corner(symbolLayout('en', WHOLE))?.kind, corner(symbolLayout('en', WHOLE))?.label], ['page', '#+=']);
  assert.deepEqual([corner(moreSymbolLayout(WHOLE))?.kind, corner(moreSymbolLayout(WHOLE))?.label], ['page', '123']);
  assert.equal(corner(symbolLayout('es', WHOLE))?.kind, 'shift');
  assert.equal(corner(symbolLayout('ar', WHOLE))?.kind, 'page');
});

test('a language that is off has its usual layout', () => {
  assert.equal(rowOf(letterLayout('fr', WHOLE), 0), 'a z e r t y u i o p');
});

test('a split board keeps a gap even when the screen is too narrow for one', () => {
  assert.deepEqual(letterLayout('de', shapeOf(1, true)), letterLayout('de', shapeOf(5, true)));
  const { keys } = letterLayout('de', shapeOf(5, true));
  const top = keys.filter((key) => key.y === 0).sort((a, b) => a.x - b.x);
  assert.ok(Math.max(...top.map((key, i) => (i === 0 ? 0 : key.x - top[i - 1].x - 1))) >= 2);
});

test('a tap on a border goes to the letter that can continue the word', () => {
  const layout = letterLayout('en', WHOLE);
  const border = { x: 3.02, y: 0.5 };
  assert.equal(letterKeyAt(layout, border, new Map()).label, 'r');
  assert.equal(letterKeyAt(layout, border, new Map([['e', 200], ['r', 10]])).label, 'e');
});

test('a tap near the middle of a key always gives that key', () => {
  const layout = letterLayout('en', WHOLE);
  const next = new Map('qwertyuiopasdfghjklzxcvbnm'.split('').map((letter) => [letter, letter === 'e' ? 255 : 1]));
  for (const key of layout.keys.filter((k) => k.kind === 'letter')) {
    const { x, y } = centerOf(key);
    assert.equal(letterKeyAt(layout, { x: x + 0.2, y: y - 0.2 }, next).label, key.label);
  }
});

test('taps outside the keys go to the nearest key', () => {
  const layout = letterLayout('en', WHOLE);
  assert.equal(keyAt(layout, { x: 0.1, y: 1.5 }).label, 'a');
  assert.equal(keyAt(layout, { x: 5.1, y: -3 }).label, 'y');
  assert.equal(keyAt(layout, { x: 0.2, y: 2.9 }).kind, 'shift');
  assert.equal(keyAt(layout, { x: 9.9, y: 3.9 }).kind, 'action');
});

test('the board follows the screen', () => {
  const settings = defaultSettings();
  const shape = (width: number, height: number, halfFolded: boolean) => panelShape(settings, { width, height, halfFolded });
  const { letters } = settings;
  const extras = { numberRow: false, periodKey: false };
  assert.deepEqual(shape(360, 780, false), { columns: 0, bottomRow: true, ...extras, letters, rowHeight: 52 });
  assert.deepEqual(shape(1008, 712, false), { columns: 16, bottomRow: true, ...extras, letters, rowHeight: 52 });
  assert.deepEqual(shape(712, 1008, true), { columns: 0, bottomRow: true, ...extras, letters, rowHeight: 64 });
  assert.equal(shape(780, 360, false).rowHeight, 42);
  assert.equal(shape(326, 326, false).rowHeight, 37);
  assert.equal(panelShape({ ...settings, split: 'off' }, { width: 1008, height: 712, halfFolded: false }).columns, 0);
  assert.ok(panelShape({ ...settings, split: 'on' }, { width: 360, height: 780, halfFolded: false }).columns > 0);
});

test('settings survive storage, and older records get defaults', () => {
  const changed = { ...defaultSettings(), hand: 'left' as const, words: 7 };
  assert.deepEqual(parseSettings(JSON.stringify(changed)), changed);
  assert.deepEqual(parseSettings('{"lift":2}'), { ...defaultSettings(), lift: 2, hasChosenLanguage: true, hasSwiped: true });
});

test('a fresh install has not chosen a language, and every older one has', () => {
  assert.deepEqual(parseSettings(''), defaultSettings());
  assert.equal(parseSettings('').hasChosenLanguage, false);
  assert.equal(parseSettings('{"lift":2}').hasChosenLanguage, true);
  assert.equal(parseSettings(JSON.stringify(parseSettings(''))).hasChosenLanguage, false);
});

test('the first language is turned on beside English and keeps the letters of languages that are on', () => {
  const fresh = defaultSettings();
  assert.deepEqual(startedIn(fresh, 'en'), { ...fresh, hasChosenLanguage: true });
  assert.deepEqual(startedIn(fresh, 'fr'), { ...fresh, hasChosenLanguage: true, language: 'fr', letters: { en: 'qwerty', fr: 'azerty' } });
  assert.deepEqual(startedIn({ ...fresh, letters: { en: 'dvorak' } }, 'en').letters, { en: 'dvorak' });
});

test('stored settings keep the language that was written last', () => {
  assert.equal(parseSettings('{"lift":2}').language, 'en');
  assert.equal(parseSettings('{"letters":{"de":"qwertz","es":"qwerty"}}').language, 'de');
  assert.equal(parseSettings('{"letters":{"de":"qwertz","es":"qwerty"},"language":"es"}').language, 'es');
  assert.equal(parseSettings('{"language":"later"}').language, 'en');
});

test('after a complete word a tap near the space bar is a space, before that it is a letter', () => {
  const layout = letterLayout('en', shapeOf(0, true));
  const n = centerOf(layout.keys.find((key) => key.label === 'n')!);
  const [below, above] = [{ x: n.x, y: 3.2 }, { x: n.x, y: 2.85 }];
  const likely = new Map([['n', 180]]);
  assert.equal(aimedKey(layout, below, likely, false).label, 'n');
  assert.equal(aimedKey(layout, below, likely, true).kind, 'space');
  assert.equal(aimedKey(layout, above, likely, true).label, 'n');
  assert.equal(aimedKey(layout, above, new Map([['e', 180]]), true).kind, 'space');
  assert.equal(aimedKey(layout, above, new Map([['e', 180]]), false).label, 'n');
});

test('a larger size gives taller keys and a higher position lifts the board', () => {
  const settings = defaultSettings();
  const screen = { width: 360, height: 780, halfFolded: false };
  const heights = [0, 1, 2, 3, 4].map((size) => panelShape({ ...settings, size }, screen).rowHeight);
  assert.deepEqual(heights, [...new Set(heights)].sort((a, b) => a - b));
  assert.deepEqual([0, 1, 2].map((lift) => liftHeight({ ...settings, lift }, screen, 208) > 0), [false, true, true]);
  assert.ok(liftHeight({ ...settings, lift: 2 }, screen, 208) > liftHeight({ ...settings, lift: 1 }, screen, 208));
});

test('the clipboard list keeps the newest seven texts, without blank or very long ones', () => {
  const texts = ['a'.repeat(500), 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'c'];
  const { clips } = [...texts, ' \n', 'x'.repeat(501)].reduce(withClip, defaultSettings());
  assert.deepEqual(clips, ['c', 'h', 'g', 'f', 'e', 'd', 'b']);
  assert.deepEqual(withClip(defaultSettings(), texts[0]).clips, [texts[0]]);
});

test('the statistics tell in which direction the touches are off', () => {
  const aim = (x: number, y: number): string | undefined =>
    statisticsPage({ ...defaultSettings(), touch: { all: { x, y, touches: 50 }, letters: {} } }, 0, new Date(2026, 0, 1), EN)
      .sections.flatMap(({ rows }) => rows).find(({ title }) => title === 'Aim')?.value;
  assert.deepEqual([aim(-0.12, 0.05), aim(0.3, -0.2)], ['12% left, 5% low', '30% right, 20% high']);
});

test('the keys beside the emoji fill the lowest row and leave backspace where the letters have it', () => {
  for (const hasBottomRow of [true, false]) {
    for (const parts of [0, 16]) {
      const letters = letterLayout('en', shapeOf(parts, hasBottomRow));
      const layout = emojiLayout(letters, 9);
      const [back, abc] = (['back', 'layer'] as const).map((wanted) => layout.keys.find(({ kind }) => kind === wanted));
      const place = letters.keys.find(({ kind }) => kind === (hasBottomRow ? 'layer' : 'shift'));
      assert.deepEqual(back, letters.keys.find(({ kind }) => kind === 'back'));
      assert.deepEqual([abc?.label, abc?.x, abc?.y, abc?.w], ['ABC', place?.x, place?.y, place?.w]);
      const row = layout.keys.filter(({ y }) => y === abc?.y).sort((a, b) => a.x - b.x);
      row.slice(1).forEach(({ x }, i) => assert.ok(Math.abs(x - row[i].x - row[i].w) < 1e-9, `a gap or an overlap at ${x}`));
      const last = row[row.length - 1];
      assert.ok(Math.abs(last.x + last.w - layout.columns) < 1e-9);
    }
  }
});
