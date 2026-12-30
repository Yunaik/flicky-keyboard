import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { KeyLayout, Palette, Scheme } from '../entry/src/main/ets/engine/theme';
import { barColors, groupOf, HUE_STEP, KEY_LAYOUTS, paletteFor, paletteFromHue, sheetOf, THEME_GROUPS, THEME_NAMES, themeLabel } from '../entry/src/main/ets/engine/theme';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { mix } from '../entry/src/main/ets/engine/tint';

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio; 4.5 is the usual minimum for text. */
function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

function pairs(palette: Palette): [string, string, string][] {
  const behindFlatKeys = [...palette.board, palette.band].filter((color) => color.length > 0);
  const under = (color: string): string[] => (color.length > 0 ? [color] : behindFlatKeys);
  return [
    ...under(palette.key).map((back): [string, string, string] => ['letter', palette.ink, back]),
    ...under(palette.special).map((back): [string, string, string] => ['special', palette.specialInk, back]),
    ...under(palette.agent).map((back): [string, string, string] => ['agent', palette.agentInk, back]),
    ['pressed', palette.ink, palette.pressed],
    ['suggestion', palette.quiet, palette.board[0]],
    ['chosen suggestion', palette.ink, palette.board[0]],
  ];
}

function assertReadable(palette: Palette, least: number, name: string): void {
  for (const [what, ink, back] of pairs(palette)) {
    assert.ok(contrast(ink, back) >= least, `${name} ${what}: ${ink} on ${back} is ${contrast(ink, back).toFixed(2)}`);
  }
}

for (const name of THEME_NAMES) {
  test(`${name} is readable in light and dark`, () => {
    for (const scheme of ['light', 'dark'] as Scheme[]) {
      for (const keyLayout of KEY_LAYOUTS) {
        assertReadable(paletteFor({ theme: name, scheme, hue: 0, keyLayout }, false), 4.5, `${scheme} ${keyLayout}`);
      }
    }
  });
}

test('my colour is readable for every hue', () => {
  for (let hue = 0; hue < 360; hue += HUE_STEP) {
    for (const isDark of [false, true]) assertReadable(paletteFromHue(hue, isDark), 4.5, `${hue} ${isDark}`);
  }
});

test('letters are readable on every colour of the landscapes', () => {
  for (const theme of ['mountains', 'dunes'] as const) {
    const path = join(import.meta.dirname, `../entry/src/main/resources/base/media/${theme}.svg`);
    const fills = [...readFileSync(path, 'utf8').matchAll(/fill="(#[0-9A-F]{6})"/g)].map((match) => match[1]);
    const { ink, quiet } = paletteFor({ theme, scheme: 'auto', hue: 0, keyLayout: 'theme' }, false);
    assert.ok(fills.length >= 5);
    for (const fill of fills) for (const text of [ink, quiet]) assert.ok(contrast(text, fill) >= 4.5, `${text} on ${fill}`);
  }
});

test('letters are readable even on a white photo', () => {
  const { ink, quiet, shade } = paletteFor({ theme: 'photo', scheme: 'auto', hue: 0, keyLayout: 'theme' }, false);
  const shaded = Math.round(255 * (1 - shade)).toString(16).padStart(2, '0');
  for (const text of [ink, quiet]) assert.ok(contrast(text, `#${shaded.repeat(3)}`) >= 4.5, text);
});

test('automatic colours follow the system, fixed ones do not', () => {
  assert.equal(paletteFor({ theme: 'flat', scheme: 'auto', hue: 0, keyLayout: 'theme' }, true), paletteFor({ theme: 'flat', scheme: 'dark', hue: 0, keyLayout: 'theme' }, false));
  assert.equal(paletteFor({ theme: 'flat', scheme: 'auto', hue: 0, keyLayout: 'theme' }, false), paletteFor({ theme: 'flat', scheme: 'light', hue: 0, keyLayout: 'theme' }, true));
  assert.notEqual(paletteFor({ theme: 'flat', scheme: 'light', hue: 0, keyLayout: 'theme' }, false), paletteFor({ theme: 'flat', scheme: 'dark', hue: 0, keyLayout: 'theme' }, false));
});

test('every theme is in one group and has its own title', () => {
  assert.deepEqual(THEME_GROUPS.flatMap(({ names }) => names).sort(), [...THEME_NAMES].sort());
  assert.equal(new Set(THEME_NAMES.map(themeLabel)).size, THEME_NAMES.length);
  THEME_GROUPS.forEach(({ names }, at) => names.forEach((name) => assert.equal(groupOf(name), at)));
});

test('a key layout gives each theme the same shape and never changes its board or letters', () => {
  const look = (theme: (typeof THEME_NAMES)[number], keyLayout: KeyLayout): Palette => paletteFor({ theme, scheme: 'light', hue: 0, keyLayout }, false);
  for (const theme of THEME_NAMES) {
    const own = look(theme, 'theme');
    for (const keyLayout of KEY_LAYOUTS.filter((name) => name !== 'theme')) {
      const changed = look(theme, keyLayout);
      const { gap, radius } = look('teal', keyLayout);
      assert.deepEqual([changed.board, changed.ink, changed.gap, changed.radius], [own.board, own.ink, gap, radius], `${theme} ${keyLayout}`);
      assert.equal(changed.key === '', keyLayout === 'flat', `${theme} ${keyLayout}`);
      if (own.key === '' && keyLayout !== 'flat') assert.equal(changed.band, '', `${theme} ${keyLayout}`);
    }
  }
});

