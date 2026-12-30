import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { downloadsOf, isBundled, megabytes, storedName } from '../entry/src/main/ets/engine/downloads';
import type { Letters, Library } from '../entry/src/main/ets/engine/languages';
import { filesOf, LANGUAGE_CODES } from '../entry/src/main/ets/engine/languages';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { centerOf } from '../entry/src/main/ets/engine/layout';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings, parseSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import type { FetchProblem } from '../entry/src/main/ets/engine/texts/texts';
import { INTERFACE_LANGUAGES, textsFor } from '../entry/src/main/ets/engine/texts/all';
import { wordFile } from '../scripts/word-files';
import { LIBRARY } from './full';
import { native } from './native';

const nothing = (): void => {};

/** A keyboard on a phone that has only the words inside the app. */
function phone(letters: Letters, changes: Partial<Settings> = {}) {
  const stored = new Set<string>();
  const asked: string[][] = [];
  const said: string[] = [];
  const library: Library = { ...LIBRARY, has: (name) => isBundled(name) || stored.has(name) };
  const session = new Session(native, library, [], { learned: nothing, committed: nothing });
  let view: View | null = null;
  const waiting = new Set<() => void>();
  const later = (run: () => void): (() => void) => {
    waiting.add(run);
    return () => { waiting.delete(run); };
  };
  const controller = new Controller(session, {
    edit: nothing, act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, save: nothing, now: () => new Date(0),
    choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, fetchWords: (downloads) => { asked.push(downloads.map(({ name }) => name)); },
  }, EN, { ...defaultSettings(), letters, ...changes }, later, (next) => {
    view = next;
    said.push(next.notice);
  });
  controller.setScreen({ width: 390, height: 844, halfFolded: false });
  session.start('x ', TEXT_FIELD);
  const best = (letters: string): string => {
    session.start('x ', TEXT_FIELD);
    for (const letter of letters) session.type(letter, null);
    const { words, index } = session.options();
    return words[index];
  };
  /** Runs what waits now, such as the ranking of words or the end of a hold. */
  const wait = (): void => {
    const due = [...waiting];
    waiting.clear();
    due.forEach((run) => run());
  };
  const touch = (label: string, isHeld: boolean): void => {
    assert.ok(view);
    const { layout, left, right, boardHeight } = view;
    const key = layout.keys.find(({ kind, label: name }) => kind === label || name === label);
    assert.ok(key, `no key ${label}`);
    const { x, y } = centerOf(key);
    controller.down(0, left + (x / layout.columns) * (390 - left - right), (y / layout.rows) * boardHeight, 0);
    if (isHeld) wait();
    controller.up(0);
    wait();
  };
  return { stored, asked, said, session, controller, best, bar: () => view?.options.words, tap: (label: string) => touch(label, false), hold: (label: string) => touch(label, true) };
}

test('a new keyboard writes English alone and fetches nothing', () => {
  const { letters } = defaultSettings();
  assert.deepEqual(letters, { en: 'qwerty' });
  const { asked, controller } = phone(letters);
  controller.open('letters');
  assert.deepEqual(asked, []);
  controller.close();
});

test('German is fetched like any other language, also when older settings have it on', () => {
  const { stored, asked, controller, best } = phone(parseSettings('{"letters":{"de":"qwertz"}}').letters);
  controller.open('letters');
  assert.deepEqual(asked, [['de.dict', 'de.pairs']]);
  asked[0].forEach((name) => stored.add(name));
  controller.wordsArrived(asked[0]);
  assert.equal(best('strasse'), 'Straße');
  controller.close();
});

test('the words of a language are fetched once, and typing works before they arrive', () => {
  const { stored, asked, controller, best } = phone({ tr: 'turkish' });
  controller.open('letters');
  controller.open('letters');
  assert.deepEqual(asked, [['tr.dict', 'tr.pairs']]);
  assert.equal(best('merhabq'), 'merhabq');
  asked[0].forEach((name) => stored.add(name));
  controller.wordsArrived(asked[0]);
  assert.equal(best('merhabq'), 'merhaba');
  controller.close();
});

