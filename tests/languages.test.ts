import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import type { Language, Letters, Library } from '../entry/src/main/ets/engine/languages';
import { LANGUAGES } from '../entry/src/main/ets/engine/languages';
import type { Commit, Edit } from '../entry/src/main/ets/engine/session';
import { CONTEXT_LENGTH, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import type { Key, Point } from '../entry/src/main/ets/engine/layout';
import { centerOf, letterLayout } from '../entry/src/main/ets/engine/layout';
import { LIBRARY } from './full';
import { native } from './native';
import { shapeOf } from './shape';

const nothing = (): void => {};

/** A text field in one language, with the words that the app ships. */
class Field {
  text: string;
  readonly commits: Commit[] = [];
  readonly session: Session;

  constructor(language: Language, before = '', library: Library = LIBRARY) {
    this.session = new Session(native, library, [], { learned: nothing, committed: (commit) => { this.commits.push(commit); } });
    this.text = before;
    this.session.setLanguage(language);
    this.session.start(before, TEXT_FIELD);
  }

  apply({ deleteBefore, insert }: Edit): this {
    this.text = this.text.slice(0, this.text.length - deleteBefore) + insert;
    return this;
  }

  type(letters: string): this {
    for (const letter of letters) this.apply(this.session.type(letter, null));
    return this;
  }

  marks(symbols: string): this {
    for (const symbol of symbols) this.apply(this.session.typeSymbol(symbol));
    return this;
  }

  swipe(): this { return this.apply(this.session.swipeRight()); }
  back(): this { return this.apply(this.session.backspace()); }
  left(): this { return this.apply(this.session.deleteWord()); }
  undo(): this { return this.apply(this.session.undo()); }
}

test('a minus after kana makes the vowel long, and is a minus elsewhere', () => {
  const field = new Field('ja').type('ko').marks('-').type('hi').marks('-');
  assert.equal(field.text, 'こーひー');
  assert.equal(field.swipe().text, 'コーヒー');
  assert.equal(field.marks('-').text, 'コーヒー-');
  assert.equal(new Field('zh').type('nihao').marks('-').text, '你好-');
  assert.equal(new Field('ja').type('ha').marks('.').text.slice(-1), '。');
});

test('marks are wide in Chinese and Japanese, but not a full stop after a digit', () => {
  assert.equal(new Field('zh').marks('3.5').text, '3.5');
  assert.equal(new Field('zh').marks('3,').text, '3，');
  assert.equal(new Field('zh', 'v3').marks('.').text, 'v3.');
  assert.equal(new Field('zh', '3年').marks('.').text, '3年。');
  assert.equal(new Field('zh').type('nihao').swipe().marks('.').text, '你好。');
  assert.equal(new Field('zh').marks('?#').text, '？#');
  assert.equal(new Field('ja').marks(',?').text, '、？');
});

test('an apostrophe divides waiting pinyin and does not finish it', () => {
  const field = new Field('zh').type('xi').marks("'").type('an');
  assert.equal(field.text, "xi'an");
  assert.equal(field.swipe().text, '西安');
});

test('an apostrophe ends the n before a Japanese vowel, and divides Zhuyin', () => {
  const field = new Field('ja').type('kin').marks("'").type('en');
  assert.equal(field.text, 'きんえn');
  assert.ok(field.session.options().words.includes('禁煙'));
  assert.equal(new Field('ja').type('n').marks('-').text, 'んー');
  assert.equal(new Field('zh_Bopo').type('ㄒㄧ').marks("'").type('ㄢ').swipe().text, '西安');
});

test('a word of one letter is finished like any other', () => {
  assert.equal(new Field('en', 'x ').type('i').swipe().text, 'x I ');
  const field = new Field('en', 'x ').type('i');
  assert.equal(field.apply(field.session.finishWord()).text, 'x I');
  assert.equal(new Field('en').type('i').swipe().swipe().text, 'I. ');
  assert.equal(new Field('zh').type('a').swipe().text, '啊');
});

test('the touch of a deleted letter does not count for the same letter typed again', () => {
  const { keys } = letterLayout('en', shapeOf(0, false));
  const [s, a] = ['s', 'a'].map((letter) => centerOf(keys.find(({ label }) => label === letter) as Key));
  const between = { x: s.x + 0.3 * (a.x - s.x), y: s.y };
  const written = (last: Point, ...deleted: Point[]): string => {
    const field = new Field('en', 'the ');
    for (const point of deleted) {
      field.apply(field.session.type('s', point)).session.options();
      field.back();
    }
    return field.apply(field.session.type('s', last)).swipe().text;
  };
  assert.equal(written(between), 'the a ');
  assert.equal(written(between, s), 'the a ');
  assert.equal(written(s, between), written(s));
});

test('one capital does not make a whole suggestion capital', () => {
  const field = new Field('en', 'x ');
  field.session.tapShift();
  field.type('t');
  const { words } = field.session.options();
  assert.deepEqual(words.filter((word) => word.length > 1 && word === word.toUpperCase()), []);
});

test('Korean backspace takes the syllable that is being written apart, and deletes anything else', () => {
  const field = new Field('ko').type('ㅎㅏㄴ');
  assert.equal(field.back().text, '하');
  assert.equal(field.back().text, 'ㅎ');
  assert.equal(field.back().text, '');
  assert.equal(new Field('ko', '한').back().text, '');
  const spaced = new Field('ko').type('ㅎㅏㄴ').swipe();
  assert.equal(spaced.back().text, '한');
  const emoji = new Field('ko').type('ㅎㅏ');
  emoji.apply(emoji.session.insert('😀'));
  assert.equal(emoji.back().text, '하');
  assert.equal(new Field('en').type('ab').back().text, 'A');
});

test('Korean backspace deletes finished syllables whole', () => {
  const steps = (field: Field, count: number): string[] => Array.from({ length: count }, () => field.back().text);
  assert.deepEqual(steps(new Field('ko').type('ㄷㅐㅎㅏㄴㅁㅣㄴ'), 5), ['대한미', '대한ㅁ', '대한', '대', '']);
  assert.deepEqual(steps(new Field('ko').type('ㅎㅏㄴㄱㅜㄱ').swipe(), 3), ['한국', '한', '']);
  assert.deepEqual(steps(new Field('ko').type('ㅎㅏㄴㄱㅜㄱ').marks('!'), 3), ['한국', '한', '']);
  assert.deepEqual(steps(new Field('ko').type('ㅎㅏㄴㄱㅜㄱ').back().undo(), 2), ['한구', '한ㄱ']);
});

test('backspace in an empty field still deletes one character, because the app may have more', () => {
  assert.deepEqual(new Field('en').session.backspace(), { deleteBefore: 1, insert: '', removed: '' });
});

test('Japanese backspace shortens only the kana that are waiting', () => {
  const field = new Field('ja').type('ha');
  field.apply(field.session.pick(field.session.options().words.indexOf('は')));
  field.type('niho').back();
  assert.equal(field.text, 'はに');
  assert.equal(field.type('honn').swipe().text, 'は日本');
  assert.deepEqual(new Field('ja', 'は').session.options().words, []);
  const pasted = new Field('ja');
  pasted.apply(pasted.session.insert('は'));
  assert.deepEqual(pasted.session.options().words, []);
  assert.equal(field.swipe().text, 'は日本 ');
});

test('kana that undo brings back still wait for their characters', () => {
  assert.equal(new Field('ja').type('kanji').swipe().undo().swipe().text, '感じ');
  assert.equal(new Field('ja').type('kanji').left().undo().swipe().text, '感じ');
  assert.equal(new Field('ja').type('kanjii').undo().swipe().text, '感じ');
  assert.equal(new Field('ja').type('kanji').left().undo().undo().type('i').swipe().text, '感じ');
});

test('kana wait on when the app deletes only some or none of them', () => {
  for (const [deleted, left] of [[0, 'かんじ'], [1, 'かん']] as const) {
    const field = new Field('ja', 'はい').type('kanji');
    field.session.deleteWord();
    field.session.shorten(deleted);
    field.session.sync(`はい${left}`);
    assert.equal(field.session.options().words.includes(left), true, left);
    assert.equal(field.session.undo().insert, 'かんじ'.slice(left.length));
    assert.equal(field.session.options().words[0], '感じ');
  }
  const finished = new Field('ja', 'はい');
  finished.session.deleteWord();
  finished.session.shorten(0);
  assert.deepEqual(finished.session.options().words, []);
});

test('deleting takes from the waiting kana and leaves finished ones finished', () => {
  assert.deepEqual(new Field('ja', 'はい').back().session.options().words, []);
  const waiting = new Field('ja', 'はい').type('kanji').back().session.options().words;
  assert.equal(waiting[waiting.length - 1], 'かん');
  const kept = new Field('ja').type('ha');
  kept.apply(kept.session.pick(kept.session.options().words.indexOf('は'))).type('nihon');
  assert.equal(kept.session.options().words.at(-1), 'にほn');
  const symbol = new Field('ja').type('kan');
  symbol.apply(symbol.session.insert('☺'));
  assert.deepEqual(symbol.session.options().words, []);
});

test('Latin text that is finished stays as it is in Chinese', () => {
  for (const language of ['zh', 'zh_Cang'] as const) {
    const field = (): Field => new Field(language, 'My name is Kevin');
    const { session } = field();
    assert.deepEqual([session.options().words, session.finishWord().insert, session.cycle(1).insert, session.cycle(-1).insert], [[], '', '', '']);
    assert.equal(field().marks('1').text, 'My name is Kevin1');
    assert.equal(field().marks(',').text, 'My name is Kevin，');
    assert.equal(field().swipe().text, 'My name is Kevin ');
    assert.equal(field().left().text, 'My name is ');
  }
  assert.equal(new Field('zh', 'iPhone').type('henhao').swipe().text, 'iPhone很好');
});

test('pinyin waits through a backspace, an undo and a report of the same text', () => {
  assert.equal(new Field('zh').type('nihaoo').back().swipe().text, '你好');
  assert.equal(new Field('zh').type('nihao').swipe().undo().swipe().text, '你好');
  const picked = new Field('zh').type('nihaozhongguo');
  picked.apply(picked.session.pick(picked.session.options().words.indexOf('你好'))).undo();
  assert.equal(picked.swipe().text, '你好中国');
  const divided = new Field('zh').type('xi').marks("'").back().marks("'").type('an');
  divided.session.sync(divided.text);
  assert.equal(divided.swipe().text, '西安');
});

test('waiting kana that are longer than the known text are deleted as far as they are known', () => {
  assert.equal(new Field('ja').type('a'.repeat(300)).left().text.length, 300 - CONTEXT_LENGTH);
});

test('letters of the language before are finished text for the next one', () => {
  const field = new Field('ko').type('ㅅㅓㅇㅜㄹ');
  field.session.setLanguage('ja');
  assert.equal(field.session.hasUnconverted(), false);
  assert.equal(field.type('nihon').swipe().text, '서울日本');
  const vietnamese = new Field('vi').type('chaof');
  vietnamese.session.setLanguage('ja');
  assert.equal(vietnamese.type('nihon').swipe().text, 'Chào日本');
  const english = new Field('en').type('kevin');
  english.session.setLanguage('zh');
  assert.equal(english.marks(',').text, 'Kevin，');
});

test('letters that wait when the words arrive become characters', () => {
  for (const [language, letters, wanted] of [['ja', 'nihongo', '日本語'], ['zh', 'nihao', '你好']] as const) {
    let hasArrived = false;
    const field = new Field(language, '', { ...LIBRARY, has: (file) => hasArrived && LIBRARY.has(file) });
    field.type(letters);
    hasArrived = true;
    field.session.reload();
    assert.equal(field.swipe().text, wanted);
    field.undo().session.reload();
    assert.equal(field.swipe().text, wanted);
    field.session.reload();
    assert.equal(field.undo().swipe().text, wanted);
  }
});

test('undo after a change of the way of writing brings back text that is finished', () => {
  const kana = new Field('ja').type('kanji').swipe();
  kana.session.setLanguage('en');
  kana.session.setLanguage('ja');
  assert.deepEqual(kana.undo().session.options().words, []);
  const mark = new Field('en').type('hello').swipe().swipe();
  mark.apply(mark.session.cycle(1)).session.setLanguage('zh');
  assert.equal(mark.undo().text, 'Hello. ');
  assert.deepEqual(mark.session.options().words, []);
});

test('deleting a word takes waiting pinyin, one finished character, or one Thai letter with its marks', () => {
  const erase = (field: Field): string => field.apply(field.session.deleteWord()).text;
  assert.equal(erase(new Field('zh').type('nihao').swipe().type('ma')), '你好');
  assert.equal(erase(new Field('zh').type('nihao').swipe()), '你');
  assert.equal(erase(new Field('zh', 'hello ')), '');
  assert.equal(erase(new Field('zh').marks('3').type('nian')), '3');
  assert.equal(erase(new Field('en', 'one two')), 'one ');
  assert.equal(erase(new Field('en', 'I like the cafe\u0301s')), 'I like the ');
  assert.equal(erase(new Field('en', 'ok 😀\u0301')), 'ok ');
  assert.equal(erase(new Field('mn', 'ᠪᠢ ᠮᠣᠩ\u180bᠭᠣᠯ')), 'ᠪᠢ ');
  assert.equal(erase(new Field('th', 'สวัสดี')), 'สวัส');
  assert.equal(erase(new Field('th', 'ที่นี่')), 'ที่');
  assert.equal(erase(new Field('my', 'မြို့')), '');
  assert.equal(erase(new Field('th', 'ok 😀')), 'ok ');
  assert.equal(erase(new Field('th', 'กน้ำ')), 'ก');
  assert.equal(erase(new Field('lo', 'ກໜີ້')), 'ກ');
  assert.equal(erase(new Field('bo', 'ཀསྒྲུ')), 'ཀ');
});

test('deleting a word takes stacked Khmer and Burmese letters together', () => {
  const erase = (language: Language, text: string): string => {
    const field = new Field(language, text);
    return field.apply(field.session.deleteWord()).text;
  };
  assert.deepEqual(['កភ្នំ', 'កក្រុ', 'កស្ត្រី', 'កខ្ម'].map((text) => erase('km', text)), ['ក', 'ក', 'ក', 'ក']);
  assert.deepEqual(['ကမ္ဘာ', 'ဗုဒ္ဓ', 'အင်္ဂ'].map((text) => erase('my', text)), ['က', 'ဗု', 'အ']);
});

test('characters picked for all letters can still be changed', () => {
  const field = new Field('zh').type('nihao');
  field.apply(field.session.pick(0));
  assert.equal(field.text, '你好');
  field.apply(field.session.cycle(1));
  assert.notEqual(field.text, '你好');
  assert.equal(field.apply(field.session.cycle(-1)).text, '你好');
});

test('only Japanese offers kana, and the best option comes first', () => {
  const { words, index } = new Field('ja').type('nihon').session.options();
  assert.ok(words.includes('にほん') && words.includes('ニホン'));
  assert.equal(index, 0);
  assert.equal(new Field('zh').type('nihao').session.options().words.filter((word) => word === 'nihao').length, 1);
});

test('corrected pinyin counts as a correction and teaches no touches', () => {
  const committed = (letters: string): Commit => {
    const field = new Field('zh');
    for (const letter of letters) field.apply(field.session.type(letter, { x: 1, y: 1 }, { x: 1, y: 1 }));
    return field.swipe().commits[0];
  };
  const right = committed('nihao');
  assert.deepEqual([right.corrected, right.touches.length], [false, 5]);
  const wrong = committed('zhongfuo');
  assert.deepEqual([wrong.corrected, wrong.touches.length], [true, 0]);
  assert.equal(committed('v'.repeat(40)).corrected, false);
});

test('picked characters are reported when the whole word is finished, with the touches of its letters', () => {
  const field = new Field('zh');
  for (const [i, letter] of [...'nihaoma'].entries()) field.apply(field.session.type(letter, null, { x: i, y: 0 }));
  const pick = (text: string): void => { field.apply(field.session.pick(field.session.options().words.indexOf(text))); };
  pick('你好');
  assert.deepEqual(field.commits, []);
  pick('吗');
  assert.equal(field.text, '你好吗');
  assert.deepEqual(field.commits, [{ corrected: false, touches: [{ letter: 'm', touched: { x: 5, y: 0 } }, { letter: 'a', touched: { x: 6, y: 0 } }] }]);
  field.type('nihso');
  pick('你好');
  assert.deepEqual(field.commits[1], { corrected: true, touches: [] });
  field.type('ma').apply(field.session.cycle(-1));
  assert.equal(field.commits[2].corrected, false);
});

test('letters kept in Chinese are not learned as words, and neither are words without correction', () => {
  const keep = (field: Field): string[] => {
    for (let i = 0; i < 3; i++) {
      field.type('zorgblat').swipe();
      field.apply(field.session.cycle(-1));
    }
    field.type('a');
    return field.session.learnedWords();
  };
  assert.deepEqual(keep(new Field('zh')), []);
  const off = new Field('en', 'x ');
  off.session.setHabits({ ...defaultSettings(), corrects: false });
  assert.deepEqual(keep(off), []);
});

test('a word that only got a capital is no word of the user', () => {
  const field = new Field('en', 'x ').type('london').swipe();
  assert.equal(field.text, 'x London ');
  assert.equal(field.session.teach(), null);
});

test('changing between letters and characters ends the last word, and between two languages with letters keeps it', () => {
  const chinese = new Field('zh').type('nihao').swipe();
  chinese.session.setLanguage('en');
  assert.deepEqual(chinese.session.cycle(1), { deleteBefore: 0, insert: '' });
  const toChinese = new Field('en', 'x ').type('teh').swipe();
  toChinese.session.setLanguage('zh');
  assert.deepEqual(toChinese.session.cycle(1), { deleteBefore: 0, insert: '' });
  const english = new Field('en', 'x ').type('teh').swipe();
  english.session.setLanguage('de');
  assert.notDeepEqual(english.session.cycle(1), { deleteBefore: 0, insert: '' });
});

/** A keyboard whose settings and picture the tests can read. */
function keyboard(letters: Letters): { controller: Controller; view: () => View; saved: () => Settings } {
  let [view, saved] = [null as View | null, { ...defaultSettings(), letters }];
  const session = new Session(native, LIBRARY, [], { learned: nothing, committed: nothing });
  const controller = new Controller(session, {
    edit: nothing, act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, save: (settings) => { saved = settings; },
    now: () => new Date(0), choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, fetchWords: nothing,
  }, EN, saved, () => nothing, (drawn) => { view = drawn; });
  controller.setScreen({ width: 390, height: 844, halfFolded: false });
  session.start('x ', TEXT_FIELD);
  controller.open('letters');
  return { controller, view: () => view as View, saved: () => saved };
}

function tap({ controller, view }: ReturnType<typeof keyboard>, kind: string): void {
  const { layout, boardHeight } = view();
  const key = layout.keys.find((one) => one.kind === kind);
  assert.ok(key);
  controller.down(1, ((key.x + key.w / 2) * 390) / layout.columns, ((key.y + 0.5) * boardHeight) / layout.rows, 0);
  controller.up(1);
}

const labels = ({ view }: ReturnType<typeof keyboard>): string[] => view().faces.map(({ label }) => label);

test('Cangjie keys show their parts, their letters with shift, and other keys show what they write', () => {
  const phone = keyboard({ zh_Cang: 'qwerty' });
  assert.ok(labels(phone).includes('人') && !labels(phone).includes('o'));
  tap(phone, 'shift');
  assert.ok(labels(phone).includes('O') && !labels(phone).includes('人'));
  tap(phone, 'layer');
  assert.ok(labels(phone).includes('?') && !labels(phone).includes('人'));
  const english = keyboard({ en: 'qwerty' });
  assert.ok(labels(english).includes('o') && !labels(english).includes('O'));
});

test('a language is turned on with its letters, shown with them, and turned off', () => {
  const phone = keyboard({ en: 'qwerty' });
  phone.controller.open('languages');
  const value = (language: Language): string | undefined =>
    phone.view().page?.sections.flatMap(({ rows }) => rows).find(({ title }) => title === LANGUAGES[language].name)?.value;
  assert.deepEqual([value('ru'), value('en')], ['off', 'QWERTY']);
  phone.controller.choose('letters ru', 1);
  assert.deepEqual(phone.saved().letters, { en: 'qwerty', ru: 'russian' });
  phone.controller.choose('letters fr', 3);
  assert.equal(phone.saved().letters.fr, 'azerty');
  assert.deepEqual([value('ru'), value('fr')], ['RUSSIAN', 'AZERTY']);
  phone.controller.choose('letters ru', 0);
  assert.ok(!('ru' in phone.saved().letters));
});

test('Turkish words that begin with İ are found with a missing space', () => {
  const session = new Session(native, LIBRARY, [], { learned: nothing, committed: nothing });
  session.setShape({ ...shapeOf(0, true), letters: { tr: 'turkish' } });
  session.setLanguage('tr');
  session.start('x ', TEXT_FIELD);
  for (const letter of 'sstanbulüb') session.type(letter, null);
  assert.ok(session.options().words.some((word) => word.startsWith('İstanbul')), session.options().words.join());
  session.close();
});

test('a right word whose accents are separate characters stays, and a wrong one is corrected', () => {
  const swiped = (language: Language, text: string): string => new Field(language, text).swipe().text;
  assert.equal(swiped('en', 'the cafe\u0301'), 'the cafe\u0301 ');
  assert.equal(swiped('vi', 'tiê\u0301ng'), 'tiê\u0301ng ');
  assert.equal(swiped('de', 'die Bru\u0308cje'), 'die Brücke ');
});

test('a tone goes on the letter of a word whose accents are separate characters', () => {
  assert.equal(new Field('vi', 'x tiếng').type('f').text, 'x tiềng');
  assert.equal(new Field('vi', 'x tiến').type('g').text, 'x tiếng');
});

test('stored own words with separate accents are read as one word with whole letters', () => {
  const [stored, asked]: [string[][], string] = [[], 'x zorgblaté'];
  const session = new Session(native, LIBRARY, ['zorgblaté', 'zorgblaté', 'other'], { learned: (words) => { stored.push(words); }, committed: nothing });
  assert.deepEqual(session.learnedWords(), ['other', 'zorgblaté']);
  session.start(asked, TEXT_FIELD);
  session.cycle(-1);
  assert.equal(session.teach()?.isAdded, false);
  assert.deepEqual(stored, [['other']]);
});

test('an own word whose accents are separate characters is learned with whole letters', () => {
  const field = new Field('en', 'the zorgblate\u0301');
  field.apply(field.session.cycle(-1)).session.teach();
  assert.deepEqual(field.session.learnedWords(), ['zorgblaté']);
  assert.equal(field.session.teach()?.isAdded, false);
});

/** A Turkish word that is kept twice at the start of a sentence, with the next word begun. */
const keptInTurkish = (): Field => {
  const field = new Field('tr');
  const keep = (): Field => field.type('istznbul').apply(field.session.cycle(-1));
  keep().swipe();
  keep();
  assert.equal(field.text, 'İstznbul. İstznbul ');
  return field.type('x');
};

test('a Turkish word that was kept at the start of sentences and forgotten is learned again only when it is kept twice more', () => {
  const field = keptInTurkish();
  assert.deepEqual(field.session.learnedWords(), ['istznbul']);
  field.session.forget('istznbul');
  field.back().swipe().type('istznbul').apply(field.session.cycle(-1)).type('x');
  assert.deepEqual(field.session.learnedWords(), []);
});

test('a Turkish word learned by use is forgotten when it is replaced, unless the user added it', () => {
  const replaced = (field: Field): string[] => {
    field.back().apply(field.session.cycle(1));
    assert.equal(field.text.startsWith('İstznbul. İstanbul'), true, field.text);
    return field.session.learnedWords();
  };
  assert.deepEqual(replaced(keptInTurkish()), []);
  const added = keptInTurkish();
  added.session.add('istznbul');
  assert.deepEqual(replaced(added), ['istznbul']);
});

test('a Turkish word that the user added stays when another one with a dotless i is learned by use', () => {
  const field = new Field('tr');
  const keep = (word: string): Field => field.type(word).apply(field.session.cycle(-1));
  keep('istznbul').type('x').back();
  field.session.add('istznbul');
  field.swipe();
  keep('ıstznbul').type('x');
  assert.deepEqual(field.session.learnedWords(), ['ıstznbul', 'istznbul']);
  field.left().left().left();
  assert.equal(field.text, 'İstznbul');
  field.apply(field.session.cycle(1));
  assert.equal(field.text.trim(), 'İstanbul');
  assert.deepEqual(field.session.learnedWords(), ['ıstznbul', 'istznbul']);
});
