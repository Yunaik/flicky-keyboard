import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { isBundled } from '../entry/src/main/ets/engine/downloads';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { chosenLanguages, filesOf, LANGUAGE_CODES, LANGUAGES, phoneLanguage } from '../entry/src/main/ets/engine/languages';
import type { FieldRules } from '../entry/src/main/ets/engine/session';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { INTERFACE_LANGUAGES, textsFor } from '../entry/src/main/ets/engine/texts/all';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { filled } from '../entry/src/main/ets/engine/texts/texts';
import { LIBRARY } from './full';
import { native } from './native';

const nothing = (): void => {};

/** A keyboard that opens on a phone in this language. */
function opened(language: Language, settings: Settings, rules: FieldRules = TEXT_FIELD) {
  const fetched: string[] = [];
  const seen: { view?: View; saved?: Settings } = {};
  const session = new Session(native, { ...LIBRARY, has: isBundled }, [], { learned: nothing, committed: nothing });
  const controller = new Controller(session, {
    edit: nothing, act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, now: () => new Date(0),
    choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, phoneLanguage: language,
    save: (saved) => { seen.saved = saved; }, fetchWords: (downloads) => { fetched.push(...downloads.map(({ name }) => name)); },
  }, EN, settings, () => nothing, (view) => { seen.view = view; });
  controller.setScreen({ width: 390, height: 844, halfFolded: false });
  session.start('', rules);
  controller.open('letters');
  const rows = (): string[] => seen.view?.page?.sections.flatMap((section) => section.rows.map(({ id }) => id)) ?? [];
  return { fetched, seen, session, controller, rows };
}

test('the first field asks for the language of the phone or English, and fetches nothing before the answer', () => {
  const { fetched, seen, rows, controller } = opened('de', defaultSettings());
  assert.equal(seen.view?.page?.title, 'Your language');
  assert.deepEqual(seen.view?.page?.sections[0].rows.map(({ title, value }) => [title, value]), [['Deutsch', '6.4 MB'], ['English', '']]);
  assert.deepEqual([rows(), fetched], [['start de', 'start en'], []]);
  controller.close();
});

test('the keys stand below the question and write already, and the question stays until it has an answer', () => {
  const { seen, session, controller } = opened('de', defaultSettings());
  assert.ok(seen.view && seen.view.pageHeight >= 180 && seen.view.pageHeight <= 230, String(seen.view?.pageHeight));
  const { boardHeight, layout } = seen.view;
  const key = layout.keys.find(({ label }) => label === 'g');
  assert.ok(key);
  controller.down(1, (390 * (key.x + 0.5)) / layout.columns, (boardHeight * (key.y + 0.5)) / layout.rows, 0);
  controller.up(1);
  assert.equal(session.lastRun(), 'G');
  assert.equal(seen.view.page?.title, 'Your language');
  controller.close();
});

for (const language of LANGUAGE_CODES.filter((code) => code !== 'en')) {
  test(`${language}: the answer turns the language on, fetches its words and says so`, () => {
    const { fetched, seen, session, controller } = opened(language, defaultSettings());
    controller.choose(`start ${language}`, 0);
    assert.equal(session.currentLanguage(), language);
    assert.deepEqual(Object.keys(seen.saved?.letters ?? {}).sort(), ['en', language].sort());
    const missing = filesOf(language).filter((name) => !isBundled(name));
    assert.deepEqual([seen.view?.page, fetched], [null, missing]);
    if (missing.length > 0) assert.ok(seen.view?.notice.startsWith(`Hang on while we download ${LANGUAGES[language].name}`), seen.view?.notice);
    else assert.equal(seen.view?.notice, '');
    controller.close();
  });
}

test('English is also an answer, given by its row or by the button at the top', () => {
  for (const row of ['start en', 'back']) {
    const { fetched, seen, session, controller } = opened('ko', defaultSettings());
    controller.choose(row === 'back' ? seen.view?.page?.back ?? '' : row, 0);
    assert.deepEqual([session.currentLanguage(), fetched, seen.view?.page], ['en', [], null]);
    assert.deepEqual([seen.saved?.letters, seen.saved?.hasChosenLanguage], [{ en: 'qwerty' }, true]);
    controller.close();
  }
});

test('the question comes once, and never on an English phone or in a private field', () => {
  const first = opened('fr', defaultSettings());
  first.controller.choose('start fr', 0);
  assert.ok(first.seen.saved);
  const cases = [opened('fr', first.seen.saved), opened('en', defaultSettings()), opened('fr', defaultSettings(), PLAIN_FIELD)];
  for (const { seen, controller } of [first, ...cases]) {
    assert.equal(seen.view?.page, null);
    controller.close();
  }
});

test('the answer fetches the words also of a language that was on before the question', () => {
  const { fetched, seen, session, controller } = opened('de', { ...defaultSettings(), letters: { en: 'qwerty', de: 'qwertz' } });
  controller.choose('start de', 0);
  assert.deepEqual([session.currentLanguage(), fetched], ['de', ['de.dict', 'de.pairs']]);
  assert.equal(seen.view?.notice, 'Hang on while we download Deutsch');
  controller.close();
});