test('words that another copy of the keyboard fetched are used when a field opens', () => {
  const { stored, asked, controller, best } = phone({ tr: 'turkish' });
  controller.open('letters');
  asked[0].forEach((name) => stored.add(name));
  controller.open('letters');
  assert.equal(best('merhabq'), 'merhaba');
  controller.close();
});

test('a failed download is explained and tried again when a field opens', () => {
  const { asked, said, controller } = phone({ tr: 'turkish' });
  controller.open('letters');
  assert.equal(said.at(-1), 'Hang on while we download Türkçe');
  controller.wordsFailed(asked[0], 'wordsMissing');
  assert.equal(said.at(-1), 'No autocorrect: the download failed');
  controller.open('letters');
  assert.equal(asked.length, 2);
  controller.close();
});

test('after three failures a file waits until the user turns its language on again', () => {
  const { asked, controller } = phone({ tr: 'turkish' });
  for (let i = 0; i < 6; i++) {
    controller.open('letters');
    if (asked.length > i) controller.wordsFailed(asked[i], 'wordsDamaged');
  }
  assert.equal(asked.length, 3);
  controller.choose('letters tr', 0);
  controller.choose('letters en', 1);
  controller.choose('letters tr', 0);
  controller.choose('letters tr', 6);
  assert.equal(asked.length, 4);
  controller.close();
});

test('a downloaded file has its checksum in its name on the phone, and a bundled one does not', () => {
  const [file] = downloadsOf(['tr.dict']);
  assert.equal(file.stored, `${file.sha256.slice(0, 8)}-tr.dict`);
  assert.equal(storedName('tr.dict'), file.stored);
  assert.equal(storedName('en.dict'), 'en.dict');
});

test('the list has the size and checksum of every file that is not in the app', () => {
  const names = new Set(LANGUAGE_CODES.flatMap(filesOf).filter((name) => !isBundled(name)));
  for (const { name, bytes, sha256 } of downloadsOf([...names])) {
    const file = readFileSync(wordFile(name));
    assert.deepEqual([file.length, createHash('sha256').update(file).digest('hex')], [bytes, sha256], name);
  }
});

test('only turning a language on asks for its words again', () => {
  const { asked, controller } = phone({ tr: 'turkish' });
  for (let i = 0; i < 3; i++) {
    controller.open('letters');
    controller.wordsFailed(asked[i], 'wordsMissing');
  }
  controller.choose('bottomRow', 0);
  assert.equal(asked.length, 3);
  controller.choose('letters pl', 1);
  assert.deepEqual(asked.slice(3), [['pl.dict', 'pl.pairs']]);
  controller.close();
});

test('a download has the address of its file, and its size is shown in megabytes', () => {
  const [file] = downloadsOf(['tr.dict']);
  assert.match(file.address, /^https:\/\/.+\/downloads\/tr\.dict$/);
  assert.equal(megabytes([{ ...file, bytes: 1_500_000 }, { ...file, bytes: 2_000_000 }]), '3.5 MB');
  assert.equal(megabytes([{ ...file, bytes: 900 }]), '0.1 MB');
  assert.equal(storedName('unknown.dict'), 'unknown.dict');
});

const PROBLEMS: Record<FetchProblem, string> = {
  wordsNeedAccess: 'No autocorrect: allow Full Access',
  wordsOffline: 'No autocorrect: no connection',
  wordsNotFound: 'No autocorrect: words not on the server',
  wordsMissing: 'No autocorrect: the download failed',
  wordsDamaged: 'No autocorrect: the download was damaged',
};

test('each problem with a download has its own reason, which fits the bar of a narrow phone', () => {
  for (const [problem, text] of Object.entries(PROBLEMS) as [FetchProblem, string][]) {
    const { asked, said, controller } = phone({ de: 'qwertz' });
    controller.open('letters');
    controller.wordsFailed(asked[0], problem);
    assert.equal(said.at(-1), text);
    controller.close();
  }
  for (const code of INTERFACE_LANGUAGES) {
    const texts = (Object.keys(PROBLEMS) as FetchProblem[]).map((problem) => textsFor(code).notices[problem]);
    assert.equal(new Set(texts).size, texts.length, code);
    texts.forEach((text) => assert.ok(text.length <= 44, `${text} has ${text.length} letters`));
  }
});

