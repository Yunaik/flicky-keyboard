import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultSettings, parseSettings, withWord } from '../entry/src/main/ets/engine/settings';

test('a new word drops the days before the last 30 calendar days, also across a year', () => {
  const now = new Date(2027, 0, 15);
  const days = ['2026-01-05', '2026-12-16', '2026-12-17', '2027-01-14'].map((day) => ({ day, words: 5 }));
  assert.deepEqual(withWord(days, now), [...days.slice(2), { day: '2027-01-15', words: 1 }]);
  assert.deepEqual(withWord(withWord(days, now), now).slice(-1), [{ day: '2027-01-15', words: 2 }]);
});

test('days that a wrong clock counted cannot make the list longer', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ day: `2099-01-${String(i + 1).padStart(2, '0')}`, words: 1 }));
  assert.equal(withWord(days, new Date(2026, 11, 28)).length, 30);
});

/** What the keyboard stored before it had hasSwiped, when nothing was changed in the settings. */
const EARLIER = `{"theme":"teal","keyLayout":"flat","scheme":"auto","hue":180,"photo":"","corrects":true,"capitalizes":true,"learnsWords":true,"readsPrevious":true,"suggestsNext":false,"swipeReach":0,"holdTime":1,"deleteSpeed":1,"clips":[],"letters":{"en":"qwerty"},"language":"en","hasChosenLanguage":false,"bottomRow":true,"barAction":true,"action":"agent","sound":true,"vibration":"light","numberRow":false,"periodKey":false,"holdsShortcut":false,"split":"auto","hand":"both","bar":"suggestions","touchZones":true,"learnsTouch":true,"touch":{"all":{"x":0,"y":0,"touches":0},"letters":{}},"size":2,"highlightsRow":true,"popUps":true,"skinTone":0,"lift":0,"shortcuts":{"a":{"kind":"action","action":"selectAll"},"x":{"kind":"action","action":"cut"},"c":{"kind":"action","action":"copy"},"v":{"kind":"action","action":"paste"},"z":{"kind":"undo"},"l":{"kind":"text","text":"😂"},"h":{"kind":"text","text":"❤️"}},"emojis":["😂","❤️","😊","👍","🙏","😍","😭","🎉","🔥","😅","👏","💪","🤔","😘","🙌","👋","✨","😎","🥰","👌","🙈","☕","🚀","✅"],"counts":{"letters":0,"words":0,"corrected":0,"deletedWords":0,"shortcuts":0,"emoji":0},"days":[],"ownPairs":[],"ownUses":[],"pinsPhrases":false,"phrases":[],"sentences":[]}`;

test('a record without hasSwiped keeps every choice that its user can have made', () => {
  const read = parseSettings(EARLIER);
  const { action, hasSwiped, icons, ...rest } = read;
  assert.deepEqual([action, hasSwiped, icons], ['enter', true, 'line']);
  const { action: agent, ...stored } = JSON.parse(EARLIER) as Record<string, unknown>;
  assert.equal(agent, 'agent');
  assert.deepEqual(rest, stored);
  assert.deepEqual([read.theme, read.keyLayout], ['teal', 'flat']);
  assert.deepEqual(parseSettings(JSON.stringify(read)), read);
  for (const chosen of ['enter', 'emoji', 'undo', 'settings']) assert.equal(parseSettings(JSON.stringify({ ...JSON.parse(EARLIER) as object, action: chosen })).action, chosen);
});

/** What version 0.2.0 stored after a choice of icons, theme and key layout. */
const VERSION_0_2_0 = `{"theme":"midnight","keyLayout":"pill","icons":"tone","scheme":"auto","hue":180,"photo":"","corrects":true,"capitalizes":true,"learnsWords":true,"readsPrevious":true,"suggestsNext":false,"swipeReach":0,"holdTime":1,"deleteSpeed":1,"clips":[],"letters":{"en":"qwerty"},"language":"en","hasChosenLanguage":true,"bottomRow":true,"barAction":true,"action":"agent","sound":true,"vibration":"light","numberRow":false,"periodKey":false,"holdsShortcut":false,"split":"auto","hand":"both","bar":"suggestions","touchZones":true,"learnsTouch":true,"touch":{"all":{"x":0,"y":0,"touches":0},"letters":{}},"size":2,"highlightsRow":true,"popUps":true,"skinTone":0,"lift":0,"shortcuts":{"a":{"kind":"action","action":"selectAll"},"x":{"kind":"action","action":"cut"},"c":{"kind":"action","action":"copy"},"v":{"kind":"action","action":"paste"},"z":{"kind":"undo"},"l":{"kind":"text","text":"😂"},"h":{"kind":"text","text":"❤️"}},"emojis":["😂","❤️","😊","👍","🙏","😍","😭","🎉","🔥","😅","👏","💪","🤔","😘","🙌","👋","✨","😎","🥰","👌","🙈","☕","🚀","✅"],"counts":{"letters":0,"words":0,"corrected":0,"deletedWords":0,"shortcuts":0,"emoji":0},"days":[],"ownPairs":[],"ownUses":[],"pinsPhrases":false,"phrases":["On my way"],"sentences":[]}`;

test('a record of version 0.2.0 keeps its icons, theme, key layout and phrases', () => {
  const read = parseSettings(VERSION_0_2_0);
  assert.deepEqual(read, { ...JSON.parse(VERSION_0_2_0) as object, action: 'enter', hasSwiped: true });
  assert.deepEqual([read.icons, read.theme, read.keyLayout, read.phrases], ['tone', 'midnight', 'pill', ['On my way']]);
  assert.deepEqual(parseSettings(JSON.stringify(read)), read);
});

test('the agent stays the action button when it is chosen', () => {
  assert.equal(defaultSettings().action, 'enter');
  assert.equal(parseSettings(JSON.stringify({ ...defaultSettings(), action: 'agent' })).action, 'agent');
});

test('stored settings without a record in them are the usual ones', () => {
  assert.deepEqual(parseSettings('null'), defaultSettings());
});
