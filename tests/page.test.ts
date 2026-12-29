import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page, Row } from '../entry/src/main/ets/engine/page';
import { changed, settingsPage, statisticsPage, wordsPage } from '../entry/src/main/ets/engine/page';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';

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
