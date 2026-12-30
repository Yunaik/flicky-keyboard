import type { Arrangement } from './layout';

export type Language = 'en' | 'de' | 'nl' | 'fr' | 'it' | 'es' | 'pt' | 'tr' | 'zh' | 'en_GB' | 'es_419' | 'pt_PT' | 'pl' | 'ru'
  | 'id' | 'ms' | 'fil' | 'vi' | 'kk' | 'kk_Latn' | 'ar' | 'ug' | 'mn' | 'bo' | 'th' | 'lo' | 'km' | 'my' | 'ko' | 'zh_Bopo' | 'zh_Cang' | 'ja';
/** The letter layout of every language that is turned on. */
export type Letters = Partial<Record<Language, Arrangement>>;

/** What the keyboard has to know about a language beside its words. */
export interface LanguageFacts {
  name: string;
  letters: Arrangement;
  /** The language whose word list is used; null for scripts without spaces between words and for languages without a list. */
  dictionary: Language | null;
  /** The language whose word pairs are used. */
  pairs: Language | null;
  /** Writes two nouns as one word and accepts compounds of known words. */
  joinsNouns: boolean;
  /** Has no spaces between words. */
  joinsWords: boolean;
  /** Has ı beside i, with the capitals I and İ. */
  hasDotlessI: boolean;
  /** How typed letters stand for characters, in languages where they become some. */
  converts: 'pinyin' | 'zhuyin' | 'cangjie' | 'kana' | null;
  /** How typed letters join with the ones before them. */
  composes: 'hangul' | 'telex' | 'romaji' | null;
  /** Starts sentences with a capital letter. */
  capitalizes: boolean;
  /** What shift gives on keys where that is no capital letter. */
  shifted: Partial<Record<string, string>>;
  /** What the keys show where that is not the letter they write. */
  keyNames: Partial<Record<string, string>>;
  /** The letters that a held key gives. */
  heldLetters: Partial<Record<string, string>>;
  /** Characters without a letter key, for a row above the symbols. */
  extras: string;
}

const PLAIN: Omit<LanguageFacts, 'name'> = {
  letters: 'qwerty', dictionary: null, pairs: null, joinsNouns: false, joinsWords: false, hasDotlessI: false, converts: null, composes: null,
  capitalizes: true, shifted: {}, keyNames: {}, heldLetters: {}, extras: '',
};

