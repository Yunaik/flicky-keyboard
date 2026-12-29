import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import type { Language } from '../entry/src/main/ets/engine/languages';
import type { OwnPair } from '../entry/src/main/ets/engine/ownPairs';
import { hashOf, withPair } from '../entry/src/main/ets/engine/ownPairs';
import { changed, settingsPage } from '../entry/src/main/ets/engine/page';
import type { Edit, FieldRules } from '../entry/src/main/ets/engine/session';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings, parseSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { SENTENCE_START } from '../entry/src/main/ets/engine/wordbook';
import { buildLexicon } from '../scripts/lexicon';
import { buildPairs } from '../scripts/pairs';
import { LIBRARY, sentences } from './full';
import { libraryOf } from './library';
import { native } from './native';
import { ENGLISH, GERMAN } from './words';

const PAIRS = buildPairs([
  { previous: SENTENCE_START, next: 'the', freq: 230 }, { previous: SENTENCE_START, next: 'hello', freq: 220 },
  { previous: 'hello', next: 'world', freq: 230 }, { previous: 'hello', next: 'there', freq: 220 }, { previous: 'hello', next: 'people', freq: 210 },
  { previous: 'hello', next: 'you', freq: 200 }, { previous: 'the', next: 'world', freq: 230 }, { previous: 'world', next: 'of', freq: 230 },
], 6);
const HABITS = { corrects: true, capitalizes: true, learnsWords: true, readsPrevious: true, suggestsNext: true };

/** A text field with next words turned on. */
class Field {
  text = '';
  words = 0;
  readonly session = new Session(
    native, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, { en: PAIRS }), [],
    { learned: () => {}, committed: () => { this.words++; } },
  );

  constructor(rules: FieldRules) {
    this.session.setHabits(HABITS);
    this.session.start('', rules);
  }

  apply(edit: Edit): this {
    this.text = this.text.slice(0, this.text.length - edit.deleteBefore) + edit.insert;
    return this;
  }

  type(letters: string): this {
    for (const letter of letters) this.apply(this.session.type(letter, null));
    return this;
  }

  write(...words: string[]): this {
    for (const word of words) this.type(word).apply(this.session.swipeRight());
    return this;
  }
}

test('three words are offered after a finished word and at the start of a text', () => {
  const field = new Field(TEXT_FIELD);
  assert.deepEqual(field.session.nextWords(), ['The', 'Hello']);
  field.type('hel');
  assert.deepEqual(field.session.nextWords(), []);
  field.type('lo');
  assert.deepEqual(field.session.nextWords(), []);
  field.apply(field.session.swipeRight());
  assert.deepEqual(field.session.nextWords(), ['world', 'there', 'people']);
});

test('a tapped word is written with a space, counts as a word and can be taken back', () => {
  const field = new Field(TEXT_FIELD);
  field.apply(field.session.writeNext('Hello')).apply(field.session.writeNext('world'));
  assert.equal(field.text, 'Hello world ');
  assert.equal(field.words, 2);
  assert.deepEqual(field.session.nextWords(), ['of']);
  assert.equal(field.apply(field.session.undo()).text, 'Hello ');
  field.apply(field.session.writeNext('world'));
  assert.equal(field.apply(field.session.deleteWord()).text, 'Hello ');
  assert.deepEqual(field.session.writeNext('zorg'), { deleteBefore: 0, insert: '' });
  assert.equal(field.apply(field.session.writeNext('people')).apply(field.session.swipeRight()).text, 'Hello people. ');
});

test('capitals follow shift and the start of a sentence', () => {
  const field = new Field(TEXT_FIELD).write('hello');
  field.session.tapShift();
  assert.equal(field.session.nextWords()[0], 'World');
  field.session.tapShift();
  assert.equal(field.session.nextWords()[0], 'WORLD');
  assert.equal(field.apply(field.session.writeNext('WORLD')).text, 'Hello WORLD ');
  field.session.tapShift();
  field.session.tapShift();
  field.apply(field.session.writeNext('Of'));
  assert.equal(field.text, 'Hello WORLD Of ');
  assert.equal(field.session.isUpper(), false);
});

test('a corrected or unknown word keeps its own suggestions', () => {
  const field = new Field(TEXT_FIELD).write('hwllo');
  assert.equal(field.text, 'Hello ');
  assert.deepEqual(field.session.nextWords(), []);
  const unknown = new Field(TEXT_FIELD);
  unknown.session.knowPairs([[hashOf('zorgblat world'), 2]]);
  unknown.write('zorgblat');
  assert.deepEqual(unknown.session.nextWords(), []);
  assert.equal(unknown.session.teach()?.isAdded, true);
  assert.deepEqual(unknown.session.nextWords(), ['world']);
});

