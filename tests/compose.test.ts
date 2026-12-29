import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPOSERS, finishedKana, katakana, withoutLastJamo } from '../entry/src/main/ets/engine/compose';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { LANGUAGE_CODES, LANGUAGES } from '../entry/src/main/ets/engine/languages';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import { isWord, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { LIBRARY } from './full';
import { native } from './native';
import { shapeOf } from './shape';

const typed = (way: 'hangul' | 'telex' | 'romaji', letters: string): string => letters.split('').reduce((word, letter) => COMPOSERS[way](word, letter), '');

test('Korean letters join to syllables, and a final consonant moves to the next vowel', () => {
  const cases = { ㅎㅏㄴㄱㅡㄹ: '한글', ㅇㅏㄴㅣ: '아니', ㄱㅏㅂㅅㅣ: '갑시', ㄱㅏㅂㅅ: '값', ㄱㅗㅏ: '과', ㅇㅡㅣ: '의', ㅃㅏㄸㅏ: '빠따', ㅋㅋ: 'ㅋㅋ', ㅏㅏ: 'ㅏㅏ', ㅗㅏ: 'ㅘ', ㄱㅏㅏ: '가ㅏ', ㅎㅏㄴㄱㅜㄱㅓ: '한구거', ㅂㅏㄹㄱㅏ: '발가', ㄱㅏㄸ: '가ㄸ', 힣ㅏ: '히하' };
  for (const [letters, wanted] of Object.entries(cases)) assert.equal(typed('hangul', letters), wanted);
});

test('a Korean syllable comes apart letter by letter', () => {
  assert.deepEqual(['값', '갑', '가', 'ㄱ', '과', 'ㅘ', 'a'].map(withoutLastJamo), ['갑', '가', 'ㄱ', '', '고', 'ㅗ', '']);
});

test('Telex writes Vietnamese hats and tones', () => {
  const cases = {
    tieengs: 'tiếng', vieetj: 'việt', nguowif: 'người', ddaay: 'đây', hoaf: 'hòa', hoasn: 'hoán', quas: 'quá', gif: 'gì', giaf: 'già', Vieetj: 'Việt', tasz: 'ta', khoong: 'không', muaf: 'mùa', muoons: 'muốn', toans: 'toán', quaan: 'quân', huowng: 'hương', quowr: 'quở', bf: 'bf', aas: 'ấ', giuwx: 'giữ', tooi: 'tôi', HOAF: 'HÒA', ass: 'as', aaa: 'aa', ddd: 'dd', aww: 'aw', thuowr: 'thuở', dduowcj: 'được', muowif: 'mười', thuongw: 'thương', tongw: 'tơng', quown: 'quơn', huowu: 'hươu', thaaa: 'thaa',
    muoswi: 'mưới', ruouwj: 'rượu', huouw: 'hươu', ruoujw: 'rượu', touw: 'toư', nguofwi: 'người', muosnw: 'mướn', muaw: 'mưa', muasw: 'mứa', luuw: 'lưu', luusw: 'lứu', MUAW: 'MƯA', quaw: 'quă', loawt: 'loăt', muaww: 'muaw', luuww: 'luuw', hosaa: 'hoấ',
  };
  for (const [letters, wanted] of Object.entries(cases)) assert.equal(typed('telex', letters), wanted);
});

/** The text after these keys, with shift before the ones in capitals. */
function written(language: Language, keys: [string, boolean][]): string {
  const session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });
  session.setLanguage(language);
  session.start('x ', TEXT_FIELD);
  let text = '';
  for (const [key, isShifted] of keys) {
    if (isShifted) session.tapShift();
    const { deleteBefore, insert } = session.type(key, null);
    text = text.slice(0, text.length - deleteBefore) + insert;
  }
  session.close();
  return text;
}

test('shift gives other letters in scripts without capitals', () => {
  assert.equal(written('th', [['ฟ', true], ['า', false]]), 'ฤา');
  assert.equal(written('bo', [['ས', false], ['ག', true]]), 'སྒ');
  assert.equal(written('ko', [['ㄱ', true], ['ㅏ', false]]), '까');
});

test('every language opens and has no key twice', () => {
  for (const language of LANGUAGE_CODES) {
    const session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });
    session.setLanguage(language);
    session.close();
    const labels = letterLayout(language, shapeOf(0, true)).keys.filter(({ kind }) => kind === 'letter').map(({ label }) => label);
    assert.equal(new Set(labels).size, labels.length, language);
    for (const key of Object.keys(LANGUAGES[language].shifted)) assert.ok(labels.includes(key), `${language} ${key}`);
  }
});

