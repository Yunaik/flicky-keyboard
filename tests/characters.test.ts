import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { LANGUAGES } from '../entry/src/main/ets/engine/languages';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import { buildCharacters } from '../scripts/characters';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import type { FieldRules } from '../entry/src/main/ets/engine/session';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { LIBRARY } from './full';
import { native } from './native';
import { shapeOf } from './shape';

/** A text field in Chinese, with the words that the app ships. */
class Field {
  text = '';
  readonly session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });

  constructor(rules: FieldRules, language: Language) {
    this.session.setShape({ ...shapeOf(0, true), letters: { [language]: LANGUAGES[language].letters } });
    this.session.setLanguage(language);
    this.session.start('', rules);
  }

  apply({ deleteBefore, insert }: { deleteBefore: number; insert: string }): this {
    this.text = this.text.slice(0, this.text.length - deleteBefore) + insert;
    return this;
  }

  type(letters: string): this {
    for (const letter of letters) this.apply(this.session.type(letter, null));
    return this;
  }
}

test('a swipe to the right writes characters without a space, and a mark becomes Chinese', () => {
  const field = new Field(TEXT_FIELD, 'zh').type('nihao');
  assert.equal(field.apply(field.session.swipeRight()).text, '你好');
  field.type('zhongguo');
  assert.equal(field.apply(field.session.typeSymbol(',')).text, '你好中国，');
});

test('picking characters for the first letters leaves the other letters', () => {
  const field = new Field(TEXT_FIELD, 'zh').type('nihaozhongguo');
  field.apply(field.session.pick(field.session.options().words.indexOf('你好')));
  assert.equal(field.text, '你好zhongguo');
  assert.equal(field.apply(field.session.swipeRight()).text, '你好中国');
});

test('pinyin right after a number becomes characters', () => {
  const field = new Field(TEXT_FIELD, 'zh');
  for (const digit of '2026') field.apply(field.session.typeSymbol(digit));
  field.type('nian');
  assert.equal(field.apply(field.session.swipeRight()).text, '2026年');
});

test('a swipe up gives the letters back', () => {
  const field = new Field(TEXT_FIELD, 'zh').type('nihao');
  field.apply(field.session.swipeRight());
  assert.equal(field.apply(field.session.cycle(-1)).text, 'nihao ');
});

test('typing errors in pinyin are corrected, and letters that mean something are not', () => {
  const cases = {
    zhongfuo: '中国', nihso: '你好', womeb: '我们', jintisn: '今天', xiexoe: '谢谢', beijimg: '北京',
    woaibeijing: '我爱北京', jintiantianqihenhao: '今天天气很好', wobuzhidao: '我不知道', zhongg: '中国',
  };
  const written = Object.keys(cases).map((letters) => {
    const field = new Field(TEXT_FIELD, 'zh').type(letters);
    return field.apply(field.session.swipeRight()).text;
  });
  assert.deepEqual(written, Object.values(cases));
});

test('private fields keep the letters', () => {
  const field = new Field(PLAIN_FIELD, 'zh').type('nihao');
  assert.deepEqual([field.session.options().words, field.apply(field.session.typeSymbol('.')).text], [[], 'nihao.']);
});

test('Chinese has the keys of QWERTY', () => {
  assert.equal(letterLayout('zh', shapeOf(0, true)).keys.filter(({ kind }) => kind === 'letter').length, 26);
});