test('nothing is offered or learned in private fields, in unknown text, while a mark is chosen, or when it is off', () => {
  assert.deepEqual(new Field(PLAIN_FIELD).session.nextWords(), []);
  const lost = new Field(TEXT_FIELD).write('hello');
  lost.session.loseContext();
  assert.deepEqual(lost.session.nextWords(), []);
  const marked = new Field(TEXT_FIELD).write('hello');
  marked.apply(marked.session.swipeRight());
  assert.deepEqual(marked.session.nextWords(), []);
  const off = new Field(TEXT_FIELD);
  off.session.setHabits({ ...HABITS, suggestsNext: false });
  off.write('hello', 'good', 'hello', 'good', 'hello');
  assert.deepEqual(off.session.nextWords(), []);
  assert.deepEqual(off.session.ownPairs(), []);
  const secret = new Field(PLAIN_FIELD).write('hello', 'good', 'hello', 'good', 'hello');
  assert.deepEqual(secret.session.ownPairs(), []);
});

test('a pair that is written twice comes first, and survives a restart and another language', () => {
  const field = new Field(TEXT_FIELD).write('hello', 'good', 'hello');
  assert.equal(field.session.nextWords()[0], 'world');
  field.write('good', 'hello');
  assert.deepEqual(field.session.nextWords(), ['good', 'world', 'there']);
  const later = new Field(TEXT_FIELD);
  later.session.knowPairs(field.session.ownPairs());
  assert.equal(later.write('hello').session.nextWords()[0], 'good');
  later.session.setLanguage('de');
  later.session.setLanguage('en');
  later.session.start('', TEXT_FIELD);
  assert.equal(later.write('hello').session.nextWords()[0], 'good');
});

test('turning next words off forgets the pairs, and words with digits are never learned', () => {
  const field = new Field(TEXT_FIELD).write('hello', 'good', 'hello', 'good', 'hello');
  field.session.setHabits({ ...HABITS, suggestsNext: false });
  assert.deepEqual(field.session.ownPairs(), []);
  field.session.setHabits(HABITS);
  assert.equal(field.session.nextWords()[0], 'world');
  const pin = new Field(TEXT_FIELD).write('hello', '1234', 'hello');
  assert.ok(pin.session.ownPairs().every(([hash]) => hash !== hashOf('hello 1234') && hash !== hashOf('1234 hello')));
});

test('a word after an emoji has no word before it', () => {
  const field = new Field(TEXT_FIELD);
  field.apply(field.session.insert('😂 '));
  assert.deepEqual(field.session.nextWords(), []);
  field.write('hello', 'good');
  assert.deepEqual(field.session.ownPairs(), []);
  field.write('the');
  assert.deepEqual(field.session.ownPairs(), [[hashOf('hello good'), 1]]);
});

test('a word that the user rejects takes its count back, however often it changes', () => {
  const field = new Field(TEXT_FIELD);
  for (let i = 0; i < 2; i++) {
    field.write('good', 'wirld').type('h').apply(field.session.backspace());
    assert.match(field.text, /[Gg]ood world $/);
    for (const direction of [-1, 1, -1] as (1 | -1)[]) field.apply(field.session.cycle(direction)).type('h').apply(field.session.backspace());
    assert.match(field.text, /[Gg]ood wirld $/);
  }
  const times = (pair: string): number | undefined => field.session.ownPairs().find(([hash]) => hash === hashOf(pair))?.[1];
  assert.deepEqual([times('good world'), times('good wirld')], [undefined, 2]);
  assert.ok(!field.write('good').session.nextWords().includes('world'));
});

test('words from before the setting was turned on are not learned, also after undo', () => {
  const field = new Field(TEXT_FIELD).write('hello', 'good', 'the');
  field.session.setHabits({ ...HABITS, suggestsNext: false });
  field.write('hello', 'good');
  field.session.setHabits(HABITS);
  field.type('h').apply(field.session.backspace());
  for (let i = 0; i < 4; i++) field.apply(field.session.undo());
  field.type('h');
  assert.deepEqual(field.session.ownPairs(), []);
});

