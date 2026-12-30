import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { IconSet } from '../entry/src/main/ets/engine/icons';
import type { Page, Row } from '../entry/src/main/ets/engine/page';
import { changed, settingsPage, settingsTab, statisticsPage, themesPage, wordsPage } from '../entry/src/main/ets/engine/page';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { ACTION_NAMES, defaultSettings, parseSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { paletteFor, THEME_GROUPS } from '../entry/src/main/ets/engine/theme';

const MONDAY = new Date(2026, 11, 28, 14, 5);

function used(more: Partial<Settings>): Settings {
  return { ...defaultSettings(), ...more };
}

function valueOf(page: Page, title: string): string | undefined {
  return page.sections.flatMap(({ rows }) => rows).find((row) => row.title === title)?.value;
}

test('nothing typed yet gives zeros in the statistics', () => {
  const page = statisticsPage(used({}), 0, MONDAY, EN);
  assert.deepEqual(['Corrected', 'Last 7 days', 'Best of the last 30 days', 'Aim'].map((title) => valueOf(page, title)),
    ['0 (0%)', '0', '0', '0% right, 0% low']);
});

test('the statistics add up the week and find the best day of the month', () => {
  const days = [{ day: '2026-11-28', words: 500 }, { day: '2026-11-29', words: 80 }, { day: '2026-12-10', words: 90 }, { day: '2026-12-21', words: 50 }, { day: '2026-12-22', words: 4 }, { day: '2026-12-28', words: 7 }];
  const page = statisticsPage(used({ days }), 0, MONDAY, EN);
  assert.deepEqual(page.sections[0].bars.map(({ label, value }) => `${label} ${value}`), ['Tu 4', 'We 0', 'Th 0', 'Fr 0', 'Sa 0', 'Su 0', 'Mo 7']);
  assert.equal(valueOf(page, 'Last 7 days'), '11');
  assert.equal(valueOf(page, 'Best of the last 30 days'), '90');
  assert.equal(valueOf(settingsPage(used({ days }), 0, MONDAY, EN, false), 'Today'), '7');
});

test('the settings end with where to send feedback and then the experiments', () => {
  const lastRow = (opensApp: boolean): Row => {
    const { sections } = settingsPage(used({}), 0, MONDAY, EN, opensApp);
    assert.equal(sections[sections.length - 1].title, 'Experimental');
    const rows = sections.slice(0, -1).flatMap((section) => section.rows);
    return rows[rows.length - 1];
  };
  const hint = 'Send ideas and problems from the Flicky app.';
  assert.deepEqual([lastRow(false).title, lastRow(false).kind, lastRow(false).hint], ['Feedback', 'info', hint]);
  assert.deepEqual([lastRow(true).title, lastRow(true).kind, lastRow(true).hint], ['Feedback', 'open', hint]);
});

test('every setting has a picture of its own, and all pictures exist', () => {
  const rows = settingsPage(used({ pinsPhrases: true }), 0, MONDAY, EN, true).sections.slice(1).flatMap((section) => section.rows);
  const icons = rows.map(({ icon }) => icon);
  assert.equal(new Set(icons).size, rows.length, icons.join(' '));
  for (const picture of [...icons, ...rows.flatMap(({ pictures }) => pictures)]) {
    assert.ok(existsSync(join(import.meta.dirname, `../entry/src/main/resources/base/media/${picture}.svg`)), `no picture ${picture}`);
  }
});

test('the options of the action button and of the icons have pictures, in the chosen set', () => {
  const pictures = (title: string, icons: IconSet): string[] | undefined =>
    settingsPage(used({ icons }), 0, MONDAY, EN, false).sections.flatMap(({ rows }) => rows).find((row) => row.title === title)?.pictures;
  assert.equal(pictures('Action button', 'line')?.length, ACTION_NAMES.length);
  assert.deepEqual([pictures('Action button', 'line')?.[0], pictures('Action button', 'tone')?.[0]], ['agent', 'agent_tone']);
  assert.deepEqual(pictures('Icons', 'arrow'), ['backspace', 'backspace_tone', 'backspace_arrow']);
  assert.deepEqual(pictures('Light or dark', 'line'), []);
});

test('stored settings keep the set of icons, and older or unknown ones get the rounded lines', () => {
  const stored = used({ icons: 'arrow' });
  assert.equal(parseSettings(JSON.stringify(stored)).icons, 'arrow');
  assert.equal(parseSettings('{"theme":"sunset","keyLayout":"soft"}').icons, 'line');
  assert.equal(parseSettings('{"icons":"later"}').icons, 'line');
});

test('the statistics show the share of corrected words and where the finger lands', () => {
  const settings = defaultSettings();
  const page = statisticsPage({
    ...settings, counts: { ...settings.counts, words: 8, corrected: 3 }, touch: { ...settings.touch, all: { x: -0.2, y: -0.1, touches: 40 } },
  }, 0, MONDAY, EN);
  assert.equal(valueOf(page, 'Corrected'), '3 (38%)');
  assert.equal(valueOf(page, 'Aim'), '20% left, 10% high');
});

test('the page of learned words says when there are none', () => {
  assert.equal(wordsPage([], EN).sections[0].title, 'No words of your own yet');
  assert.equal(wordsPage(['zorg'], EN).sections[0].title, 'Tap a word to forget it');
});

test('a row or an option that does not exist changes nothing', () => {
  assert.equal(changed(defaultSettings(), 'nothing', 0), undefined);
  assert.equal(changed(defaultSettings(), 'sound', 2), undefined);
});

test('the tabs show every setting once, and the statistics last', () => {
  const page = settingsPage(used({}), 0, MONDAY, EN, false);
  const tabs = ['Look', 'Keys', 'Touch', 'Typing', 'Words', 'Statistics'];
  const shown = tabs.map((name, at) => {
    const tab = settingsTab(page, at, EN);
    assert.deepEqual([tab.title, tab.tabs], ['Settings', { names: tabs, chosen: at }], name);
    return tab.sections.flatMap(({ rows }) => rows.map(({ id }) => id));
  });
  assert.deepEqual(shown.flat().sort(), page.sections.flatMap(({ rows }) => rows.map(({ id }) => id)).sort());
  assert.deepEqual(settingsTab(page, 0, EN).sections.map(({ title }) => title), ['']);
  assert.deepEqual(settingsTab(page, 4, EN).sections.map(({ title }) => title), ['Your words and texts', 'Emoji', 'Experimental']);
  assert.ok(shown[0].includes('themes') && shown[5].includes('statistics'));
});

test('the picture of each theme has the colour of its action key, or of its letters without one', () => {
  const pages = THEME_GROUPS.map((_, chosen) => themesPage(defaultSettings(), chosen, false, EN));
  const tiles = pages.flatMap(({ sections }) => sections.flatMap((section) => section.tiles ?? []));
  const accents = THEME_GROUPS.flatMap(({ names }) => names).map((theme) => {
    const { agent, agentInk } = paletteFor({ ...defaultSettings(), theme, keyLayout: 'theme' }, false);
    return agent || agentInk;
  });
  assert.deepEqual(tiles.map(({ accent }) => accent), accents);
  assert.ok(accents.every((accent) => accent !== ''));
});