test('the notice of a download fits the bar of a narrow phone in each language of the phone', () => {
  for (const shown of INTERFACE_LANGUAGES) {
    for (const language of LANGUAGE_CODES.filter((code) => code.split('_')[0] === shown)) {
      const notice = filled(textsFor(shown).notices.fetching, LANGUAGES[language].name);
      assert.ok(notice.length <= 44, `${notice} has ${notice.length} letters`);
    }
  }
});

test('an unanswered question comes again, also after the settings were stored', () => {
  const { seen, controller, rows } = opened('it', defaultSettings());
  controller.save();
  controller.open('letters');
  assert.equal(rows().length, 2);
  assert.ok(seen.saved);
  const again = opened('it', seen.saved);
  assert.equal(again.rows().length, 2);
  [controller, again.controller].forEach((one) => one.close());
});

test('a language chosen in the settings answers the question, also when the settings come first', () => {
  for (const [row, option, kept] of [['letters de', 1, ['en', 'de']], ['letters en', 0, ['de']]] as const) {
    const { seen, session, controller } = opened('de', defaultSettings(), PLAIN_FIELD);
    controller.open('settings');
    controller.choose('open languages', 0);
    controller.choose('letters de', 1);
    controller.choose(row, option);
    controller.choose('done', 0);
    session.start('', TEXT_FIELD);
    controller.open('letters');
    assert.equal(seen.view?.page, null, row);
    assert.deepEqual(chosenLanguages(seen.saved?.letters ?? {}), kept);
    controller.close();
  }
});

test('looking at the languages without a choice leaves the question open', () => {
  const { session, controller, rows } = opened('de', defaultSettings(), PLAIN_FIELD);
  controller.open('settings');
  controller.choose('open languages', 0);
  controller.choose('letters en', 0);
  controller.choose('done', 0);
  session.start('', TEXT_FIELD);
  controller.open('letters');
  assert.deepEqual(rows(), ['start de', 'start en']);
  controller.close();
});

test('every language of a phone that the keyboard writes is found, and the others give English', () => {
  const expected: Record<string, Language> = {
    'de-DE': 'de', 'ko-KR': 'ko', 'pt-BR': 'pt', 'pt_PT': 'pt_PT', 'en-US': 'en', 'en-AU': 'en', 'en-GB': 'en_GB', 'es-ES': 'es', 'es-Latn-ES': 'es', es: 'es',
    'es-MX': 'es_419', 'es-419': 'es_419', 'zh-Hans-CN': 'zh', zh: 'zh', 'zh-Hant-TW': 'zh_Bopo', 'zh-TW': 'zh_Bopo', 'zh-Hant-HK': 'zh_Cang', 'zh-HK': 'zh_Cang',
    'zh-Hans-HK': 'zh', 'zh-Hans-MO': 'zh', 'yue-Hant-HK': 'zh_Cang', 'yue-Hans-CN': 'zh', 'mn-Mong-CN': 'mn', 'mn-CN': 'mn', 'mn-MN': 'en', 'mn-Cyrl-MN': 'en', 'es-DE': 'es', 'es-US': 'es_419',
    'kk-Latn-KZ': 'kk_Latn', 'kk-KZ': 'kk', 'tl-PH': 'fil', 'fil-PH': 'fil', 'in-ID': 'id', 'ja-JP': 'ja', 'sv-SE': 'en', '': 'en',
  };
  for (const [locale, language] of Object.entries(expected)) assert.equal(phoneLanguage(locale), language, locale);
  const found = new Set(Object.values(expected));
  for (const code of LANGUAGE_CODES.filter((one) => !one.includes('_'))) found.add(phoneLanguage(code));
  assert.deepEqual([...found].sort(), [...LANGUAGE_CODES].sort());
});

test('preferences and spelling variants of the phone do not change its language', () => {
  const locales = ['pt-PT', 'pt-BR', 'es-MX', 'es-419', 'es-ES', 'en-GB', 'en-US', 'zh-Hant-HK', 'zh-HK', 'zh-Hant-TW', 'zh-Hans-HK', 'yue-Hant-HK', 'mn-MN', 'mn-Mong-CN', 'kk-Latn-KZ', 'de'];
  const additions = ['-u-fw-mon', '-u-ca-buddhist-nu-latn', '-t-es-ar', '-x-private', '-oxendict', '-1996', '-1996-u-mu-celsius', '-abl1943-x-gb'];
  for (const locale of locales) {
    for (const addition of additions) {
      assert.equal(phoneLanguage(locale + addition), phoneLanguage(locale), locale + addition);
      assert.equal(phoneLanguage((locale + addition).replaceAll('-', '_')), phoneLanguage(locale), locale + addition);
    }
  }
});