test('an own word that was offered goes back into the dictionary with the capitals that the user gave it', () => {
  const again = (tapsShift: boolean, before: string[]): string => {
    const field = new Field(TEXT_FIELD);
    field.session.add('zorgblat');
    field.session.knowPairs([[hashOf('^ zorgblat'), 2], [hashOf('good zorgblat'), 2]]);
    field.write(...before);
    if (tapsShift) field.session.tapShift();
    field.apply(field.session.writeNext(field.session.nextWords()[0]));
    assert.equal(field.session.teach()?.isAdded, false);
    assert.equal(field.session.teach()?.isAdded, true);
    return field.session.learnedWords()[0];
  };
  assert.equal(again(false, []), 'zorgblat');
  assert.equal(again(false, ['good']), 'zorgblat');
  assert.equal(again(true, ['good']), 'Zorgblat');
});

test('the last hundred words keep their suggestions', () => {
  const finishedAfter = (words: number): string | undefined => {
    const field = new Field(TEXT_FIELD).write('hwllo');
    for (let i = 0; i < words; i++) field.write('a');
    for (let i = 0; i < words; i++) field.apply(field.session.deleteWord());
    assert.equal(field.text, 'Hello ');
    return field.session.finished()?.typed;
  };
  assert.deepEqual([finishedAfter(99), finishedAfter(100)], ['Hwllo', undefined]);
});

test('a word whose accent is a separate character has the pairs of the whole letter', () => {
  const field = new Field(TEXT_FIELD);
  field.session.add('café');
  field.session.knowPairs([[hashOf('café world'), 2]]);
  field.session.sync('cafe\u0301 ');
  assert.deepEqual(field.session.nextWords(), ['world']);
  field.write('good', 'the');
  assert.deepEqual(field.session.ownPairs().slice(-1), [[hashOf('café good'), 1]]);
});

test('without learning words no pairs are learned, but next words still come', () => {
  const field = new Field(TEXT_FIELD);
  field.session.setHabits({ ...HABITS, learnsWords: false });
  field.write('hello', 'good', 'hello', 'good', 'hello');
  assert.deepEqual(field.session.ownPairs(), []);
  assert.equal(field.session.nextWords()[0], 'world');
});

test('a word that was taken back and written again by undo counts once', () => {
  const field = new Field(TEXT_FIELD).write('hello', 'good', 'the');
  field.apply(field.session.deleteWord()).apply(field.session.deleteWord());
  field.apply(field.session.undo()).apply(field.session.undo()).write('the');
  assert.equal(field.session.ownPairs().find(([hash]) => hash === hashOf('hello good'))?.[1], 1);
});

test('the list of pairs keeps the newest thousand and counts up to its limit', () => {
  let pairs: OwnPair[] = [];
  for (let hash = 0; hash < 1000; hash++) pairs = withPair(pairs, hash);
  pairs = withPair(withPair(pairs, 0), 5000);
  assert.equal(pairs.length, 1000);
  assert.deepEqual(pairs.slice(-2), [[0, 2], [5000, 1]]);
  assert.ok(!pairs.some(([hash]) => hash === 1));
  for (let i = 0; i < 300; i++) pairs = withPair(pairs, 7);
  assert.deepEqual(pairs[pairs.length - 1], [7, 255]);
});

test('the setting is off for new and old users and stands alone in the last section', () => {
  assert.equal(defaultSettings().suggestsNext, false);
  const old = parseSettings(JSON.stringify({ theme: 'teal', corrects: false }));
  assert.deepEqual([old.suggestsNext, old.ownPairs, old.corrects], [false, [], false]);
  const { sections } = settingsPage(defaultSettings(), 0, new Date(), EN, false);
  const last = sections[sections.length - 1];
  assert.deepEqual([last.title, last.rows.map(({ title, value }) => `${title}: ${value}`)], ['Experimental', ['Next words: off']]);
  const on = changed(defaultSettings(), 'suggestsNext', 1) as Settings;
  assert.equal(on.suggestsNext, true);
  const kept: Settings = { ...on, ownPairs: [[1, 2]] };
  assert.deepEqual(parseSettings(JSON.stringify(kept)).ownPairs, [[1, 2]]);
});

/** The whole keyboard on a small field; time passes at once. */
function keyboard(settings: Settings): { bar: () => View['options']; controller: Controller; session: Session; text: () => string; saved: () => Settings } {
  let [text, saved, view, timers] = ['', settings, null as View | null, [] as (() => void)[]];
  const session = new Session(
    native, libraryOf({ en: buildLexicon(ENGLISH, 'en') }, { en: PAIRS }), [], { learned: () => {}, committed: (commit) => controller.wordFinished(commit) },
  );
  session.start('', TEXT_FIELD);
  const nothing = (): void => {};
  const controller: Controller = new Controller(
    session,
    {
      edit: ({ deleteBefore, insert }) => { text = text.slice(0, text.length - deleteBefore) + insert; },
      act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, choosePhoto: nothing, fetchWords: nothing, paste: nothing,
      vibrate: nothing, click: nothing, save: (next) => { saved = next; }, now: () => new Date(2026, 11, 8), showsKeysUnderPage: false,
    },
    EN, settings, (run) => { timers.push(run); return () => { timers = timers.filter((other) => other !== run); }; }, (next) => { view = next; },
  );
  controller.setScreen({ width: 360, height: 780, halfFolded: false });
  controller.open('letters');
  const bar = (): View['options'] => {
    while (timers.length > 0) timers.splice(0).forEach((run) => run());
    return (view as unknown as View).options;
  };
  return { bar, controller, session, text: () => text, saved: () => saved };
}

