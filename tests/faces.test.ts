import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { facesOf, shortcutLabel } from '../entry/src/main/ets/engine/faces';
import { EMOJI_ICONS, ICON_SETS, iconIn } from '../entry/src/main/ets/engine/icons';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { paletteFor } from '../entry/src/main/ets/engine/theme';

const ENGLAND = '🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';

function clipLabel(text: string): string {
  const settings = defaultSettings();
  const scene = {
    texts: EN, settings, isSystemDark: false, language: 'en' as const, hasLetters: true, showsShortcuts: false, isUpper: false, isLocked: false, isCorrecting: true, emojiGroup: -1,
  };
  return facesOf({ columns: 1, rows: 1, keys: [{ kind: 'clip', label: text, x: 0, y: 0, w: 1 }] }, paletteFor(settings, false), scene)[0].label;
}

test('the label of a shortcut has whole emoji, each counted as one character', () => {
  const labels: [string, string][] = [
    ['👨‍👩‍👧‍👦', '👨‍👩‍👧‍👦'], ['🧑‍🤝‍🧑', '🧑‍🤝‍🧑'], [ENGLAND, ENGLAND], ['🇩🇪🇫🇷🇮🇹🇪🇸', '🇩🇪🇫🇷🇮🇹🇪🇸'], ['👍🏽👍🏽👍🏽👍🏽👍🏽', '👍🏽👍🏽👍🏽…'],
    ['hi 👨‍👩‍👧‍👦', 'hi 👨‍👩‍👧‍👦'], ['hey 👨‍👩‍👧‍👦', 'hey…'], ['mail', 'mail'], ['a  b\nc', 'a b…'],
  ];
  for (const [text, label] of labels) assert.equal(shortcutLabel({ kind: 'text', text }, EN), label);
});

test('a long clip is cut between emoji', () => {
  assert.equal(clipLabel('👩🏽‍💻'.repeat(20)), '👩🏽‍💻'.repeat(20));
  assert.equal(clipLabel('👩🏽‍💻'.repeat(21)), `${'👩🏽‍💻'.repeat(19)}…`);
});

test('every icon of a key has a picture', () => {
  const keys = (['shift', 'shift_on', 'shift_lock', 'shift_exact', 'backspace', 'agent'] as const).flatMap((icon) => ICON_SETS.map((set) => iconIn(set, icon)));
  for (const icon of [...keys, ...EMOJI_ICONS, 'search']) {
    assert.ok(existsSync(join(import.meta.dirname, `../entry/src/main/resources/base/media/${icon}.svg`)), icon);
  }
});