test('words of scripts without capitals are words', () => {
  for (const word of ['مرحبا', 'ياخشىمۇسىز', 'ئەمەس', 'สวัสดี', 'ສະບາຍດີ', 'សួស្តី', 'မင်္ဂလာပါ', 'ᠮᠣᠩᠭᠣᠯ', '안녕하세요']) assert.ok(isWord(word), word);
});

test('Latin letters become kana', () => {
  const cases = { nihon: 'にほn', nihongo: 'にほんご', kitte: 'きって', kyou: 'きょう', shashin: 'しゃしn', chotto: 'ちょっと', konnnichiha: 'こんにちは', fairu: 'ふぁいる', kya: 'きゃ', nya: 'にゃ', kanpai: 'かんぱい', vaiorin: 'ゔぁいおりn', wo: 'を', tta: 'った', qq: 'っq', tsk: 'tsk', tsa: 'つぁ', tsu: 'つ', kra: 'kra', a: 'あ' };
  for (const [letters, wanted] of Object.entries(cases)) assert.equal(typed('romaji', letters), wanted);
  assert.equal(finishedKana('にほn'), 'にほん');
  assert.equal(katakana('てれび'), 'テレビ');
});

/** The letters and marks that today's spelling of each script needs. */
const ALPHABETS: Partial<Record<Language, string>> = {
  ru: 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя',
  kk: 'аәбвгғдеёжзийкқлмнңоөпрстуұүфхһцчшщъыіьэюя',
  ar: 'ابتثجحخدذرزسشصضطظعغفقكلمنهويءأإآؤئةى',
  ug: 'ائەبپتجچخدرزژسشغفقكگڭلمنھوۇۆۈۋېىي',
  mn: 'ᠠᠡᠢᠣᠤᠥᠦᠧᠨᠩᠪᠫᠬᠭᠮᠯᠰᠱᠲᠳᠴᠵᠶᠷᠸᠹᠺᠻᠼᠽᠾᠿᡀᡁᡂ'.replace('ᠧ', ''),
  bo: 'ཀཁགངཅཆཇཉཏཐདནཔཕབམཙཚཛཝཞཟའཡརལཤསཧཨཱིེོུཿྀ་།ྒྱྲྭ',
  th: 'กขฃคฅฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรฤลฦวศษสหฬอฮะัาำิีึืุูเแโใไๅๆ็่้๊๋์ํฯฺ',
  lo: 'ກຂຄງຈສຊຍດຕຖທນບປຜຝພຟມຢຣລວຫອຮະັາຳິີຶືຸູົຼຽເແໂໃໄໆ່້໊໋໌ໍໜໝຯ',
  km: 'កខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវសហឡអឥឦឧឩឪឫឬឭឮឯឰឱឲឳាិីឹឺុូួើឿៀេែៃោៅំះៈ៉៊់៌៍៎៏័្។៕៖ៗ',
  my: 'ကခဂဃငစဆဇဈညဉဋဌဍဎဏတထဒဓနပဖဗဘမယရလဝသဟဠအဣဤဥဦဧဩဪါာိီုူေဲံ့း္်ျြွှဿ၌၍၎၏၊။',
  ko: 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅜㅠㅡㅣ',
};

test('every letter of a script can be typed', () => {
  const missing = (Object.entries(ALPHABETS) as [Language, string][]).flatMap(([language, alphabet]) => {
    const { shifted, heldLetters, extras } = LANGUAGES[language];
    const keys = letterLayout(language, shapeOf(0, true)).keys.filter(({ kind }) => kind === 'letter').map(({ label }) => label);
    const reachable = [...keys, ...Object.values(shifted), ...Object.values(heldLetters), extras].join('');
    return alphabet.split('').filter((letter) => !reachable.includes(letter)).map((letter) => `${language} ${letter}`);
  });
  assert.deepEqual(missing, []);
});

test('deleting a word in Thai takes one letter with its marks, because a phrase has no spaces', () => {
  const session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });
  session.setLanguage('th');
  session.start('สวัสดีที่', TEXT_FIELD);
  assert.ok(session.deleteWord().deleteBefore <= 3);
  session.close();
});