export const LANGUAGES: Record<Language, LanguageFacts> = {
  en: { ...PLAIN, name: 'English', letters: 'qwerty', dictionary: 'en', pairs: 'en', heldLetters: {}, extras: '' },
  de: { ...PLAIN, name: 'Deutsch', letters: 'qwertz', dictionary: 'de', pairs: 'de', heldLetters: { a: 'ä', o: 'ö', u: 'ü', s: 'ß' }, extras: '', joinsNouns: true },
  nl: { ...PLAIN, name: 'Nederlands', letters: 'qwerty', dictionary: 'nl', pairs: 'nl', heldLetters: { e: 'é', i: 'ï', o: 'ó', u: 'ü' }, extras: 'éèëêïóöü' },
  fr: { ...PLAIN, name: 'Français', letters: 'azerty', dictionary: 'fr', pairs: 'fr', heldLetters: { e: 'é', a: 'à', u: 'ù', c: 'ç', i: 'î', o: 'ô' }, extras: 'éèêëàâçùûîïôœ' },
  it: { ...PLAIN, name: 'Italiano', letters: 'qwerty', dictionary: 'it', pairs: 'it', heldLetters: { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù' }, extras: 'àèéìòù' },
  es: { ...PLAIN, name: 'Español', letters: 'spanish', dictionary: 'es', pairs: 'es', heldLetters: { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', n: 'ñ' }, extras: 'áéíóúüñ¿¡' },
  pt: { ...PLAIN, name: 'Português', letters: 'qwerty', dictionary: 'pt', pairs: 'pt', heldLetters: { a: 'ã', e: 'é', i: 'í', o: 'õ', u: 'ú', c: 'ç' }, extras: 'áàâãçéêíóôõú' },
  tr: { ...PLAIN, name: 'Türkçe', letters: 'turkish', dictionary: 'tr', pairs: 'tr', heldLetters: { a: 'â', c: 'ç', g: 'ğ', i: 'ı', o: 'ö', s: 'ş', u: 'ü' }, extras: '', hasDotlessI: true },
  zh: { ...PLAIN, name: '中文 (拼音)', dictionary: 'zh', converts: 'pinyin', capitalizes: false },
  en_GB: { ...PLAIN, name: 'English (UK)', dictionary: 'en_GB', pairs: 'en' },
  es_419: { ...PLAIN, name: 'Español (Latinoamérica)', dictionary: 'es', pairs: 'es', letters: 'spanish', heldLetters: { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', n: 'ñ' }, extras: 'áéíóúüñ¿¡' },
  pt_PT: { ...PLAIN, name: 'Português (Portugal)', dictionary: 'pt_PT', pairs: 'pt', heldLetters: { a: 'ã', e: 'é', i: 'í', o: 'õ', u: 'ú', c: 'ç' }, extras: 'áàâãçéêíóôõú' },
  pl: { ...PLAIN, name: 'Polski', dictionary: 'pl', pairs: 'pl', heldLetters: { a: 'ą', c: 'ć', e: 'ę', l: 'ł', n: 'ń', o: 'ó', s: 'ś', x: 'ź', z: 'ż' }, extras: 'ąćęłńóśźż' },
  ru: { ...PLAIN, name: 'Русский', letters: 'russian', dictionary: 'ru', pairs: 'ru', heldLetters: { е: 'ё', ь: 'ъ' } },
  id: { ...PLAIN, name: 'Indonesia', dictionary: 'id' },
  ms: { ...PLAIN, name: 'Melayu', dictionary: 'ms' },
  fil: { ...PLAIN, name: 'Filipino', dictionary: 'fil', heldLetters: { n: 'ñ' } },
  vi: { ...PLAIN, name: 'Tiếng Việt', dictionary: 'vi', composes: 'telex', heldLetters: { a: 'ă', d: 'đ', e: 'ê', o: 'ơ', u: 'ư' }, extras: 'ăâđêôơư' },
  kk: { ...PLAIN, name: 'Қазақша', letters: 'kazakh', dictionary: 'kk', heldLetters: { е: 'ё', ь: 'ъ' } },
  kk_Latn: { ...PLAIN, name: 'Qazaqşa', dictionary: 'kk_Latn', hasDotlessI: true, heldLetters: { a: 'ä', g: 'ğ', i: 'ı', n: 'ñ', o: 'ö', s: 'ş', u: 'ü', y: 'ū' }, extras: 'äğıñöşüū' },
  ar: { ...PLAIN, name: 'العربية', letters: 'arabic', dictionary: 'ar', capitalizes: false, shifted: { 'ا': 'إ', 'د': 'ذ', 'ي': 'ئ', 'ه': 'آ' }, heldLetters: { 'ا': 'أ', 'د': 'ذ', 'ي': 'ئ' }, extras: 'أإآذئ' },
  ug: { ...PLAIN, name: 'ئۇيغۇرچە', letters: 'uyghur', dictionary: 'ug', capitalizes: false, shifted: { 'د': 'ژ', 'ا': 'ف', 'ە': 'گ', 'ى': 'خ', 'ق': 'ج', 'ك': 'ۆ' } },
  mn: { ...PLAIN, name: 'ᠮᠣᠩᠭᠣᠯ', letters: 'mongolian', capitalizes: false, shifted: { 'ᠬ': 'ᠾ', 'ᠴ': 'ᡂ', 'ᠽ': 'ᠼ' }, keyNames: { '\u180e': 'MVS', '\u202f': 'NNBSP', '\u180b': 'FVS' }, extras: 'ᠻᠿᡀᡁ\u180e\u202f\u180b' },
  bo: { ...PLAIN, name: 'བོད་ཡིག', joinsWords: true, letters: 'tibetan', capitalizes: false, shifted: { 'ཀ': 'ྐ', 'ཁ': 'ྑ', 'ག': 'ྒ', 'ང': 'ྔ', 'ཅ': 'ྕ', 'ཆ': 'ྖ', 'ཇ': 'ྗ', 'ཉ': 'ྙ', 'ཏ': 'ྟ', 'ཐ': 'ྠ', 'ད': 'ྡ', 'ན': 'ྣ', 'པ': 'ྤ', 'ཕ': 'ྥ', 'བ': 'ྦ', 'མ': 'ྨ', 'ཙ': 'ྩ', 'ཚ': 'ྪ', 'ཛ': 'ྫ', 'ཝ': 'ྭ', 'ཞ': 'ྮ', 'ཟ': 'ྯ', 'འ': 'ྰ', 'ཡ': 'ྱ', 'ར': 'ྲ', 'ལ': 'ླ', 'ཤ': 'ྴ', 'ས': 'ྶ', 'ཧ': 'ྷ', 'ཨ': 'ྸ' }, extras: 'ཱཿྀ' },
  th: { ...PLAIN, name: 'ไทย', joinsWords: true, letters: 'thai', capitalizes: false, shifted: { 'ๅ': '+', '/': '๑', '_': '๒', 'ภ': '๓', 'ถ': '๔', 'ุ': 'ู', 'ึ': '฿', 'ค': '๕', 'ต': '๖', 'จ': '๗', 'ข': '๘', 'ช': '๙', 'ๆ': '๐', 'ไ': '"', 'ำ': 'ฎ', 'พ': 'ฑ', 'ะ': 'ธ', 'ั': 'ํ', 'ี': '๊', 'ร': 'ณ', 'น': 'ฯ', 'ย': 'ญ', 'บ': 'ฐ', 'ล': ',', 'ฟ': 'ฤ', 'ห': 'ฆ', 'ก': 'ฏ', 'ด': 'โ', 'เ': 'ฌ', '้': '็', '่': '๋', 'า': 'ษ', 'ส': 'ศ', 'ว': 'ซ', 'ง': '.', 'ผ': '(', 'ป': ')', 'แ': 'ฉ', 'อ': 'ฮ', 'ิ': 'ฺ', 'ื': '์', 'ท': '?', 'ม': 'ฒ', 'ใ': 'ฬ', 'ฝ': 'ฦ' }, extras: 'ฃฅ' },
  lo: { ...PLAIN, name: 'ລາວ', joinsWords: true, letters: 'lao', capitalizes: false, shifted: { 'ຢ': '໑', 'ຟ': '໒', 'ໂ': '໓', 'ຖ': '໔', 'ຸ': '໌', 'ູ': 'ຼ', 'ຄ': '໕', 'ຕ': '໖', 'ຈ': '໗', 'ຂ': '໘', 'ຊ': '໙', 'ໍ': 'ໍ່', 'ົ': 'ົ້', 'ໄ': '໐', 'ຳ': 'ຳ້', 'ພ': '_', 'ະ': '+', 'ິ': 'ິ້', 'ີ': 'ີ້', 'ຮ': 'ຣ', 'ນ': 'ໜ', 'ຍ': 'ຽ', 'ບ': 'ຫຼ', 'ລ': '”', 'ັ': 'ັ້', 'ຫ': ';', 'ກ': '.', 'ດ': ',', 'ເ': ':', '້': '໊', '່': '໋', 'າ': '!', 'ສ': '?', 'ວ': '%', 'ງ': '=', 'ຜ': '₭', 'ປ': '(', 'ແ': 'ຯ', 'ອ': '@', 'ຶ': 'ຶ້', 'ື': 'ື້', 'ທ': 'ໆ', 'ມ': 'ໝ', 'ໃ': '$', 'ຝ': ')' } },
  km: { ...PLAIN, name: 'ខ្មែរ', joinsWords: true, letters: 'khmer', capitalizes: false, shifted: { '១': '!', '២': 'ៗ', '៣': '"', '៤': '៛', '៥': '%', '៦': '៍', '៧': '័', '៨': '៏', '៩': '(', '០': ')', 'ឥ': '៌', 'ឲ': '៎', 'ឆ': 'ឈ', 'ឹ': 'ឺ', 'េ': 'ែ', 'រ': 'ឬ', 'ត': 'ទ', 'យ': 'ួ', 'ុ': 'ូ', 'ិ': 'ី', 'ោ': 'ៅ', 'ផ': 'ភ', 'ៀ': 'ឿ', 'ឪ': 'ឰ', 'ា': 'ាំ', 'ស': 'ៃ', 'ដ': 'ឌ', 'ថ': 'ធ', 'ង': 'អ', 'ហ': 'ះ', '្': 'ញ', 'ក': 'គ', 'ល': 'ឡ', 'ើ': 'ោះ', '់': '៉', 'ឮ': 'ឯ', 'ឋ': 'ឍ', 'ខ': 'ឃ', 'ច': 'ជ', 'វ': 'េះ', 'ប': 'ព', 'ន': 'ណ', 'ម': 'ុំ', 'ំ': 'ុះ', '។': '៕', '៊': '?' }, extras: 'ឧឱឫឭឳឦឩៈ៖' },
  my: { ...PLAIN, name: 'မြန်မာ', joinsWords: true, letters: 'burmese', capitalizes: false, shifted: { 'ဆ': 'ဈ', 'တ': 'ဝ', 'န': 'ဣ', 'မ': '၎', 'အ': 'ဤ', 'ပ': '၌', 'က': 'ဥ', 'င': '၍', 'သ': 'ဿ', 'စ': 'ဏ', 'ေ': 'ဗ', 'ျ': 'ှ', 'ိ': 'ီ', '်': '္', 'ါ': 'ွ', '့': 'ံ', 'ြ': 'ဲ', 'ု': 'ဒ', 'ူ': 'ဓ', 'း': 'ဂ', 'ဖ': 'ဇ', 'ထ': 'ဌ', 'ခ': 'ဃ', 'လ': 'ဠ', 'ဘ': 'ယ', 'ည': 'ဉ', 'ာ': 'ဦ', 'ရ': 'ဋ' }, extras: 'ဍဎဧဩဪ၏၊။' },
  ko: { ...PLAIN, name: '한국어', letters: 'korean', capitalizes: false, composes: 'hangul', shifted: { 'ㅂ': 'ㅃ', 'ㅈ': 'ㅉ', 'ㄷ': 'ㄸ', 'ㄱ': 'ㄲ', 'ㅅ': 'ㅆ', 'ㅐ': 'ㅒ', 'ㅔ': 'ㅖ' } },
  zh_Bopo: { ...PLAIN, name: '中文 (注音)', letters: 'zhuyin', converts: 'zhuyin', capitalizes: false },
  zh_Cang: { ...PLAIN, name: '中文 (倉頡)', converts: 'cangjie', capitalizes: false, keyNames: { a: '日', b: '月', c: '金', d: '木', e: '水', f: '火', g: '土', h: '竹', i: '戈', j: '十', k: '大', l: '中', m: '一', n: '弓', o: '人', p: '心', q: '手', r: '口', s: '尸', t: '廿', u: '山', v: '女', w: '田', x: '難', y: '卜', z: '重' } },
  ja: { ...PLAIN, name: '日本語', converts: 'kana', composes: 'romaji', capitalizes: false },
};

/** Every language, in the order in which the keyboard offers them. */
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as Language[];

/** Phones whose language alone does not say how it is written. */
const PHONES: [RegExp, Language][] = [
  [/^en-(.*-)?gb$/, 'en_GB'], [/^pt-(.*-)?pt$/, 'pt_PT'], [/^kk-latn/, 'kk_Latn'], [/^tl\b/, 'fil'], [/^in\b/, 'id'],
  [/^es-(.*-)?(419|ar|bo|cl|co|cr|cu|do|ec|gt|hn|mx|ni|pa|pe|pr|py|sv|us|uy|ve)$/, 'es_419'],
  [/^(zh|yue)-hans/, 'zh'], [/^zh-.*(hk|mo)$/, 'zh_Cang'], [/^yue\b/, 'zh_Cang'], [/^zh-(hant|tw)/, 'zh_Bopo'],
  // The Mongolian keys write the traditional script, which is used in China and not in Mongolia.
  [/^mn(?!-(mong|cn))/, 'en'],
];

/** Starts the parts of a locale that say nothing about its language: spelling variants, and preferences after a single letter. */
const EXTRA_PARTS = /-([a-z0-9]|[a-z0-9]{5,8}|[0-9][a-z0-9]{3})\b.*/;

/** The language for a locale of the phone, such as "pt-BR" or "zh_Hant_TW", or English when the keyboard does not have it. */
export function phoneLanguage(locale: string): Language {
  const name = locale.toLowerCase().split('_').join('-').replace(EXTRA_PARTS, '');
  const special = PHONES.find(([pattern]) => pattern.test(name));
  return special?.[1] ?? LANGUAGE_CODES.find((code) => code === name.split('-')[0]) ?? 'en';
}

/** The languages that are on until the user chooses others. */
export const USUAL_LETTERS: Letters = { en: LANGUAGES.en.letters };

/** The languages that are turned on, in the order in which the shift key changes them. */
export function chosenLanguages(letters: Letters): Language[] {
  return LANGUAGE_CODES.filter((language) => letters[language] !== undefined);
}

/** Where a session gets the words of a language when the user changes to it. */
export interface Library {
  /** Whether a file of `filesOf` is on the phone; the others are fetched when a language is turned on. */
  has(file: string): boolean;
  dictionary(language: Language): ArrayBuffer;
  /** Null when nothing is known about words that follow each other. */
  pairs(language: Language): ArrayBuffer | null;
  /** The characters of a language whose typed letters become some. */
  characters(language: Language): ArrayBuffer;
}

/** The files that a library reads for a language. */
export function filesOf(language: Language): string[] {
  const { dictionary, pairs, converts } = LANGUAGES[language];
  return [
    ...(dictionary === null ? [] : [`${dictionary}.dict`]), ...(pairs === null ? [] : [`${pairs}.pairs`]), ...(converts !== null ? [`${language}.words`] : []),
  ];
}