test('Zhuyin, Cangjie and Japanese become characters', () => {
  const cases: [Language, string, string][] = [
    ['zh_Bopo', 'ㄋㄧˇㄏㄠˇ', '你好'], ['zh_Bopo', 'ㄓㄨㄥㄍㄨㄛˊ', '中國'], ['zh_Cang', 'onf', '你'], ['zh_Cang', 'vnd', '好'], ['ja', 'nihon', '日本'], ['ja', 'toukyou', '東京'], ['ja', 'desu', 'です'], ['ja', 'sumimasen', 'すみません'], ['ja', 'fairu', 'ファイル'],
    ['zh_Bopo', 'ㄊㄡㄈㄚ', '頭髮'], ['zh_Bopo', 'ㄏㄡㄌㄞ', '後來'], ['zh_Bopo', 'ㄐㄧㄢㄇㄧㄢ', '見面'], ['zh_Bopo', 'ㄇㄧㄢㄅㄠ', '麵包'], ['zh_Bopo', 'ㄍㄨㄢㄒㄧ', '關係'], ['zh_Bopo', 'ㄗㄞㄒㄧㄢ', '在線'], ['zh_Bopo', 'ㄐㄧㄌㄨ', '記錄'], ['zh_Bopo', 'ㄌㄩㄧㄡ', '旅遊'],
    ['zh_Bopo', 'ㄩㄥㄒㄧㄢ', '湧現'], ['zh_Bopo', 'ㄇㄢㄧㄡ', '漫遊'], ['zh_Bopo', 'ㄍㄢㄍㄢㄐㄧㄥㄐㄧㄥ', '乾乾淨淨'], ['zh_Bopo', 'ㄧㄡㄩㄥ', '游泳'], ['zh_Bopo', 'ㄙㄨㄥㄕㄨ', '松鼠'],
    ['zh_Bopo', 'ㄍㄢㄅㄨ', '幹部'], ['zh_Bopo', 'ㄐㄧㄣㄎㄨㄞ', '儘快'], ['zh_Bopo', 'ㄐㄧㄊㄧㄢㄏㄡ', '幾天後'],
    ['zh_Bopo', 'ㄎㄨㄥㄓ', '控制'], ['zh_Bopo', 'ㄓㄗㄠ', '製造'], ['zh_Bopo', 'ㄏㄜㄅㄧㄥ', '合併'], ['zh_Bopo', 'ㄨㄛㄇㄣㄗㄡㄌㄜ', '我們走了'],
  ];
  for (const [language, letters, wanted] of cases) {
    const field = new Field(TEXT_FIELD, language).type(letters);
    assert.equal(field.apply(field.session.swipeRight()).text, wanted, letters);
  }
});

test('finished kana are not read again with the next word', () => {
  const field = new Field(TEXT_FIELD, 'ja').type('ha');
  field.apply(field.session.pick(field.session.options().words.indexOf('は')));
  assert.equal(field.apply(field.type('nihon').session.swipeRight()).text, 'は日本');
});

test('a long table is read completely and keeps at most forty meanings', () => {
  const words = Array.from({ length: 3000 }, (_, i) => ({ text: String.fromCharCode(0x4e00 + i), spelling: 'shi', cost: i }));
  const characters = buildCharacters([...words, { text: '末', spelling: 'zuo', cost: 1 }], true);
  const book = new WordBook(native, { dictionary: null, pairs: null, characters }, 'zh', letterLayout('zh', shapeOf(0, true)));
  assert.equal(book.convert('shi', []).length, 40);
  assert.equal(book.convert('shi', [])[0].text, '\u4e00');
  assert.equal(book.convert('zuo', [])[0].text, '末');
});

test('swipes go through the characters of the last word, not while the next one is typed', () => {
  const field = new Field(TEXT_FIELD, 'zh').type('shi');
  field.apply(field.session.swipeRight());
  const first = field.text;
  field.apply(field.session.cycle(1));
  assert.notEqual(field.text, first);
  assert.equal(field.apply(field.session.cycle(-1)).text, first);
  field.type('ma');
  assert.equal(field.apply(field.session.cycle(-1)).text, `${first}ma `);
  assert.equal(field.session.teach(), null);
});

test('characters before a mark can still change, and undo takes the change back', () => {
  const field = new Field(TEXT_FIELD, 'zh').type('nihao');
  field.apply(field.session.typeSymbol(','));
  assert.equal(field.text, '你好，');
  field.apply(field.session.cycle(1));
  assert.match(field.text, /^.+，$/);
  assert.notEqual(field.text, '你好，');
  assert.equal(field.apply(field.session.undo()).text, '你好，');
});
