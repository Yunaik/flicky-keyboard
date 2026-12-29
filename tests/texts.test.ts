import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import type { Page } from '../entry/src/main/ets/engine/page';
import { changed, languagesPage, settingsPage, statisticsPage, wordsPage } from '../entry/src/main/ets/engine/page';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { INTERFACE_LANGUAGES, interfaceLanguage, textsFor } from '../entry/src/main/ets/engine/texts/all';
import type { Texts } from '../entry/src/main/ets/engine/texts/texts';

const NOW = new Date(2026, 11, 28);

function pagesOf(texts: Texts): Page[] {
  const settings = defaultSettings();
  return [settingsPage(settings, 2, NOW, texts, false), statisticsPage(settings, 2, NOW, texts), languagesPage(settings, texts), wordsPage(['zorg'], texts), wordsPage([], texts)];
}

/** Every text in it with the way to it. */
function leaves(value: object, path = ''): [string, string][] {
  return Object.entries(value).flatMap(([name, inner]): [string, string][] => {
    if (typeof inner === 'string') return [[`${path}${name}`, inner]];
    return typeof inner === 'object' ? leaves(inner as object, `${path}${name}.`) : [];
  });
}

test('the phone language decides the texts, and an unknown one gives English', () => {
  assert.deepEqual(['pt-BR', 'de_CH', 'NL', 'fr-Latn-FR', 'ja-JP', ''].map(interfaceLanguage), ['pt', 'de', 'nl', 'fr', 'en', 'en']);
  assert.equal(textsFor('it-IT').settingsTitle, 'Impostazioni');
});

for (const code of INTERFACE_LANGUAGES) {
  const texts = textsFor(code);

  test(`${code}: every page has the same rows as in English, with a text for each option`, () => {
    const english = pagesOf(textsFor('en'));
    pagesOf(texts).forEach((page, at) => {
      const [rows, usual] = [page, english[at]].map(({ sections }) => sections.flatMap((section) => section.rows));
      assert.deepEqual(rows.map(({ kind, options, hint }) => [kind, options.length, hint.length > 0]), usual.map(({ kind, options, hint }) => [kind, options.length, hint.length > 0]));
      for (const { title, options, value, kind } of rows) {
        assert.ok(title.length > 0);
        assert.equal(new Set(options).size, options.length, `${title} has an option twice`);
        if (options.length > 0) assert.ok(options.includes(value), `${title}: ${value}`);
        if (kind === 'choice') assert.ok(options.every((option) => option.length > 0));
      }
    });
  });

  test(`${code}: each option of the settings can be chosen, and nothing after the last one`, () => {
    for (const { id, options } of pagesOf(texts)[0].sections.flatMap(({ rows }) => rows)) {
      if (options.length === 0) continue;
      assert.notEqual(changed(defaultSettings(), id, options.length - 1), undefined);
      assert.equal(changed(defaultSettings(), id, options.length), undefined);
      assert.equal(changed(defaultSettings(), id, -1), undefined);
    }
  });

  test(`${code}: no text is empty, and the places for words are the same as in English`, () => {
    const places = (text: string): number => text.split('{}').length - 1;
    const usual = new Map(leaves(textsFor('en')));
    const own = leaves(texts);
    assert.deepEqual(own.map(([path]) => path).sort(), [...usual.keys()].sort());
    for (const [path, text] of own) {
      assert.equal(places(text), places(usual.get(path) ?? ''), path);
      assert.equal(text.length === 0, usual.get(path)?.length === 0, path);
    }
    assert.match(texts.shortcutSet('Q', 'zorg'), /Q.*zorg/);
    assert.equal(texts.labels.emojiGroups.length, EMOJI_GROUPS.length + 1);
    assert.equal(new Set(texts.weekdays).size, 7);
  });
}

test('only shared words are the same in two languages', () => {
  const english = new Map(leaves(textsFor('en')));
  for (const code of INTERFACE_LANGUAGES.filter((other) => other !== 'en')) {
    const same = leaves(textsFor(code)).filter(([path, text]) => text.length > 0 && english.get(path) === text);
    assert.ok(same.every(([, text]) => text.length < 12), `${code} has English texts: ${same.map(([path]) => path).join(', ')}`);
  }
});