test('the bar offers next words, a tap writes one, and the pairs are saved', () => {
  const { bar, controller, text, saved } = keyboard({ ...defaultSettings(), suggestsNext: true });
  assert.deepEqual(bar(), { words: ['The', 'Hello'], index: -1 });
  controller.tapBar(1);
  assert.deepEqual(bar(), { words: ['world', 'there', 'people'], index: -1 });
  controller.tapBar(0);
  assert.deepEqual(bar(), { words: ['of'], index: -1 });
  controller.tapBar(0);
  assert.equal(text(), 'Hello world of ');
  controller.save();
  assert.deepEqual(saved().ownPairs.map(([, times]) => times), [1, 1]);
  assert.deepEqual([saved().counts.words, saved().counts.corrected], [3, 0]);
});

test('a tap on a next word after a touched letter writes no word that is not offered any more', () => {
  const { bar, controller, text } = keyboard({ ...defaultSettings(), suggestsNext: true });
  bar();
  controller.tapBar(1);
  bar();
  controller.down(0, 10, 20, 0);
  controller.tapBar(0);
  assert.equal(text(), 'Hello q');
});

test('a panel in place of the keys hides the next words', () => {
  const { bar, controller, text } = keyboard({ ...defaultSettings(), suggestsNext: true });
  assert.equal(bar().words[0], 'The');
  controller.choose('themes', 0);
  assert.deepEqual(bar().words, []);
  controller.tapBar(0);
  assert.equal(text(), '');
});

test('changing another setting saves the pairs of now, and turning next words off saves none', () => {
  const { bar, controller, saved } = keyboard({ ...defaultSettings(), suggestsNext: true });
  bar();
  controller.tapBar(1);
  bar();
  controller.tapBar(0);
  controller.choose('sound', 0);
  assert.deepEqual(saved().ownPairs, [[hashOf('^ hello'), 1]]);
  controller.choose('suggestsNext', 0);
  assert.deepEqual(saved().ownPairs, []);
});

test('the bar stays as it was while the setting is off or the bar shows something else', () => {
  const off = keyboard(defaultSettings());
  off.controller.tapBar(0);
  assert.deepEqual([off.bar().words, off.text()], [[], '']);
  const hidden = keyboard({ ...defaultSettings(), suggestsNext: true, bar: 'off' });
  hidden.bar();
  hidden.controller.tapBar(0);
  assert.deepEqual([hidden.bar().words, hidden.text()], [[], '']);
  const shortcuts = keyboard({ ...defaultSettings(), suggestsNext: true, bar: 'shortcuts' });
  assert.ok(!shortcuts.bar().words.includes('The'));
});

test('saved pairs are known when the keyboard opens again', () => {
  const ownPairs: OwnPair[] = [[hashOf('^ good'), 2]];
  assert.equal(keyboard({ ...defaultSettings(), suggestsNext: true, ownPairs }).bar().words[0], 'Good');
});

for (const [language, least] of [['en', 0.26], ['de', 0.19]] as [Language, number][]) {
  test(`${language}: next words are often right in sentences they were not counted from, and come in time`, (context) => {
    const session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });
    session.setLanguage(language);
    session.setHabits({ ...HABITS, capitalizes: false });
    let [right, all, slowest] = [0, 0, 0];
    for (const words of sentences(language)) {
      words.forEach((word, i) => {
        session.start('', TEXT_FIELD);
        session.sync(i === 0 ? '' : `${words.slice(0, i).join(' ')} `);
        const start = performance.now();
        const offered = session.nextWords();
        slowest = Math.max(slowest, performance.now() - start);
        all++;
        if (offered.some((one) => one.toLowerCase() === word)) right++;
      });
    }
    session.close();
    context.diagnostic(`${language}: ${(100 * right / all).toFixed(1)}% of ${all} words among the three, slowest ${slowest.toFixed(1)} ms`);
    assert.ok(right / all >= least, `${right / all}`);
  });
}