/** The board from the top to the bottom, also between the two colours. */
function boardColors({ board: [top, bottom] }: Palette): string[] {
  return Array.from({ length: 21 }, (_, at) => mix(top, bottom, at / 20));
}

test('keys and touched keys stand out on the whole board in every layout that a theme was not drawn for', () => {
  for (const theme of THEME_NAMES) {
    for (const scheme of ['light', 'dark'] as Scheme[]) {
      const own = paletteFor({ theme, scheme, hue: 0, keyLayout: 'theme' }, false);
      for (const keyLayout of KEY_LAYOUTS.filter((name) => name !== 'theme' && (name === 'flat') !== (own.key === ''))) {
        const palette = paletteFor({ theme, scheme, hue: 0, keyLayout }, false);
        const stands = (what: string, color: string, least: number): void => {
          const worst = Math.min(...boardColors(palette).map((board) => contrast(color, board)));
          assert.ok(worst >= least, `${theme} ${scheme} ${keyLayout} ${what} ${worst.toFixed(2)}`);
        };
        if (keyLayout === 'flat') stands('pressed', palette.pressed, 1.2);
        else if (own.key === '') stands('key', palette.key, 1.1);
      }
    }
  }
});

test('flat keys get a strip on a board of one colour and none on a gradient', () => {
  for (const theme of THEME_NAMES) {
    for (const scheme of ['light', 'dark'] as Scheme[]) {
      if (paletteFor({ theme, scheme, hue: 0, keyLayout: 'theme' }, false).key === '') continue;
      const { board: [top, bottom], band } = paletteFor({ theme, scheme, hue: 0, keyLayout: 'flat' }, false);
      assert.equal(band === '', top !== bottom, `${theme} ${scheme}`);
    }
  }
});

test('the default is Teal with its own round keys, and its flat form keeps the colours', () => {
  const { theme, scheme, hue, keyLayout } = defaultSettings();
  assert.deepEqual([theme, keyLayout], ['teal', 'theme']);
  for (const isDark of [false, true]) {
    const own = paletteFor({ theme, scheme, hue, keyLayout }, isDark);
    assert.deepEqual([own.radius, own.gap], [13, 3]);
    const flat = paletteFor({ theme, scheme, hue, keyLayout: 'flat' }, isDark);
    assert.deepEqual([flat.key, flat.special, flat.agent, flat.edge, flat.gap], ['', '', '', '', 0]);
    assert.deepEqual([flat.specialInk, flat.agentInk], [own.specialInk, own.agent]);
    assert.ok(flat.band !== '' && flat.band !== flat.board[0]);
  }
});

test('the bar marks the next word with the accent of the theme, also without key shapes', () => {
  const colors = (keyLayout: KeyLayout, theme: 'teal' | 'lagoon' | 'cobalt') => barColors(paletteFor({ theme, scheme: 'light', hue: 0, keyLayout }, false)).next;
  assert.deepEqual([colors('theme', 'teal').color, colors('theme', 'teal').ink], ['#0B7285', '#FFFFFF']);
  assert.deepEqual([colors('flat', 'teal').color, colors('flat', 'teal').ink], ['#0B7285', '#F0F4F5']);
  assert.deepEqual([colors('theme', 'lagoon').color, colors('theme', 'lagoon').ink], ['#B8F5E2', '#0C6B68']);
  const lagoon = paletteFor({ theme: 'lagoon', scheme: 'light', hue: 0, keyLayout: 'theme' }, false);
  assert.equal(barColors(lagoon).written.color, mix(lagoon.board[0], lagoon.ink, 0.12));
  // The accent of Cobalt is as dark as its board, so the letters give the colour.
  assert.deepEqual([colors('theme', 'cobalt').color, colors('theme', 'cobalt').ink], ['#35C3FF', '#1F1F1F']);
});

test('the pages above the keys are readable in the colours of every theme', () => {
  const check = (palette: Palette, name: string): void => {
    const { ground, card, chip, ink, quiet, accent, onAccent, isDark } = sheetOf(palette);
    const pairs = [[ink, ground], [ink, card], [ink, chip], [quiet, ground], [quiet, card], [accent, ground], [accent, card], [onAccent, accent]];
    for (const [text, back] of pairs) assert.ok(contrast(text, back) >= 4.5, `${name}: ${text} on ${back} is ${contrast(text, back).toFixed(2)}`);
    assert.equal(isDark, luminance(ink) > luminance(ground), name);
    assert.equal(ground, palette.board[0]);
  };
  assert.equal(sheetOf(paletteFor({ theme: 'teal', scheme: 'light', hue: 0, keyLayout: 'theme' }, false)).accent, '#0B7285');
  for (const theme of THEME_NAMES) for (const scheme of ['light', 'dark'] as Scheme[]) for (const keyLayout of KEY_LAYOUTS) {
    check(paletteFor({ theme, scheme, hue: 0, keyLayout }, false), `${theme} ${scheme} ${keyLayout}`);
  }
  for (let hue = 0; hue < 360; hue += HUE_STEP) for (const isDark of [false, true]) check(paletteFromHue(hue, isDark), `${hue} ${isDark}`);
});