test('the reason for missing words gives way to the word being typed and comes back after it', () => {
  const { asked, said, session, controller, tap } = phone({ de: 'qwertz' });
  session.start('', TEXT_FIELD);
  controller.open('letters');
  controller.wordsFailed(asked[0], 'wordsNotFound');
  tap('h');
  assert.equal(said.at(-1), '');
  tap('space');
  assert.equal(said.at(-1), PROBLEMS.wordsNotFound);
  controller.close();
});

test('the reason stays after the last attempt, until the words are there', () => {
  const { stored, asked, said, controller } = phone({ de: 'qwertz' });
  for (let i = 0; i < 3; i++) {
    controller.open('letters');
    controller.wordsFailed(asked[i], 'wordsOffline');
  }
  controller.open('letters');
  assert.equal(asked.length, 3);
  assert.equal(said.at(-1), PROBLEMS.wordsOffline);
  asked[0].forEach((name) => stored.add(name));
  controller.open('letters');
  assert.equal(said.at(-1), '');
  controller.close();
});

test('a field without correction and a user who switched it off see no reason', () => {
  const { asked, said, session, controller, hold, tap } = phone({ de: 'qwertz' });
  for (let i = 0; i < 3; i++) {
    controller.open('letters');
    controller.wordsFailed(asked[i], 'wordsOffline');
  }
  session.start('', PLAIN_FIELD);
  controller.open('letters');
  assert.equal(said.at(-1), '');
  session.start('', TEXT_FIELD);
  controller.open('letters');
  hold('shift');
  assert.equal(said.at(-1), 'Correction is off');
  tap('shift');
  assert.equal(said.at(-1), '');
  controller.close();
});

test('switching correction on without its words says why it does not work', () => {
  const { asked, said, controller, hold } = phone({ de: 'qwertz' });
  controller.open('letters');
  hold('shift');
  hold('shift');
  assert.equal(said.at(-1), 'Hang on while we download Deutsch');
  controller.wordsFailed(asked[0], 'wordsNotFound');
  hold('shift');
  assert.equal(said.at(-1), 'Correction is off');
  hold('shift');
  assert.equal(said.at(-1), PROBLEMS.wordsNotFound);
  controller.close();
});

test('the reason never covers what an emoji search found', () => {
  const { asked, said, session, bar, controller, tap } = phone({ de: 'qwertz' });
  session.start('', TEXT_FIELD);
  controller.open('letters');
  controller.wordsFailed(asked[0], 'wordsNotFound');
  tap('h');
  tap('space');
  controller.open('emoji');
  tap('search');
  for (const letter of 'peng') tap(letter);
  assert.deepEqual(bar(), ['🐧']);
  assert.equal(said.at(-1), '');
  for (const letter of 'xx') tap(letter);
  assert.deepEqual(bar(), []);
  assert.equal(said.at(-1), '');
  controller.close();
});

test('a bar with shortcuts or without content keeps what the user chose for it', () => {
  for (const bar of ['shortcuts', 'off'] as const) {
    const { asked, said, session, controller, tap, hold } = phone({ de: 'qwertz' }, { bar, shortcuts: { a: { kind: 'undo' } } });
    session.start('', TEXT_FIELD);
    controller.open('letters');
    controller.wordsFailed(asked[0], 'wordsNotFound');
    assert.equal(said.at(-1), PROBLEMS.wordsNotFound);
    tap('h');
    tap('space');
    assert.equal(said.at(-1), '', bar);
    hold('shift');
    hold('shift');
    assert.equal(said.at(-1), PROBLEMS.wordsNotFound);
    controller.close();
  }
});

test('a new attempt replaces the reason of the last one', () => {
  const { asked, said, session, controller, tap, hold } = phone({ de: 'qwertz' });
  session.start('', TEXT_FIELD);
  controller.open('letters');
  controller.wordsFailed(asked[0], 'wordsOffline');
  controller.open('letters');
  tap('h');
  tap('space');
  assert.equal(said.at(-1), 'Hang on while we download Deutsch');
  hold('shift');
  hold('shift');
  assert.equal(said.at(-1), 'Hang on while we download Deutsch');
  controller.close();
});
