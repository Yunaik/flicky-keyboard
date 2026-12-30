'use strict';
var flicky = (() => {
const part0 = (() => {
/** Runs a callback later and returns a function that cancels it. */
/** leaning: swiped while a second finger may still do the same; rising: swiped up, may become a raise;
 * sweeping: swiped to the left and still down. */
const PAIR_MILLISECONDS = 70;
/** A swipe is reported in this many steps while it grows; the first one is too short to mean anything. */
const LEAN_STEPS = 7;
const DRAG_STEP = 9;
/** How far a swipe to the left goes on for each further step, in vp. */
const SWEEP_STEP = 80;
/** Each pause of a sweep that stays down is this part of the one before. */
const PAUSE_CHANGE = 0.9;
/** A swipe to the left goes on only after this many hold times, so that a quick one of any length is a single step. */
const SWEEP_WAIT = 2;
/** How far back a finger moves before a sweep stops deleting, in vp; a resting finger moves less. */
const SWEEP_TURN = 8;
/** How far a finger must move for a swipe, in vp, and how long it must stay for a hold. */
const NORMAL_FEEL       = { swipeDistance: 28, holdMilliseconds: 320, firstPause: 340, shortestPause: 140 };
function directionOf(dx        , dy        )            {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}
/** Recognises gestures from raw touches in vp. Every gesture reports the point where its finger went down. */
class GestureReader {
                   fingers = new Map                ();
                   schedule          ;
                   emit                            ;
                   canRaise                        ;
          feel       = NORMAL_FEEL;
  /** canRaise names the places where a swipe up waits for the release, because holding it means something else. */
  constructor(schedule          , canRaise                        , emit                            ) {
    this.schedule = schedule;
    this.canRaise = canRaise;
    this.emit = emit;
  }
  setFeel(feel      )       {
    this.feel = feel;
  }
  down(id        , start       , time        )       {
    const open = this.openFingers();
    this.stopSweeps();
    const mayPair = open.length === 1 && time - open[0].pressedAt < PAIR_MILLISECONDS;
    if (!mayPair) this.completeOpen();
    const finger         = { start, pressedAt: time, state: 'waiting', direction: 'up', steps: 0, leant: 0, x: start.x, sweptTo: start.x, leftmost: start.x, isBack: false, isRepeating: false, pause: this.feel.firstPause, cancelTimer: () => {} };
    this.fingers.set(id, finger);
    this.emit({ type: 'press', at: start });
    this.startTimer(finger, 'hold');
  }
  move(id        , point       )       {
    const finger = this.fingers.get(id);
    if (finger === undefined) return;
    const dx = point.x - finger.start.x;
    const dy = point.y - finger.start.y;
    finger.x = point.x;
    if (finger.state === 'holding') this.drag(finger, Math.trunc(dx / DRAG_STEP));
    if (finger.state === 'sweeping') this.sweep(finger);
    if (finger.state !== 'waiting') return;
    this.lean(finger, dx, dy);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.feel.swipeDistance) return;
    finger.direction = directionOf(dx, dy);
    const partner = this.openFingers().find((other) => other !== finger);
    if (partner === undefined) this.swipe(finger);
    else this.swipeBeside(finger, partner);
  }
  /** With a second finger the first one may mean something else. */
          lean(finger        , dx        , dy        )       {
    const leant = Math.min(LEAN_STEPS, Math.floor((LEAN_STEPS * Math.max(Math.abs(dx), Math.abs(dy))) / this.feel.swipeDistance));
    const direction = directionOf(dx, dy);
    if ((leant === finger.leant && direction === finger.direction) || this.openFingers().length > 1) return;
    [finger.leant, finger.direction] = [leant, direction];
    this.emit({ type: 'lean', at: finger.start, direction, share: leant < 2 ? 0 : leant / LEAN_STEPS });
  }
  up(id        )       {
    const finger = this.fingers.get(id);
    if (finger === undefined) return;
    this.completeInOrder(finger);
    this.fingers.delete(id);
    this.emit({ type: 'release', at: finger.start });
  }
  cancel()       {
    for (const finger of this.fingers.values()) {
      this.finish(finger);
      this.emit({ type: 'release', at: finger.start });
    }
    this.fingers.clear();
  }
  /** Lets the fingers that are still down take effect, before something that was touched after them. */
  completeOpen()       {
    this.stopSweeps();
    this.openFingers().forEach((finger) => this.complete(finger));
  }
          openFingers()           {
    return [...this.fingers.values()].filter((finger) => ['waiting', 'leaning', 'rising'].includes(finger.state));
  }
          startTimer(finger        , type                  )       {
    finger.cancelTimer = this.schedule(() => {
      this.openFingers().filter((other) => other !== finger).forEach((other) => this.complete(other));
      if (!this.isDown(finger)) return;
      finger.state = type === 'hold' ? 'holding' : 'finished';
      this.emit({ type, at: finger.start });
    }, this.feel.holdMilliseconds);
  }
          swipe(finger        )       {
    if (finger.direction === 'up' && this.canRaise(finger.start)) {
      finger.cancelTimer();
      finger.state = 'rising';
      this.startTimer(finger, 'raise');
      return;
    }
    this.finish(finger);
    this.emit({ type: 'swipe', at: finger.start, direction: finger.direction });
    if (finger.direction !== 'left' || !this.isDown(finger)) return;
    finger.state = 'sweeping';
    finger.leftmost = finger.x;
    this.keepSweeping(finger, SWEEP_WAIT * this.feel.holdMilliseconds);
  }
          turnSweep(finger        )       {
    if (finger.isBack && finger.x < finger.leftmost) {
      finger.isBack = false;
      finger.pause = this.feel.firstPause;
      this.keepSweeping(finger, SWEEP_WAIT * this.feel.holdMilliseconds);
    }
    finger.leftmost = Math.min(finger.leftmost, finger.x);
    if (finger.isBack || finger.x < finger.leftmost + SWEEP_TURN) return;
    finger.isBack = true;
    finger.sweptTo = finger.leftmost;
    finger.cancelTimer();
  }
          sweep(finger        )       {
    this.turnSweep(finger);
    const steps = Math.trunc((finger.sweptTo - finger.x) / SWEEP_STEP);
    if (steps === 0 || (steps > 0 && !finger.isRepeating)) return;
    finger.sweptTo -= steps * SWEEP_STEP;
    finger.cancelTimer();
    this.emit({ type: 'sweep', at: finger.start, steps });
    if (steps < 0 || !this.isDown(finger)) return;
    finger.isBack = false;
    finger.leftmost = finger.x;
    this.sweepOnAfterPause(finger);
  }
          sweepOnAfterPause(finger        )       {
    this.keepSweeping(finger, finger.pause);
    finger.pause = Math.max(this.feel.shortestPause, Math.round(finger.pause * PAUSE_CHANGE));
  }
          keepSweeping(finger        , wait        )       {
    finger.cancelTimer = this.schedule(() => {
      finger.isRepeating = true;
      finger.sweptTo = finger.x;
      this.emit({ type: 'sweep', at: finger.start, steps: 1 });
      if (this.isDown(finger)) this.sweepOnAfterPause(finger);
    }, wait);
  }
  /** False once an answer to an event has cancelled the finger. */
          isDown(finger        )          {
    return [...this.fingers.values()].includes(finger);
  }
          stopSweeps()       {
    this.fingers.forEach((finger) => { if (finger.state === 'sweeping') this.finish(finger); });
  }
          swipeBeside(finger        , partner        )       {
    const direction = finger.direction;
    if (partner.state === 'leaning' && partner.direction === direction) {
      this.finish(partner);
      this.finish(finger);
      this.emit({ type: 'twoFingers', at: finger.start, direction });
      return;
    }
    finger.cancelTimer();
    finger.state = 'leaning';
  }
  /** Fast typists press the next key before releasing the last one, so earlier fingers complete first. */
          completeInOrder(finger        )       {
    // The map keeps the order in which fingers went down; two of them can have the same time.
    const inOrder = [...this.fingers.values()];
    const earlier = inOrder.slice(0, inOrder.indexOf(finger));
    this.openFingers().filter((other) => earlier.includes(other)).forEach((other) => this.complete(other));
    this.complete(finger);
  }
          complete(finger        )       {
    const { state, start, direction } = finger;
    this.finish(finger);
    if (state === 'waiting') this.emit({ type: 'tap', at: start });
    if (state === 'leaning' || state === 'rising') this.emit({ type: 'swipe', at: start, direction });
  }
          finish(finger        )       {
    finger.cancelTimer();
    finger.state = 'finished';
  }
          drag(finger        , steps        )       {
    if (steps === finger.steps) return;
    this.emit({ type: 'drag', at: finger.start, steps: steps - finger.steps });
    finger.steps = steps;
  }
}
return { NORMAL_FEEL, GestureReader };
})();
const part1 = (() => {
/** The letter layout of every language that is turned on. */
/** What the keyboard has to know about a language beside its words. */
                                               
const PLAIN                              = {
  letters: 'qwerty', dictionary: null, pairs: null, joinsNouns: false, joinsWords: false, hasDotlessI: false, converts: null, composes: null,
  capitalizes: true, shifted: {}, keyNames: {}, heldLetters: {}, extras: '',
};
const LANGUAGES                                  = {
  en: { ...PLAIN, name: 'English', letters: 'qwerty', dictionary: 'en', pairs: 'en', heldLetters: {}, extras: '' },
  de: { ...PLAIN, name: 'Deutsch', letters: 'qwertz', dictionary: 'de', pairs: 'de', heldLetters: { a: 'ä', o: 'ö', u: 'ü', s: 'ß' }, extras: '', joinsNouns: true },
  nl: { ...PLAIN, name: 'Nederlands', letters: 'qwerty', dictionary: 'nl', pairs: 'nl', heldLetters: { e: 'é', i: 'ï', o: 'ó', u: 'ü' }, extras: 'éèëêïóöü' },
  fr: { ...PLAIN, name: 'Français', letters: 'azerty', dictionary: 'fr', pairs: 'fr', heldLetters: { e: 'é', a: 'à', u: 'ù', c: 'ç', i: 'î', o: 'ô' }, extras: 'éèêëàâçùûîïôœ' },
  it: { ...PLAIN, name: 'Italiano', letters: 'qwerty', dictionary: 'it', pairs: 'it', heldLetters: { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù' }, extras: 'àèéìòù' },
  es: { ...PLAIN, name: 'Español', letters: 'qwerty', dictionary: 'es', pairs: 'es', heldLetters: { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', n: 'ñ' }, extras: 'áéíóúüñ¿¡' },
  pt: { ...PLAIN, name: 'Português', letters: 'qwerty', dictionary: 'pt', pairs: 'pt', heldLetters: { a: 'ã', e: 'é', i: 'í', o: 'õ', u: 'ú', c: 'ç' }, extras: 'áàâãçéêíóôõú' },
  tr: { ...PLAIN, name: 'Türkçe', letters: 'turkish', dictionary: 'tr', pairs: 'tr', heldLetters: { a: 'â', c: 'ç', g: 'ğ', i: 'ı', o: 'ö', s: 'ş', u: 'ü' }, extras: '', hasDotlessI: true },
  zh: { ...PLAIN, name: '中文 (拼音)', dictionary: 'zh', converts: 'pinyin', capitalizes: false },
  en_GB: { ...PLAIN, name: 'English (UK)', dictionary: 'en_GB', pairs: 'en' },
  es_419: { ...PLAIN, name: 'Español (Latinoamérica)', dictionary: 'es', pairs: 'es', letters: 'qwerty', heldLetters: { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', n: 'ñ' }, extras: 'áéíóúüñ¿¡' },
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
const LANGUAGE_CODES = Object.keys(LANGUAGES)              ;
/** Phones whose language alone does not say how it is written. */
const PHONES                       = [
  [/^en-(.*-)?gb$/, 'en_GB'], [/^pt-(.*-)?pt$/, 'pt_PT'], [/^kk-latn/, 'kk_Latn'], [/^tl\b/, 'fil'], [/^in\b/, 'id'],
  [/^es-(.*-)?(419|ar|bo|cl|co|cr|cu|do|ec|gt|hn|mx|ni|pa|pe|pr|py|sv|us|uy|ve)$/, 'es_419'],
  [/^(zh|yue)-hans/, 'zh'], [/^zh-.*(hk|mo)$/, 'zh_Cang'], [/^yue\b/, 'zh_Cang'], [/^zh-(hant|tw)/, 'zh_Bopo'],
  // The Mongolian keys write the traditional script, which is used in China and not in Mongolia.
  [/^mn(?!-(mong|cn))/, 'en'],
];
/** Starts the parts of a locale that say nothing about its language: spelling variants, and preferences after a single letter. */
const EXTRA_PARTS = /-([a-z0-9]|[a-z0-9]{5,8}|[0-9][a-z0-9]{3})\b.*/;
/** The language for a locale of the phone, such as "pt-BR" or "zh_Hant_TW", or English when the keyboard does not have it. */
function phoneLanguage(locale        )           {
  const name = locale.toLowerCase().split('_').join('-').replace(EXTRA_PARTS, '');
  const special = PHONES.find(([pattern]) => pattern.test(name));
  return special?.[1] ?? LANGUAGE_CODES.find((code) => code === name.split('-')[0]) ?? 'en';
}
/** The languages that are on until the user chooses others. */
const USUAL_LETTERS          = { en: LANGUAGES.en.letters };
/** The languages that are turned on, in the order in which the shift key changes them. */
function chosenLanguages(letters         )             {
  return LANGUAGE_CODES.filter((language) => letters[language] !== undefined);
}
/** Where a session gets the words of a language when the user changes to it. */
/** The files that a library reads for a language. */
function filesOf(language          )           {
  const { dictionary, pairs, converts } = LANGUAGES[language];
  return [
    ...(dictionary === null ? [] : [`${dictionary}.dict`]), ...(pairs === null ? [] : [`${pairs}.pairs`]), ...(converts !== null ? [`${language}.words`] : []),
  ];
}
return { LANGUAGES, LANGUAGE_CODES, phoneLanguage, USUAL_LETTERS, chosenLanguages, filesOf };
})();
const part2 = (() => {
const { LANGUAGES } = part1;
/** Small letters; Turkish pairs I with ı and İ with i. */
function lower(text        , language          )         {
  return (LANGUAGES[language].hasDotlessI ? text.replace(/I/g, 'ı').replace(/İ/g, 'i') : text).toLowerCase();
}
function upper(text        , language          )         {
  return (LANGUAGES[language].hasDotlessI ? text.replace(/i/g, 'İ') : text).toUpperCase();
}
/** Small letters without their accents, to compare words. */
function withoutAccents(text        )         {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
function capitalize(word        , language          )         {
  return upper(word.charAt(0), language) + word.slice(1);
}
/** What a key writes with shift: a capital, or another letter in scripts without capitals. */
function shifted(letter        , language          )         {
  return LANGUAGES[language].shifted[letter] ?? upper(letter, language);
}
return { lower, upper, withoutAccents, capitalize, shifted };
})();
const part3 = (() => {
const JOINER = 0x200d;
const KEYCAP = 0x20e3;
function isBetween(code        , low        , high        )          {
  return code >= low && code <= high;
}
/** Ranges of marks that change the character before them: accents, voiced kana, picture style, skin tones, the flags of regions and forms of kanji. */
const MARKS                     = [[0x300, 0x36f], [0x3099, 0x309a], [0xfe00, 0xfe0f], [0x1f3fb, 0x1f3ff], [0xe0020, 0xe007f], [0xe0100, 0xe01ef]];
function isMark(code        )          {
  return code === KEYCAP || MARKS.some(([low, high]) => isBetween(code, low, high));
}
function isFlagLetter(code        )          {
  return isBetween(code, 0x1f1e6, 0x1f1ff);
}
/** Where the character before end starts, together with its marks. */
function startOfOne(codes          , end        )         {
  let start = end - 1;
  while (start > 0 && isMark(codes[start])) start--;
  return start;
}
/** True when the two code points at the end are the letters of one flag. */
function endsWithFlag(codes          )          {
  return codes.length > 1 && codes.slice(-2).every(isFlagLetter);
}
/** True when a person sees the code point as a part of the character before it. */
function belongsTo(before        , code        )          {
  const start = before.codePointAt(0)          ;
  const isHalfFlag = isFlagLetter(start) && before.length === String.fromCodePoint(start).length;
  return isMark(code) || code === JOINER || before.charCodeAt(before.length - 1) === JOINER || (isHalfFlag && isFlagLetter(code));
}
/** The characters as a person sees them. */
function graphemes(text        )           {
  const found           = [];
  for (const char of text) {
    const last = found.length - 1;
    if (last >= 0 && belongsTo(found[last], char.codePointAt(0)          )) found[last] += char;
    else found.push(char);
  }
  return found;
}
/** The last character as a person sees it; an emoji with a skin tone or a family is one character. */
function lastGrapheme(text        )         {
  if (text.length === 0) return '';
  const codes = [...text].map((char) => char.codePointAt(0)          );
  let start = endsWithFlag(codes) ? codes.length - 2 : startOfOne(codes, codes.length);
  while (start > 1 && codes[start - 1] === JOINER) start = startOfOne(codes, start - 1);
  return String.fromCodePoint(...codes.slice(start));
}
return { graphemes, lastGrapheme };
})();
const part4 = (() => {
/** The keys whose picture depends on the set that the user chose. */
/** The pictures in resources/base/media. */
const ICON_SETS            = ['line', 'tone', 'arrow'];
/** The pictures of a set that differ from the rounded lines. */
const OWN                                                  = {
  line: {},
  tone: { shift: 'shift_tone', shift_exact: 'shift_exact_tone', backspace: 'backspace_tone', agent: 'agent_tone' },
  arrow: {
    shift: 'shift_arrow', shift_on: 'shift_on_arrow', shift_lock: 'shift_lock_arrow', shift_exact: 'shift_exact_arrow', backspace: 'backspace_arrow',
  },
};
function iconIn(set         , icon         )       {
  return OWN[set][icon] ?? icon;
}
/** For the last used emoji and then for each group of emoji.ts. */
const EMOJI_ICONS         = ['clock', 'smile', 'paw', 'food', 'ball', 'car', 'bulb', 'heart', 'flag'];
const ACTION_ICONS                                             = {
  enter: 'enter', emoji: 'smile', symbols: 'hash', undo: 'undo', language: 'globe', clipboard: 'clip', dictionary: 'book', settings: 'sliders', hide: 'hide',
};
function actionIcon(action            , set         )       {
  return action === 'agent' ? iconIn(set, 'agent') : ACTION_ICONS[action];
}
const SETTING_ICONS                            = {
  theme: 'palette', icons: 'shapes', keyLayout: 'keys', scheme: 'moon', size: 'height', lift: 'lift', hand: 'hand', highlightsRow: 'band', popUps: 'popup',
  languages: 'globe', bottomRow: 'row', action: 'button', numberRow: 'hash', periodKey: 'dot', bar: 'bar', split: 'split',
  sound: 'sound', vibration: 'vibrate', swipeReach: 'swipe', holdTime: 'timer', deleteSpeed: 'speed', holdsShortcut: 'bolt',
  corrects: 'check', capitalizes: 'cap', learnsWords: 'learn', readsPrevious: 'read', touchZones: 'zones', learnsTouch: 'aim',
  skinTone: 'smile', shortcut: 'plus', words: 'book', clips: 'clip', feedback: 'mail', suggestsNext: 'bulb', pinsPhrases: 'pin', phrases: 'quote',
};
return { ICON_SETS, iconIn, EMOJI_ICONS, actionIcon, SETTING_ICONS };
})();
const part5 = (() => {
const { LANGUAGES } = part1;
/** A key rectangle; one unit is a letter key wide in x and a row high in y. */
/** The letters of one script. */
/** The orders of Latin letters that the user can choose from. */
const ARRANGEMENTS                = ['qwerty', 'qwertz', 'azerty', 'dvorak', 'colemak', 'turkish'];
/** columns is 0 for one block of keys, or the width of the whole board when it is split. */
/** The left and right half of each row; a letter at the inner end of both halves is on both when split. */
const LETTERS                              = {
  qwerty: [['qwert', 'yuiop'], ['asdfg', 'ghjkl'], ['zxcv', 'vbnm']],
  qwertz: [['qwert', 'zuiop'], ['asdfg', 'ghjkl'], ['yxcv', 'vbnm']],
  azerty: [['azert', 'yuiop'], ['qsdfg', 'ghjklm'], ['wxcv', 'vbn']],
  dvorak: [['pyf', 'gcrl'], ['aoeui', 'dhtns'], ['qjkx', 'bmwvz']],
  colemak: [['qwfpg', 'jluy'], ['arstd', 'dhneio'], ['zxcv', 'vbkm']],
  turkish: [['qwert', 'yuıopğü'], ['asdfg', 'ghjklşi'], ['zxcv', 'vbnmöç']],
  russian: [['йцукен', 'гшщзх'], ['фывап', 'ролджэ'], ['ячсм', 'итьбю']],
  kazakh: [['әіңғ', 'үұқөһ'], ['йцукен', 'гшщзх'], ['фывап', 'ролджэ'], ['ячсм', 'итьбю']],
  arabic: [['ضصثقف', 'غعهخحج'], ['شسيبل', 'اتنمكط'], ['ءؤرى', 'ةوزظد']],
  uyghur: [['چۋېرت', 'يۇڭوپ'], ['ھسداە', 'ىقكل'], ['زشغۈ', 'بنمئ']],
  mongolian: [['ᠴᠸᠡᠷᠲ', 'ᠶᠦᠢᠥᠫ'], ['ᠠᠰᠳᠹᠭ', 'ᠬᠵᠺᠯᠩ'], ['ᠽᠱᠣᠤ', 'ᠪᠨᠮ']],
  tibetan: [['ཀཁགངཅ', 'ཆཇཉཏཐ'], ['དནཔཕབ', 'མཙཚཛཝ'], ['ཞཟའཡར', 'ལཤསཧཨ'], ['ིེུ', 'ོ་།']],
  thai: [['ๅ/_ภถุ', 'ึคตจขช'], ['ๆไำพะั', 'ีรนยบล'], ['ฟหกดเ', '้่าสวง'], ['ผปแอิ', 'ืทมใฝ']],
  lao: [['ຢຟໂຖຸູ', 'ຄຕຈຂຊໍ'], ['ົໄຳພະິ', 'ີຮນຍບລ'], ['ັຫກດເ້', '່າສວງ“'], ['ຜປແອຶ', 'ືທມໃຝ']],
  khmer: [['១២៣៤៥៦', '៧៨៩០ឥឲ'], ['ឆឹេរតយ', 'ុិោផៀឪ'], ['ាសដថងហ', '្កលើ់ឮ'], ['ឋខចវប', 'នមំ។៊']],
  burmese: [['ဆတနမအ', 'ပကငသစ'], ['ေျိ်ါ', '့ြုူး'], ['ဖထခလ', 'ဘညာရဟ']],
  zhuyin: [['ㄅㄉˇˋㄓ', 'ˊ˙ㄚㄞㄢㄦ'], ['ㄆㄊㄍㄐㄔ', 'ㄗㄧㄛㄟㄣ'], ['ㄇㄋㄎㄑㄕ', 'ㄘㄨㄜㄠㄤ'], ['ㄈㄌㄏㄒㄖ', 'ㄙㄩㄝㄡㄥ']],
  korean: [['ㅂㅈㄷㄱㅅ', 'ㅛㅕㅑㅐㅔ'], ['ㅁㄴㅇㄹㅎ', 'ㅗㅓㅏㅣ'], ['ㅋㅌㅊㅍ', 'ㅠㅜㅡ']],
};
const SYMBOLS         = [['12345', '67890'], ['-/:;(', ')€&@"'], ['.,?!', "'+#"]];
const MORE_SYMBOLS         = [['[]{}%', '^*=<>'], ['_\\|~`', '$£¥§°'], ['•…–—', '×÷±']];
/** The least width of shift and backspace beside the last row of one block. */
const LEAST_SIDE = 1.25;
const LETTERS_LABEL = 'ABC';
const DIGITS_LABEL = '123';
const DIGITS = '1234567890';
function widest(rows          )         {
  return Math.max(...rows.map((row) => row.length));
}
function lettersIn(row        , x        , y        )        {
  return row.split('').map((label, i) => ({ kind: 'letter', label, x: x + i, y, w: 1 }));
}
function joined([left, right]                  )         {
  return left.charAt(left.length - 1) === right.charAt(0) ? left + right.slice(1) : left + right;
}
/** The keys of a row above the others; without labels there is no such row. */
/** Puts a row above the other rows and shares its keys between the parts of the board. */
function withTopRow(layout        , { kind, labels }        , parts                                )         {
  if (labels.length === 0) return layout;
  const each = Math.ceil(labels.length / parts.length);
  const top = labels.split('').map((label, i)      => {
    const { x, width } = parts[Math.floor(i / each)];
    const w = width / each;
    return { kind, label, x: x + (i % each) * w, y: 0, w };
  });
  return { ...layout, rows: layout.rows + 1, keys: [...top, ...layout.keys.map((key) => ({ ...key, y: key.y + 1 }))] };
}
/** The keys that change what the others write: beside the last letters and beside the space bar. */
const SHIFT                     = { kind: 'shift', label: 'shift' };
/** Without a bottom row the corner leads back to the letters. */
function symbolSwitches({ bottomRow }       , corner                    )           {
  return { corner: bottomRow ? corner : { kind: 'layer', label: LETTERS_LABEL }, layer: LETTERS_LABEL };
}
function oneBlock(halves        , shape       , switches          , top        )         {
  const rows = halves.map(joined);
  const last = rows.length - 1;
  const columns = Math.max(widest(rows), rows[last].length + 2 * LEAST_SIDE);
  const side = (columns - rows[last].length) / 2;
  const keys = rows.flatMap((row, y) => lettersIn(row, (columns - row.length) / 2, y));
  keys.push({ ...switches.corner, x: 0, y: last, w: side });
  keys.push({ kind: 'back', label: 'back', x: columns - side, y: last, w: side });
  if (shape.bottomRow) keys.push(...bottomKeys(columns, last + 1, switches.layer, shape.periodKey));
  const layout = { columns, rows: rows.length + (shape.bottomRow ? 1 : 0), keys };
  return withTopRow(layout, top, [{ x: 0, width: columns }]);
}
/** The space bar, with the full stop key at its right end when that is on. */
function spaceKeys(x        , y        , w        , hasPeriod         )        {
  const space      = { kind: 'space', label: 'space', x, y, w: hasPeriod ? w - 1 : w };
  return hasPeriod ? [space, { kind: 'period', label: '.', x: x + w - 1, y, w: 1 }] : [space];
}
function bottomKeys(columns        , y        , layerLabel        , hasPeriod         )        {
  return [
    { kind: 'layer', label: layerLabel, x: 0, y, w: 1.5 },
    ...spaceKeys(1.5, y, columns - 3.5, hasPeriod),
    { kind: 'action', label: 'action', x: columns - 2, y, w: 2 },
  ];
}
function twoHalves(halves        , shape       , switches          , top        )         {
  const last = halves.length - 1;
  const [lastLeft, lastRight] = halves[last];
  const leftWidth = Math.max(widest(halves.map(([left]) => left)), lastLeft.length + 1);
  const rightWidth = Math.max(widest(halves.map(([, right]) => right)), lastRight.length + 1);
  const columns = Math.max(shape.columns, leftWidth + rightWidth + 2);
  const rightX = columns - rightWidth;
  // Short rows sit at the inner ends, where both hands start.
  const keys = halves.flatMap(([left, right], y) => [
    ...lettersIn(left, leftWidth - left.length, y), ...lettersIn(right, rightX, y),
  ]);
  const backX = rightX + lastRight.length;
  keys.push({ ...switches.corner, x: 0, y: last, w: leftWidth - lastLeft.length });
  keys.push({ kind: 'back', label: 'back', x: backX, y: last, w: columns - backX });
  if (shape.bottomRow) keys.push(...splitBottomKeys(columns, last + 1, leftWidth, rightWidth, switches.layer, shape.periodKey));
  const layout = { columns, rows: halves.length + (shape.bottomRow ? 1 : 0), keys };
  return withTopRow(layout, top, [{ x: 0, width: leftWidth }, { x: rightX, width: rightWidth }]);
}
function splitBottomKeys(
  columns        , y        , left        , right        , layerLabel        , hasPeriod         ,
)        {
  return [
    { kind: 'layer', label: layerLabel, x: 0, y, w: 1 },
    { kind: 'space', label: 'space', x: 1, y, w: left - 1 },
    ...spaceKeys(columns - right, y, right - 2, hasPeriod),
    { kind: 'action', label: 'action', x: columns - 2, y, w: 2 },
  ];
}
function board(halves        , shape       , switches          , top        )         {
  return shape.columns > 0 ? twoHalves(halves, shape, switches, top) : oneBlock(halves, shape, switches, top);
}
/** The letter orders that fit a language; other scripts have one each. */
function arrangementsOf(language          )                {
  const own = LANGUAGES[language].letters;
  return ARRANGEMENTS.includes(own) ? ARRANGEMENTS : [own];
}
function letterLayout(language          , shape       )         {
  const chosen = shape.letters[language];
  const arrangement = chosen === undefined ? LANGUAGES[language].letters : chosen;
  return board(LETTERS[arrangement], shape, { corner: SHIFT, layer: DIGITS_LABEL }, { kind: 'digit', labels: shape.numberRow ? DIGITS : '' });
}
/** Backspace, and ABC in the place of 123 or shift, stay where the letters have them; a key for each group of emoji fills the row beside ABC. */
function emojiLayout(letters        , groups        )         {
  const placeOf = (wanted         )                  => letters.keys.find(({ kind }) => kind === wanted);
  const [back, under, shift] = [placeOf('back')       , placeOf('layer'), placeOf('shift')       ];
  const { x, y, w } = under ?? shift;
  const end = under === undefined ? back.x : letters.columns;
  const width = (end - x - w) / groups;
  const tabs = Array.from({ length: groups }, (_, i)      => ({ kind: 'emojiGroup', label: String(i), x: x + w + i * width, y, w: width }));
  return {
    ...letters,
    keys: [back, { kind: 'layer', label: LETTERS_LABEL, x, y, w }, { kind: 'search', label: 'search', x: back.x, y: 0, w: back.w }, ...tabs],
  };
}
/** Accents with capitals need shift, so that only a swipe on it leads to the second page there. */
function symbolLayout(language          , shape       )         {
  const { extras } = LANGUAGES[language];
  const corner                     = extras !== extras.toUpperCase() ? SHIFT : { kind: 'page', label: '#+=' };
  return board(SYMBOLS, shape, symbolSwitches(shape, corner), { kind: 'extra', labels: extras });
}
function moreSymbolLayout(shape       )         {
  return board(MORE_SYMBOLS, shape, symbolSwitches(shape, { kind: 'page', label: DIGITS_LABEL }), { kind: 'extra', labels: '' });
}
/** Equal boxes in rows, for clips and characters. */
function gridLayout(columns        , boxes                                    )         {
  const keys        = boxes.map(({ kind, label }, i) => ({ kind, label, x: i % columns, y: Math.floor(i / columns), w: 1 }));
  return { columns, rows: Math.ceil(boxes.length / columns), keys };
}
function centerOf(key     )        {
  return { x: key.x + key.w / 2, y: key.y + 0.5 };
}
function squaredGap(key     , point       )         {
  const dx = Math.max(key.x - point.x, 0, point.x - key.x - key.w);
  const dy = Math.max(key.y - point.y, 0, point.y - key.y - 1);
  return dx * dx + dy * dy;
}
/** The key under a point; points in margins belong to the nearest key. */
function keyAt(layout        , point       )      {
  let nearest = layout.keys[0];
  for (const key of layout.keys) {
    if (squaredGap(key, point) < squaredGap(nearest, point)) nearest = key;
  }
  return nearest;
}
const SURE_RADIUS = 0.35;
const PREDICTION_PULL = 0.16;
/** Frequencies are logarithmic; a letter this much rarer than the likeliest one gets no larger zone. */
const PREDICTION_RANGE = 60;
/** How far beyond its own border a key still wins, when it fits the word and the key under the finger does not. */
const OVERSHOOT = 0.3;
function keysNear(layout        , point       , fits                       )        {
  return layout.keys.filter((key) => fits(key) && squaredGap(key, point) < OVERSHOOT ** 2);
}
/** The space bar when a tap just missed it: after a complete word, on a letter that cannot continue it. */
function missedSpace(layout        , point       , next                     , hit     )                  {
  return next.has(hit.label) ? undefined : keysNear(layout, point, ({ kind }) => kind === 'space')[0];
}
/** Near its border, a likely letter wins over each of these keys. */
const YIELDING            = ['shift', 'back', 'space', 'layer', 'action'];
/**
 * The key for a tap while a word is typed. Near a border, the likelier next letter gets the larger zone, also against
 * shift, backspace, the space bar, 123 and the action key. After a complete word the space bar has the larger zone.
 */
function aimedKey(layout        , point       , next                     , isFinished         )      {
  const hit = keyAt(layout, point);
  if (hit.kind === 'letter') return (isFinished ? missedSpace(layout, point, next, hit) : undefined) ?? letterKeyAt(layout, point, next);
  if (!YIELDING.includes(hit.kind) || (hit.kind === 'space' && isFinished)) return hit;
  const letters = keysNear(layout, point, ({ kind, label }) => kind === 'letter' && next.has(label));
  return letters.length === 0 ? hit : letterKeyAt({ ...layout, keys: letters }, point, next);
}
/** The letter key for a tap; near a border, the likelier next letter gets the larger zone. */
function letterKeyAt(layout        , point       , next                     )      {
  const distance = (key     )         => {
    const center = centerOf(key);
    return (center.x - point.x) ** 2 + (center.y - point.y) ** 2;
  };
  const hit = keyAt(layout, point);
  if (hit.kind !== 'letter' || distance(hit) < SURE_RADIUS ** 2) return hit;
  const likeliest = Math.max(0, ...next.values());
  const pull = (key     )         => {
    const likelihood = next.get(key.label);
    if (likelihood === undefined) return 0;
    return PREDICTION_PULL * Math.max(0, 1 - (likeliest - likelihood) / PREDICTION_RANGE);
  };
  let winner = hit;
  for (const key of layout.keys) {
    if (key.kind === 'letter' && distance(key) - pull(key) < distance(winner) - pull(winner)) winner = key;
  }
  return winner;
}
return { ARRANGEMENTS, arrangementsOf, letterLayout, emojiLayout, symbolLayout, moreSymbolLayout, gridLayout, centerOf, keyAt, aimedKey, letterKeyAt };
})();
const part6 = (() => {
/** Written by scripts/build-emoji.ts from Unicode's emoji-test.txt. */
const EMOJI_GROUPS               = [
  {
    name: 'Smileys & People',
    emojis: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 🫠 😉 😊 😇 🥰 😍 🤩 😘 😗 ☺️ 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🫢 🫣 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 🫥 😶‍🌫️ 😏 😒 🙄 😬 😮‍💨 🤥 🫨 🙂‍↔️ 🙂‍↕️ 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 😵‍💫 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 🫤 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 🥹 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊 💌 💘 💝 💖 💗 💓 💞 💕 💟 ❣️ 💔 ❤️‍🔥 ❤️‍🩹 ❤️ 🩷 🧡 💛 💚 💙 🩵 💜 🤎 🖤 🩶 🤍 💋 💯 💢 💥 💫 💦 💨 🕳️ 💬 👁️‍🗨️ 🗨️ 🗯️ 💭 💤 👋 🤚 🖐️ ✋ 🖖 🫱 🫲 🫳 🫴 🫷 🫸 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 🫵 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🦿 🦵 🦶 👂 🦻 👃 🧠 🫀 🫁 🦷 🦴 👀 👁️ 👅 👄 🫦 👶 🧒 👦 👧 🧑 👱 👨 🧔 🧔‍♂️ 🧔‍♀️ 👨‍🦰 👨‍🦱 👨‍🦳 👨‍🦲 👩 👩‍🦰 🧑‍🦰 👩‍🦱 🧑‍🦱 👩‍🦳 🧑‍🦳 👩‍🦲 🧑‍🦲 👱‍♀️ 👱‍♂️ 🧓 👴 👵 🙍 🙍‍♂️ 🙍‍♀️ 🙎 🙎‍♂️ 🙎‍♀️ 🙅 🙅‍♂️ 🙅‍♀️ 🙆 🙆‍♂️ 🙆‍♀️ 💁 💁‍♂️ 💁‍♀️ 🙋 🙋‍♂️ 🙋‍♀️ 🧏 🧏‍♂️ 🧏‍♀️ 🙇 🙇‍♂️ 🙇‍♀️ 🤦 🤦‍♂️ 🤦‍♀️ 🤷 🤷‍♂️ 🤷‍♀️ 🧑‍⚕️ 👨‍⚕️ 👩‍⚕️ 🧑‍🎓 👨‍🎓 👩‍🎓 🧑‍🏫 👨‍🏫 👩‍🏫 🧑‍⚖️ 👨‍⚖️ 👩‍⚖️ 🧑‍🌾 👨‍🌾 👩‍🌾 🧑‍🍳 👨‍🍳 👩‍🍳 🧑‍🔧 👨‍🔧 👩‍🔧 🧑‍🏭 👨‍🏭 👩‍🏭 🧑‍💼 👨‍💼 👩‍💼 🧑‍🔬 👨‍🔬 👩‍🔬 🧑‍💻 👨‍💻 👩‍💻 🧑‍🎤 👨‍🎤 👩‍🎤 🧑‍🎨 👨‍🎨 👩‍🎨 🧑‍✈️ 👨‍✈️ 👩‍✈️ 🧑‍🚀 👨‍🚀 👩‍🚀 🧑‍🚒 👨‍🚒 👩‍🚒 👮 👮‍♂️ 👮‍♀️ 🕵️ 🕵️‍♂️ 🕵️‍♀️ 💂 💂‍♂️ 💂‍♀️ 🥷 👷 👷‍♂️ 👷‍♀️ 🫅 🤴 👸 👳 👳‍♂️ 👳‍♀️ 👲 🧕 🤵 🤵‍♂️ 🤵‍♀️ 👰 👰‍♂️ 👰‍♀️ 🤰 🫃 🫄 🤱 👩‍🍼 👨‍🍼 🧑‍🍼 👼 🎅 🤶 🧑‍🎄 🦸 🦸‍♂️ 🦸‍♀️ 🦹 🦹‍♂️ 🦹‍♀️ 🧙 🧙‍♂️ 🧙‍♀️ 🧚 🧚‍♂️ 🧚‍♀️ 🧛 🧛‍♂️ 🧛‍♀️ 🧜 🧜‍♂️ 🧜‍♀️ 🧝 🧝‍♂️ 🧝‍♀️ 🧞 🧞‍♂️ 🧞‍♀️ 🧟 🧟‍♂️ 🧟‍♀️ 🧌 💆 💆‍♂️ 💆‍♀️ 💇 💇‍♂️ 💇‍♀️ 🚶 🚶‍♂️ 🚶‍♀️ 🚶‍➡️ 🚶‍♀️‍➡️ 🚶‍♂️‍➡️ 🧍 🧍‍♂️ 🧍‍♀️ 🧎 🧎‍♂️ 🧎‍♀️ 🧎‍➡️ 🧎‍♀️‍➡️ 🧎‍♂️‍➡️ 🧑‍🦯 🧑‍🦯‍➡️ 👨‍🦯 👨‍🦯‍➡️ 👩‍🦯 👩‍🦯‍➡️ 🧑‍🦼 🧑‍🦼‍➡️ 👨‍🦼 👨‍🦼‍➡️ 👩‍🦼 👩‍🦼‍➡️ 🧑‍🦽 🧑‍🦽‍➡️ 👨‍🦽 👨‍🦽‍➡️ 👩‍🦽 👩‍🦽‍➡️ 🏃 🏃‍♂️ 🏃‍♀️ 🏃‍➡️ 🏃‍♀️‍➡️ 🏃‍♂️‍➡️ 💃 🕺 🕴️ 👯 👯‍♂️ 👯‍♀️ 🧖 🧖‍♂️ 🧖‍♀️ 🧗 🧗‍♂️ 🧗‍♀️ 🤺 🏇 ⛷️ 🏂 🏌️ 🏌️‍♂️ 🏌️‍♀️ 🏄 🏄‍♂️ 🏄‍♀️ 🚣 🚣‍♂️ 🚣‍♀️ 🏊 🏊‍♂️ 🏊‍♀️ ⛹️ ⛹️‍♂️ ⛹️‍♀️ 🏋️ 🏋️‍♂️ 🏋️‍♀️ 🚴 🚴‍♂️ 🚴‍♀️ 🚵 🚵‍♂️ 🚵‍♀️ 🤸 🤸‍♂️ 🤸‍♀️ 🤼 🤼‍♂️ 🤼‍♀️ 🤽 🤽‍♂️ 🤽‍♀️ 🤾 🤾‍♂️ 🤾‍♀️ 🤹 🤹‍♂️ 🤹‍♀️ 🧘 🧘‍♂️ 🧘‍♀️ 🛀 🛌 🧑‍🤝‍🧑 👭 👫 👬 💏 👩‍❤️‍💋‍👨 👨‍❤️‍💋‍👨 👩‍❤️‍💋‍👩 💑 👩‍❤️‍👨 👨‍❤️‍👨 👩‍❤️‍👩 👨‍👩‍👦 👨‍👩‍👧 👨‍👩‍👧‍👦 👨‍👩‍👦‍👦 👨‍👩‍👧‍👧 👨‍👨‍👦 👨‍👨‍👧 👨‍👨‍👧‍👦 👨‍👨‍👦‍👦 👨‍👨‍👧‍👧 👩‍👩‍👦 👩‍👩‍👧 👩‍👩‍👧‍👦 👩‍👩‍👦‍👦 👩‍👩‍👧‍👧 👨‍👦 👨‍👦‍👦 👨‍👧 👨‍👧‍👦 👨‍👧‍👧 👩‍👦 👩‍👦‍👦 👩‍👧 👩‍👧‍👦 👩‍👧‍👧 🗣️ 👤 👥 🫂 👪 🧑‍🧑‍🧒 🧑‍🧑‍🧒‍🧒 🧑‍🧒 🧑‍🧒‍🧒 👣'.split(' '),
    names: 'grinning face smiling|grinning face with big eyes smiling|grinning face with smiling eyes|beaming face with smiling eyes|grinning squinting face smiling|grinning face with sweat smiling|rolling on the floor laughing face smiling|face with tears of joy smiling|slightly smiling face|upside down face smiling|melting face smiling|winking face smiling|smiling face with eyes|smiling face with halo|smiling face with hearts affection|smiling face with heart eyes affection|star struck face affection|face blowing a kiss affection|kissing face affection|smiling face affection|kissing face with closed eyes affection|kissing face with smiling eyes affection|smiling face with tear affection|face savoring food tongue|face with tongue|winking face with tongue|zany face tongue|squinting face with tongue|money mouth face tongue|smiling face with open hands hand|face with hand over mouth|face with open eyes and hand over mouth|face with peeking eye hand|shushing face hand|thinking face hand|saluting face hand|zipper mouth face neutral skeptical|face with raised eyebrow neutral skeptical|neutral face skeptical|expressionless face neutral skeptical|face without mouth neutral skeptical|dotted line face neutral skeptical|face in clouds neutral skeptical|smirking face neutral skeptical|unamused face neutral skeptical|face with rolling eyes neutral skeptical|grimacing face neutral skeptical|face exhaling neutral skeptical|lying face neutral skeptical|shaking face neutral skeptical|head shaking horizontally face neutral skeptical|head shaking vertically face neutral skeptical|relieved face sleepy|pensive face sleepy|sleepy face|drooling face sleepy|sleeping face sleepy|face with medical mask unwell|face with thermometer unwell|face with head bandage unwell|nauseated face unwell|face vomiting unwell|sneezing face unwell|hot face unwell|cold face unwell|woozy face unwell|face with crossed out eyes unwell|face with spiral eyes unwell|exploding head face unwell|cowboy hat face|partying face hat|disguised face hat|smiling face with sunglasses glasses|nerd face glasses|face with monocle glasses|confused face concerned|face with diagonal mouth concerned|worried face concerned|slightly frowning face concerned|frowning face concerned|face with open mouth concerned|hushed face concerned|astonished face concerned|flushed face concerned|pleading face concerned|face holding back tears concerned|frowning face with open mouth concerned|anguished face concerned|fearful face concerned|anxious face with sweat concerned|sad but relieved face concerned|crying face concerned|loudly crying face concerned|face screaming in fear concerned|confounded face concerned|persevering face concerned|disappointed face concerned|downcast face with sweat concerned|weary face concerned|tired face concerned|yawning face concerned|face with steam from nose negative|enraged face negative|angry face negative|face with symbols on mouth negative|smiling face with horns negative|angry face with horns negative|skull face negative|skull and crossbones face negative|pile of poo face costume|clown face costume|ogre face costume|goblin face costume|ghost face costume|alien face costume|alien monster face costume|robot face costume|grinning cat face|grinning cat with smiling eyes face|cat with tears of joy face|smiling cat with heart eyes face|cat with wry smile face|kissing cat face|weary cat face|crying cat face|pouting cat face|see no evil monkey face|hear no evil monkey face|speak no evil monkey face|love letter heart|heart with arrow|heart with ribbon|sparkling heart|growing heart|beating heart|revolving hearts heart|two hearts heart|heart decoration|heart exclamation|broken heart|heart on fire|mending heart|red heart|pink heart|orange heart|yellow heart|green heart|blue heart|light blue heart|purple heart|brown heart|black heart|grey heart|white heart|kiss mark emotion|hundred points emotion|anger symbol emotion|collision emotion|dizzy emotion|sweat droplets emotion|dashing away emotion|hole emotion|speech balloon emotion|eye in speech bubble emotion|left speech bubble emotion|right anger bubble emotion|thought balloon emotion|zzz emotion|waving hand fingers open|raised back of hand fingers open|hand with fingers splayed open|raised hand fingers open|vulcan salute hand fingers open|rightwards hand fingers open|leftwards hand fingers open|palm down hand fingers open|palm up hand fingers open|leftwards pushing hand fingers open|rightwards pushing hand fingers open|ok hand fingers partial|pinched fingers hand partial|pinching hand fingers partial|victory hand fingers partial|crossed fingers hand partial|hand with index finger and thumb crossed fingers partial|love you gesture hand fingers partial|sign of the horns hand fingers partial|call me hand fingers partial|backhand index pointing left hand single finger|backhand index pointing right hand single finger|backhand index pointing up hand single finger|middle finger hand single|backhand index pointing down hand single finger|index pointing up hand single finger|index pointing at the viewer hand single finger|thumbs up hand fingers closed|thumbs down hand fingers closed|raised fist hand fingers closed|oncoming fist hand fingers closed|left facing fist hand fingers closed|right facing fist hand fingers closed|clapping hands|raising hands|heart hands|open hands|palms up together hands|handshake hands|folded hands|writing hand prop|nail polish hand prop|selfie hand prop|flexed biceps body parts|mechanical arm body parts|mechanical leg body parts|leg body parts|foot body parts|ear body parts|ear with hearing aid body parts|nose body parts|brain body parts|anatomical heart body parts|lungs body parts|tooth body parts|bone body parts|eyes body parts|eye body parts|tongue body parts|mouth body parts|biting lip body parts|baby person|child person|boy person|girl person|person|person blond hair|man person|person beard|man beard person|woman beard person|man red hair person|man curly hair person|man white hair person|man bald person|woman person|woman red hair person|person red hair|woman curly hair person|person curly hair|woman white hair person|person white hair|woman bald person|person bald|woman blond hair person|man blond hair person|older person|old man person|old woman person|person frowning gesture|man frowning person gesture|woman frowning person gesture|person pouting gesture|man pouting person gesture|woman pouting person gesture|person gesturing no gesture|man gesturing no person gesture|woman gesturing no person gesture|person gesturing ok gesture|man gesturing ok person gesture|woman gesturing ok person gesture|person tipping hand gesture|man tipping hand person gesture|woman tipping hand person gesture|person raising hand gesture|man raising hand person gesture|woman raising hand person gesture|deaf person gesture|deaf man person gesture|deaf woman person gesture|person bowing gesture|man bowing person gesture|woman bowing person gesture|person facepalming gesture|man facepalming person gesture|woman facepalming person gesture|person shrugging gesture|man shrugging person gesture|woman shrugging person gesture|health worker person role|man health worker person role|woman health worker person role|student person role|man student person role|woman student person role|teacher person role|man teacher person role|woman teacher person role|judge person role|man judge person role|woman judge person role|farmer person role|man farmer person role|woman farmer person role|cook person role|man cook person role|woman cook person role|mechanic person role|man mechanic person role|woman mechanic person role|factory worker person role|man factory worker person role|woman factory worker person role|office worker person role|man office worker person role|woman office worker person role|scientist person role|man scientist person role|woman scientist person role|technologist person role|man technologist person role|woman technologist person role|singer person role|man singer person role|woman singer person role|artist person role|man artist person role|woman artist person role|pilot person role|man pilot person role|woman pilot person role|astronaut person role|man astronaut person role|woman astronaut person role|firefighter person role|man firefighter person role|woman firefighter person role|police officer person role|man police officer person role|woman police officer person role|detective person role|man detective person role|woman detective person role|guard person role|man guard person role|woman guard person role|ninja person role|construction worker person role|man construction worker person role|woman construction worker person role|person with crown role|prince person role|princess person role|person wearing turban role|man wearing turban person role|woman wearing turban person role|person with skullcap role|woman with headscarf person role|person in tuxedo role|man in tuxedo person role|woman in tuxedo person role|person with veil role|man with veil person role|woman with veil person role|pregnant woman person role|pregnant man person role|pregnant person role|breast feeding person role|woman feeding baby person role|man feeding baby person role|person feeding baby role|baby angel person fantasy|santa claus person fantasy|mrs claus person fantasy|mx claus person fantasy|superhero person fantasy|man superhero person fantasy|woman superhero person fantasy|supervillain person fantasy|man supervillain person fantasy|woman supervillain person fantasy|mage person fantasy|man mage person fantasy|woman mage person fantasy|fairy person fantasy|man fairy person fantasy|woman fairy person fantasy|vampire person fantasy|man vampire person fantasy|woman vampire person fantasy|merperson person fantasy|merman person fantasy|mermaid person fantasy|elf person fantasy|man elf person fantasy|woman elf person fantasy|genie person fantasy|man genie person fantasy|woman genie person fantasy|zombie person fantasy|man zombie person fantasy|woman zombie person fantasy|troll person fantasy|person getting massage activity|man getting massage person activity|woman getting massage person activity|person getting haircut activity|man getting haircut person activity|woman getting haircut person activity|person walking activity|man walking person activity|woman walking person activity|person walking facing right activity|woman walking facing right person activity|man walking facing right person activity|person standing activity|man standing person activity|woman standing person activity|person kneeling activity|man kneeling person activity|woman kneeling person activity|person kneeling facing right activity|woman kneeling facing right person activity|man kneeling facing right person activity|person with white cane activity|person with white cane facing right activity|man with white cane person activity|man with white cane facing right person activity|woman with white cane person activity|woman with white cane facing right person activity|person in motorized wheelchair activity|person in motorized wheelchair facing right activity|man in motorized wheelchair person activity|man in motorized wheelchair facing right person activity|woman in motorized wheelchair person activity|woman in motorized wheelchair facing right person activity|person in manual wheelchair activity|person in manual wheelchair facing right activity|man in manual wheelchair person activity|man in manual wheelchair facing right person activity|woman in manual wheelchair person activity|woman in manual wheelchair facing right person activity|person running activity|man running person activity|woman running person activity|person running facing right activity|woman running facing right person activity|man running facing right person activity|woman dancing person activity|man dancing person activity|person in suit levitating activity|people with bunny ears person activity|men with bunny ears person activity|women with bunny ears person activity|person in steamy room activity|man in steamy room person activity|woman in steamy room person activity|person climbing activity|man climbing person activity|woman climbing person activity|person fencing sport|horse racing person sport|skier person sport|snowboarder person sport|person golfing sport|man golfing person sport|woman golfing person sport|person surfing sport|man surfing person sport|woman surfing person sport|person rowing boat sport|man rowing boat person sport|woman rowing boat person sport|person swimming sport|man swimming person sport|woman swimming person sport|person bouncing ball sport|man bouncing ball person sport|woman bouncing ball person sport|person lifting weights sport|man lifting weights person sport|woman lifting weights person sport|person biking sport|man biking person sport|woman biking person sport|person mountain biking sport|man mountain biking person sport|woman mountain biking person sport|person cartwheeling sport|man cartwheeling person sport|woman cartwheeling person sport|people wrestling person sport|men wrestling person sport|women wrestling person sport|person playing water polo sport|man playing water polo person sport|woman playing water polo person sport|person playing handball sport|man playing handball person sport|woman playing handball person sport|person juggling sport|man juggling person sport|woman juggling person sport|person in lotus position resting|man in lotus position person resting|woman in lotus position person resting|person taking bath resting|person in bed resting|people holding hands family|women holding hands family|woman and man holding hands family|men holding hands family|kiss family|kiss woman man family|kiss man family|kiss woman family|couple with heart family|couple with heart woman man family|couple with heart man family|couple with heart woman family|family man woman boy|family man woman girl|family man woman girl boy|family man woman boy|family man woman girl|family man boy|family man girl|family man girl boy|family man boy|family man girl|family woman boy|family woman girl|family woman girl boy|family woman boy|family woman girl|family man boy|family man boy|family man girl|family man girl boy|family man girl|family woman boy|family woman boy|family woman girl|family woman girl boy|family woman girl|speaking head person symbol|bust in silhouette person symbol|busts in silhouette person symbol|people hugging person symbol|family person symbol|family adult child person symbol|family adult child person symbol|family adult child person symbol|family adult child person symbol|footprints person symbol'.split('|'),
  },
  {
    name: 'Animals & Nature',
    emojis: '🐵 🐒 🦍 🦧 🐶 🐕 🦮 🐕‍🦺 🐩 🐺 🦊 🦝 🐱 🐈 🐈‍⬛ 🦁 🐯 🐅 🐆 🐴 🫎 🫏 🐎 🦄 🦓 🦌 🦬 🐮 🐂 🐃 🐄 🐷 🐖 🐗 🐽 🐏 🐑 🐐 🐪 🐫 🦙 🦒 🐘 🦣 🦏 🦛 🐭 🐁 🐀 🐹 🐰 🐇 🐿️ 🦫 🦔 🦇 🐻 🐻‍❄️ 🐨 🐼 🦥 🦦 🦨 🦘 🦡 🐾 🦃 🐔 🐓 🐣 🐤 🐥 🐦 🐧 🕊️ 🦅 🦆 🦢 🦉 🦤 🪶 🦩 🦚 🦜 🪽 🐦‍⬛ 🪿 🐦‍🔥 🐸 🐊 🐢 🦎 🐍 🐲 🐉 🦕 🦖 🐳 🐋 🐬 🦭 🐟 🐠 🐡 🦈 🐙 🐚 🪸 🪼 🐌 🦋 🐛 🐜 🐝 🪲 🐞 🦗 🪳 🕷️ 🕸️ 🦂 🦟 🪰 🪱 🦠 💐 🌸 💮 🪷 🏵️ 🌹 🥀 🌺 🌻 🌼 🌷 🪻 🌱 🪴 🌲 🌳 🌴 🌵 🌾 🌿 ☘️ 🍀 🍁 🍂 🍃 🪹 🪺 🍄'.split(' '),
    names: 'monkey face animal mammal|monkey animal mammal|gorilla animal mammal|orangutan animal mammal|dog face animal mammal|dog animal mammal|guide dog animal mammal|service dog animal mammal|poodle animal mammal|wolf animal mammal|fox animal mammal|raccoon animal mammal|cat face animal mammal|cat animal mammal|black cat animal mammal|lion animal mammal|tiger face animal mammal|tiger animal mammal|leopard animal mammal|horse face animal mammal|moose animal mammal|donkey animal mammal|horse animal mammal|unicorn animal mammal|zebra animal mammal|deer animal mammal|bison animal mammal|cow face animal mammal|ox animal mammal|water buffalo animal mammal|cow animal mammal|pig face animal mammal|pig animal mammal|boar animal mammal|pig nose animal mammal|ram animal mammal|ewe animal mammal|goat animal mammal|camel animal mammal|two hump camel animal mammal|llama animal mammal|giraffe animal mammal|elephant animal mammal|mammoth animal mammal|rhinoceros animal mammal|hippopotamus animal mammal|mouse face animal mammal|mouse animal mammal|rat animal mammal|hamster animal mammal|rabbit face animal mammal|rabbit animal mammal|chipmunk animal mammal|beaver animal mammal|hedgehog animal mammal|bat animal mammal|bear animal mammal|polar bear animal mammal|koala animal mammal|panda animal mammal|sloth animal mammal|otter animal mammal|skunk animal mammal|kangaroo animal mammal|badger animal mammal|paw prints animal mammal|turkey animal bird|chicken animal bird|rooster animal bird|hatching chick animal bird|baby chick animal bird|front facing baby chick animal bird|bird animal|penguin animal bird|dove animal bird|eagle animal bird|duck animal bird|swan animal bird|owl animal bird|dodo animal bird|feather animal bird|flamingo animal bird|peacock animal bird|parrot animal bird|wing animal bird|black bird animal|goose animal bird|phoenix animal bird|frog animal amphibian|crocodile animal reptile|turtle animal reptile|lizard animal reptile|snake animal reptile|dragon face animal reptile|dragon animal reptile|sauropod animal reptile|t rex animal reptile|spouting whale animal marine|whale animal marine|dolphin animal marine|seal animal marine|fish animal marine|tropical fish animal marine|blowfish animal marine|shark animal marine|octopus animal marine|spiral shell animal marine|coral animal marine|jellyfish animal marine|snail animal bug|butterfly animal bug|bug animal|ant animal bug|honeybee animal bug|beetle animal bug|lady beetle animal bug|cricket animal bug|cockroach animal bug|spider animal bug|spider web animal bug|scorpion animal bug|mosquito animal bug|fly animal bug|worm animal bug|microbe animal bug|bouquet plant flower|cherry blossom plant flower|white flower plant|lotus plant flower|rosette plant flower|rose plant flower|wilted flower plant|hibiscus plant flower|sunflower plant flower|blossom plant flower|tulip plant flower|hyacinth plant flower|seedling plant other|potted plant other|evergreen tree plant other|deciduous tree plant other|palm tree plant other|cactus plant other|sheaf of rice plant other|herb plant other|shamrock plant other|four leaf clover plant other|maple leaf plant other|fallen leaf plant other|leaf fluttering in wind plant other|empty nest plant other|nest with eggs plant other|mushroom plant other'.split('|'),
  },
  {
    name: 'Food & Drink',
    emojis: '🍇 🍈 🍉 🍊 🍋 🍋‍🟩 🍌 🍍 🥭 🍎 🍏 🍐 🍑 🍒 🍓 🫐 🥝 🍅 🫒 🥥 🥑 🍆 🥔 🥕 🌽 🌶️ 🫑 🥒 🥬 🥦 🧄 🧅 🥜 🫘 🌰 🫚 🫛 🍄‍🟫 🍞 🥐 🥖 🫓 🥨 🥯 🥞 🧇 🧀 🍖 🍗 🥩 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🫔 🥙 🧆 🥚 🍳 🥘 🍲 🫕 🥣 🥗 🍿 🧈 🧂 🥫 🍱 🍘 🍙 🍚 🍛 🍜 🍝 🍠 🍢 🍣 🍤 🍥 🥮 🍡 🥟 🥠 🥡 🦀 🦞 🦐 🦑 🦪 🍦 🍧 🍨 🍩 🍪 🎂 🍰 🧁 🥧 🍫 🍬 🍭 🍮 🍯 🍼 🥛 ☕ 🫖 🍵 🍶 🍾 🍷 🍸 🍹 🍺 🍻 🥂 🥃 🫗 🥤 🧋 🧃 🧉 🧊 🥢 🍽️ 🍴 🥄 🔪 🫙 🏺'.split(' '),
    names: 'grapes food fruit|melon food fruit|watermelon food fruit|tangerine food fruit|lemon food fruit|lime food fruit|banana food fruit|pineapple food fruit|mango food fruit|red apple food fruit|green apple food fruit|pear food fruit|peach food fruit|cherries food fruit|strawberry food fruit|blueberries food fruit|kiwi fruit food|tomato food fruit|olive food fruit|coconut food fruit|avocado food vegetable|eggplant food vegetable|potato food vegetable|carrot food vegetable|ear of corn food vegetable|hot pepper food vegetable|bell pepper food vegetable|cucumber food vegetable|leafy green food vegetable|broccoli food vegetable|garlic food vegetable|onion food vegetable|peanuts food vegetable|beans food vegetable|chestnut food vegetable|ginger root food vegetable|pea pod food vegetable|brown mushroom food vegetable|bread food prepared|croissant food prepared|baguette bread food prepared|flatbread food prepared|pretzel food prepared|bagel food prepared|pancakes food prepared|waffle food prepared|cheese wedge food prepared|meat on bone food prepared|poultry leg food prepared|cut of meat food prepared|bacon food prepared|hamburger food prepared|french fries food prepared|pizza food prepared|hot dog food prepared|sandwich food prepared|taco food prepared|burrito food prepared|tamale food prepared|stuffed flatbread food prepared|falafel food prepared|egg food prepared|cooking food prepared|shallow pan of food prepared|pot of food prepared|fondue food prepared|bowl with spoon food prepared|green salad food prepared|popcorn food prepared|butter food prepared|salt food prepared|canned food prepared|bento box food asian|rice cracker food asian|rice ball food asian|cooked rice food asian|curry rice food asian|steaming bowl food asian|spaghetti food asian|roasted sweet potato food asian|oden food asian|sushi food asian|fried shrimp food asian|fish cake with swirl food asian|moon cake food asian|dango food asian|dumpling food asian|fortune cookie food asian|takeout box food asian|crab food marine|lobster food marine|shrimp food marine|squid food marine|oyster food marine|soft ice cream food sweet|shaved ice food sweet|ice cream food sweet|doughnut food sweet|cookie food sweet|birthday cake food sweet|shortcake food sweet|cupcake food sweet|pie food sweet|chocolate bar food sweet|candy food sweet|lollipop food sweet|custard food sweet|honey pot food sweet|baby bottle drink|glass of milk drink|hot beverage drink|teapot drink|teacup without handle drink|sake drink|bottle with popping cork drink|wine glass drink|cocktail glass drink|tropical drink|beer mug drink|clinking beer mugs drink|clinking glasses drink|tumbler glass drink|pouring liquid drink|cup with straw drink|bubble tea drink|beverage box drink|mate drink|ice drink|chopsticks dishware|fork and knife with plate dishware|fork and knife dishware|spoon dishware|kitchen knife dishware|jar dishware|amphora dishware'.split('|'),
  },
  {
    name: 'Activity',
    emojis: '🎃 🎄 🎆 🎇 🧨 ✨ 🎈 🎉 🎊 🎋 🎍 🎎 🎏 🎐 🎑 🧧 🎀 🎁 🎗️ 🎟️ 🎫 🎖️ 🏆 🏅 🥇 🥈 🥉 ⚽ ⚾ 🥎 🏀 🏐 🏈 🏉 🎾 🥏 🎳 🏏 🏑 🏒 🥍 🏓 🏸 🥊 🥋 🥅 ⛳ ⛸️ 🎣 🤿 🎽 🎿 🛷 🥌 🎯 🪀 🪁 🔫 🎱 🔮 🪄 🎮 🕹️ 🎰 🎲 🧩 🧸 🪅 🪩 🪆 ♠️ ♥️ ♦️ ♣️ ♟️ 🃏 🀄 🎴 🎭 🖼️ 🎨 🧵 🪡 🧶 🪢'.split(' '),
    names: 'jack o lantern event|christmas tree event|fireworks event|sparkler event|firecracker event|sparkles event|balloon event|party popper event|confetti ball event|tanabata tree event|pine decoration event|japanese dolls event|carp streamer event|wind chime event|moon viewing ceremony event|red envelope event|ribbon event|wrapped gift event|reminder ribbon event|admission tickets event|ticket event|military medal award|trophy award medal|sports medal award|1st place medal award|2nd place medal award|3rd place medal award|soccer ball sport|baseball sport|softball sport|basketball sport|volleyball sport|american football sport|rugby football sport|tennis sport|flying disc sport|bowling sport|cricket game sport|field hockey sport|ice hockey sport|lacrosse sport|ping pong sport|badminton sport|boxing glove sport|martial arts uniform sport|goal net sport|flag in hole sport|ice skate sport|fishing pole sport|diving mask sport|running shirt sport|skis sport|sled sport|curling stone sport|bullseye game|yo game|kite game|water pistol game|pool 8 ball game|crystal ball game|magic wand game|video game|joystick game|slot machine game|game die|puzzle piece game|teddy bear game|pinata game|mirror ball game|nesting dolls game|spade suit game|heart suit game|diamond suit game|club suit game|chess pawn game|joker game|mahjong red dragon game|flower playing cards game|performing arts crafts|framed picture arts crafts|artist palette arts crafts|thread arts crafts|sewing needle arts crafts|yarn arts crafts|knot arts crafts'.split('|'),
  },
  {
    name: 'Travel & Places',
    emojis: '🌍 🌎 🌏 🌐 🗺️ 🗾 🧭 🏔️ ⛰️ 🌋 🗻 🏕️ 🏖️ 🏜️ 🏝️ 🏞️ 🏟️ 🏛️ 🏗️ 🧱 🪨 🪵 🛖 🏘️ 🏚️ 🏠 🏡 🏢 🏣 🏤 🏥 🏦 🏨 🏩 🏪 🏫 🏬 🏭 🏯 🏰 💒 🗼 🗽 ⛪ 🕌 🛕 🕍 ⛩️ 🕋 ⛲ ⛺ 🌁 🌃 🏙️ 🌄 🌅 🌆 🌇 🌉 ♨️ 🎠 🛝 🎡 🎢 💈 🎪 🚂 🚃 🚄 🚅 🚆 🚇 🚈 🚉 🚊 🚝 🚞 🚋 🚌 🚍 🚎 🚐 🚑 🚒 🚓 🚔 🚕 🚖 🚗 🚘 🚙 🛻 🚚 🚛 🚜 🏎️ 🏍️ 🛵 🦽 🦼 🛺 🚲 🛴 🛹 🛼 🚏 🛣️ 🛤️ 🛢️ ⛽ 🛞 🚨 🚥 🚦 🛑 🚧 ⚓ 🛟 ⛵ 🛶 🚤 🛳️ ⛴️ 🛥️ 🚢 ✈️ 🛩️ 🛫 🛬 🪂 💺 🚁 🚟 🚠 🚡 🛰️ 🚀 🛸 🛎️ 🧳 ⌛ ⏳ ⌚ ⏰ ⏱️ ⏲️ 🕰️ 🕛 🕧 🕐 🕜 🕑 🕝 🕒 🕞 🕓 🕟 🕔 🕠 🕕 🕡 🕖 🕢 🕗 🕣 🕘 🕤 🕙 🕥 🕚 🕦 🌑 🌒 🌓 🌔 🌕 🌖 🌗 🌘 🌙 🌚 🌛 🌜 🌡️ ☀️ 🌝 🌞 🪐 ⭐ 🌟 🌠 🌌 ☁️ ⛅ ⛈️ 🌤️ 🌥️ 🌦️ 🌧️ 🌨️ 🌩️ 🌪️ 🌫️ 🌬️ 🌀 🌈 🌂 ☂️ ☔ ⛱️ ⚡ ❄️ ☃️ ⛄ ☄️ 🔥 💧 🌊'.split(' '),
    names: 'globe showing europe africa place map|globe showing americas place map|globe showing asia australia place map|globe with meridians place map|world map place|map of japan place|compass place map|snow capped mountain place geographic|mountain place geographic|volcano place geographic|mount fuji place geographic|camping place geographic|beach with umbrella place geographic|desert place geographic|desert island place geographic|national park place geographic|stadium place building|classical building place|building construction place|brick place building|rock place building|wood place building|hut place building|houses place building|derelict house place building|house place building|house with garden place building|office building place|japanese post office place building|post office place building|hospital place building|bank place building|hotel place building|love hotel place building|convenience store place building|school place building|department store place building|factory place building|japanese castle place building|castle place building|wedding place building|tokyo tower place building|statue of liberty place building|church place religious|mosque place religious|hindu temple place religious|synagogue place religious|shinto shrine place religious|kaaba place religious|fountain place other|tent place other|foggy place other|night with stars place other|cityscape place other|sunrise over mountains place other|sunrise place other|cityscape at dusk place other|sunset place other|bridge at night place other|hot springs place other|carousel horse place other|playground slide place other|ferris wheel place other|roller coaster place other|barber pole place other|circus tent place other|locomotive transport ground|railway car transport ground|high speed train transport ground|bullet train transport ground|train transport ground|metro transport ground|light rail transport ground|station transport ground|tram transport ground|monorail transport ground|mountain railway transport ground|tram car transport ground|bus transport ground|oncoming bus transport ground|trolleybus transport ground|minibus transport ground|ambulance transport ground|fire engine transport ground|police car transport ground|oncoming police car transport ground|taxi transport ground|oncoming taxi transport ground|automobile transport ground|oncoming automobile transport ground|sport utility vehicle transport ground|pickup truck transport ground|delivery truck transport ground|articulated lorry transport ground|tractor transport ground|racing car transport ground|motorcycle transport ground|motor scooter transport ground|manual wheelchair transport ground|motorized wheelchair transport ground|auto rickshaw transport ground|bicycle transport ground|kick scooter transport ground|skateboard transport ground|roller skate transport ground|bus stop transport ground|motorway transport ground|railway track transport ground|oil drum transport ground|fuel pump transport ground|wheel transport ground|police car light transport ground|horizontal traffic light transport ground|vertical traffic light transport ground|stop sign transport ground|construction transport ground|anchor transport water|ring buoy transport water|sailboat transport water|canoe transport water|speedboat transport water|passenger ship transport water|ferry transport water|motor boat transport water|ship transport water|airplane transport air|small airplane transport air|airplane departure transport air|airplane arrival transport air|parachute transport air|seat transport air|helicopter transport air|suspension railway transport air|mountain cableway transport air|aerial tramway transport air|satellite transport air|rocket transport air|flying saucer transport air|bellhop bell hotel|luggage hotel|hourglass done time|hourglass not done time|watch time|alarm clock time|stopwatch time|timer clock time|mantelpiece clock time|twelve oclock time|twelve thirty time|one oclock time|one thirty time|two oclock time|two thirty time|three oclock time|three thirty time|four oclock time|four thirty time|five oclock time|five thirty time|six oclock time|six thirty time|seven oclock time|seven thirty time|eight oclock time|eight thirty time|nine oclock time|nine thirty time|ten oclock time|ten thirty time|eleven oclock time|eleven thirty time|new moon sky weather|waxing crescent moon sky weather|first quarter moon sky weather|waxing gibbous moon sky weather|full moon sky weather|waning gibbous moon sky weather|last quarter moon sky weather|waning crescent moon sky weather|crescent moon sky weather|new moon face sky weather|first quarter moon face sky weather|last quarter moon face sky weather|thermometer sky weather|sun sky weather|full moon face sky weather|sun with face sky weather|ringed planet sky weather|star sky weather|glowing star sky weather|shooting star sky weather|milky way sky weather|cloud sky weather|sun behind cloud sky weather|cloud with lightning and rain sky weather|sun behind small cloud sky weather|sun behind large cloud sky weather|sun behind rain cloud sky weather|cloud with rain sky weather|cloud with snow sky weather|cloud with lightning sky weather|tornado sky weather|fog sky weather|wind face sky weather|cyclone sky weather|rainbow sky weather|closed umbrella sky weather|umbrella sky weather|umbrella with rain drops sky weather|umbrella on ground sky weather|high voltage sky weather|snowflake sky weather|snowman sky weather|snowman without snow sky weather|comet sky weather|fire sky weather|droplet sky weather|water wave sky weather'.split('|'),
  },
  {
    name: 'Objects',
    emojis: '👓 🕶️ 🥽 🥼 🦺 👔 👕 👖 🧣 🧤 🧥 🧦 👗 👘 🥻 🩱 🩲 🩳 👙 👚 🪭 👛 👜 👝 🛍️ 🎒 🩴 👞 👟 🥾 🥿 👠 👡 🩰 👢 🪮 👑 👒 🎩 🎓 🧢 🪖 ⛑️ 📿 💄 💍 💎 🔇 🔈 🔉 🔊 📢 📣 📯 🔔 🔕 🎼 🎵 🎶 🎙️ 🎚️ 🎛️ 🎤 🎧 📻 🎷 🪗 🎸 🎹 🎺 🎻 🪕 🥁 🪘 🪇 🪈 📱 📲 ☎️ 📞 📟 📠 🔋 🪫 🔌 💻 🖥️ 🖨️ ⌨️ 🖱️ 🖲️ 💽 💾 💿 📀 🧮 🎥 🎞️ 📽️ 🎬 📺 📷 📸 📹 📼 🔍 🔎 🕯️ 💡 🔦 🏮 🪔 📔 📕 📖 📗 📘 📙 📚 📓 📒 📃 📜 📄 📰 🗞️ 📑 🔖 🏷️ 💰 🪙 💴 💵 💶 💷 💸 💳 🧾 💹 ✉️ 📧 📨 📩 📤 📥 📦 📫 📪 📬 📭 📮 🗳️ ✏️ ✒️ 🖋️ 🖊️ 🖌️ 🖍️ 📝 💼 📁 📂 🗂️ 📅 📆 🗒️ 🗓️ 📇 📈 📉 📊 📋 📌 📍 📎 🖇️ 📏 📐 ✂️ 🗃️ 🗄️ 🗑️ 🔒 🔓 🔏 🔐 🔑 🗝️ 🔨 🪓 ⛏️ ⚒️ 🛠️ 🗡️ ⚔️ 💣 🪃 🏹 🛡️ 🪚 🔧 🪛 🔩 ⚙️ 🗜️ ⚖️ 🦯 🔗 ⛓️‍💥 ⛓️ 🪝 🧰 🧲 🪜 ⚗️ 🧪 🧫 🧬 🔬 🔭 📡 💉 🩸 💊 🩹 🩼 🩺 🩻 🚪 🛗 🪞 🪟 🛏️ 🛋️ 🪑 🚽 🪠 🚿 🛁 🪤 🪒 🧴 🧷 🧹 🧺 🧻 🪣 🧼 🫧 🪥 🧽 🧯 🛒 🚬 ⚰️ 🪦 ⚱️ 🧿 🪬 🗿 🪧 🪪'.split(' '),
    names: 'glasses clothing|sunglasses clothing|goggles clothing|lab coat clothing|safety vest clothing|necktie clothing|t shirt clothing|jeans clothing|scarf clothing|gloves clothing|coat clothing|socks clothing|dress clothing|kimono clothing|sari clothing|one piece swimsuit clothing|briefs clothing|shorts clothing|bikini clothing|womans clothes clothing|folding hand fan clothing|purse clothing|handbag clothing|clutch bag clothing|shopping bags clothing|backpack clothing|thong sandal clothing|mans shoe clothing|running shoe clothing|hiking boot clothing|flat shoe clothing|high heeled shoe clothing|womans sandal clothing|ballet shoes clothing|womans boot clothing|hair pick clothing|crown clothing|womans hat clothing|top hat clothing|graduation cap clothing|billed cap clothing|military helmet clothing|rescue workers helmet clothing|prayer beads clothing|lipstick clothing|ring clothing|gem stone clothing|muted speaker sound|speaker low volume sound|speaker medium volume sound|speaker high volume sound|loudspeaker sound|megaphone sound|postal horn sound|bell sound|bell with slash sound|musical score music|musical note music|musical notes music|studio microphone music|level slider music|control knobs music|microphone music|headphone music|radio music|saxophone musical instrument|accordion musical instrument|guitar musical instrument|musical keyboard instrument|trumpet musical instrument|violin musical instrument|banjo musical instrument|drum musical instrument|long drum musical instrument|maracas musical instrument|flute musical instrument|mobile phone|mobile phone with arrow|telephone phone|telephone receiver phone|pager phone|fax machine phone|battery computer|low battery computer|electric plug computer|laptop computer|desktop computer|printer computer|keyboard computer|computer mouse|trackball computer|computer disk|floppy disk computer|optical disk computer|dvd computer|abacus computer|movie camera light video|film frames light video|film projector light video|clapper board light video|television light video|camera light video|camera with flash light video|video camera light|videocassette light video|magnifying glass tilted left light video|magnifying glass tilted right light video|candle light video|light bulb video|flashlight light video|red paper lantern light video|diya lamp light video|notebook with decorative cover book paper|closed book paper|open book paper|green book paper|blue book paper|orange book paper|books book paper|notebook book paper|ledger book paper|page with curl book paper|scroll book paper|page facing up book paper|newspaper book paper|rolled up newspaper book paper|bookmark tabs book paper|bookmark book paper|label book paper|money bag|coin money|yen banknote money|dollar banknote money|euro banknote money|pound banknote money|money with wings|credit card money|receipt money|chart increasing with yen money|envelope mail|e mail|incoming envelope mail|envelope with arrow mail|outbox tray mail|inbox tray mail|package mail|closed mailbox with raised flag mail|closed mailbox with lowered flag mail|open mailbox with raised flag mail|open mailbox with lowered flag mail|postbox mail|ballot box with mail|pencil writing|black nib writing|fountain pen writing|pen writing|paintbrush writing|crayon writing|memo writing|briefcase office|file folder office|open file folder office|card index dividers office|calendar office|tear off calendar office|spiral notepad office|spiral calendar office|card index office|chart increasing office|chart decreasing office|bar chart office|clipboard office|pushpin office|round pushpin office|paperclip office|linked paperclips office|straight ruler office|triangular ruler office|scissors office|card file box office|file cabinet office|wastebasket office|locked lock|unlocked lock|locked with pen lock|locked with key lock|key lock|old key lock|hammer tool|axe tool|pick tool|hammer and pick tool|hammer and wrench tool|dagger tool|crossed swords tool|bomb tool|boomerang tool|bow and arrow tool|shield tool|carpentry saw tool|wrench tool|screwdriver tool|nut and bolt tool|gear tool|clamp tool|balance scale tool|white cane tool|link tool|broken chain tool|chains tool|hook tool|toolbox tool|magnet tool|ladder tool|alembic science|test tube science|petri dish science|dna science|microscope science|telescope science|satellite antenna science|syringe medical|drop of blood medical|pill medical|adhesive bandage medical|crutch medical|stethoscope medical|x ray medical|door household|elevator household|mirror household|window household|bed household|couch and lamp household|chair household|toilet household|plunger household|shower household|bathtub household|mouse trap household|razor household|lotion bottle household|safety pin household|broom household|basket household|roll of paper household|bucket household|soap household|bubbles household|toothbrush household|sponge household|fire extinguisher household|shopping cart household|cigarette other object|coffin other object|headstone other object|funeral urn other object|nazar amulet other object|hamsa other object|moai other object|placard other object|identification card other object'.split('|'),
  },
  {
    name: 'Symbols',
    emojis: '🏧 🚮 🚰 ♿ 🚹 🚺 🚻 🚼 🚾 🛂 🛃 🛄 🛅 ⚠️ 🚸 ⛔ 🚫 🚳 🚭 🚯 🚱 🚷 📵 🔞 ☢️ ☣️ ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↕️ ↔️ ↩️ ↪️ ⤴️ ⤵️ 🔃 🔄 🔙 🔚 🔛 🔜 🔝 🛐 ⚛️ 🕉️ ✡️ ☸️ ☯️ ✝️ ☦️ ☪️ ☮️ 🕎 🔯 🪯 ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ ⛎ 🔀 🔁 🔂 ▶️ ⏩ ⏭️ ⏯️ ◀️ ⏪ ⏮️ 🔼 ⏫ 🔽 ⏬ ⏸️ ⏹️ ⏺️ ⏏️ 🎦 🔅 🔆 📶 🛜 📳 📴 ♀️ ♂️ ⚧️ ✖️ ➕ ➖ ➗ 🟰 ♾️ ‼️ ⁉️ ❓ ❔ ❕ ❗ 〰️ 💱 💲 ⚕️ ♻️ ⚜️ 🔱 📛 🔰 ⭕ ✅ ☑️ ✔️ ❌ ❎ ➰ ➿ 〽️ ✳️ ✴️ ❇️ ©️ ®️ ™️ #️⃣ *️⃣ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 🔠 🔡 🔢 🔣 🔤 🅰️ 🆎 🅱️ 🆑 🆒 🆓 ℹ️ 🆔 Ⓜ️ 🆕 🆖 🅾️ 🆗 🅿️ 🆘 🆙 🆚 🈁 🈂️ 🈷️ 🈶 🈯 🉐 🈹 🈚 🈲 🉑 🈸 🈴 🈳 ㊗️ ㊙️ 🈺 🈵 🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪 🟫 ⬛ ⬜ ◼️ ◻️ ◾ ◽ ▪️ ▫️ 🔶 🔷 🔸 🔹 🔺 🔻 💠 🔘 🔳 🔲'.split(' '),
    names: 'atm sign transport|litter in bin sign transport|potable water transport sign|wheelchair symbol transport sign|mens room transport sign|womens room transport sign|restroom transport sign|baby symbol transport sign|water closet transport sign|passport control transport sign|customs transport sign|baggage claim transport sign|left luggage transport sign|warning|children crossing warning|no entry warning|prohibited warning|no bicycles warning|no smoking warning|no littering warning|non potable water warning|no pedestrians warning|no mobile phones warning|no one under eighteen warning|radioactive warning|biohazard warning|up arrow|up right arrow|right arrow|down right arrow|down arrow|down left arrow|left arrow|up left arrow|up down arrow|left right arrow|right arrow curving left|left arrow curving right|right arrow curving up|right arrow curving down|clockwise vertical arrows arrow|counterclockwise arrows button arrow|back arrow|end arrow|on arrow|soon arrow|top arrow|place of worship religion|atom symbol religion|om religion|star of david religion|wheel of dharma religion|yin yang religion|latin cross religion|orthodox cross religion|star and crescent religion|peace symbol religion|menorah religion|dotted six pointed star religion|khanda religion|aries zodiac|taurus zodiac|gemini zodiac|cancer zodiac|leo zodiac|virgo zodiac|libra zodiac|scorpio zodiac|sagittarius zodiac|capricorn zodiac|aquarius zodiac|pisces zodiac|ophiuchus zodiac|shuffle tracks button av symbol|repeat button av symbol|repeat single button av symbol|play button av symbol|fast forward button av symbol|next track button av symbol|play or pause button av symbol|reverse button av symbol|fast reverse button av symbol|last track button av symbol|upwards button av symbol|fast up button av symbol|downwards button av symbol|fast down button av symbol|pause button av symbol|stop button av symbol|record button av symbol|eject button av symbol|cinema av symbol|dim button av symbol|bright button av symbol|antenna bars av symbol|wireless av symbol|vibration mode av symbol|mobile phone off av symbol|female sign gender|male sign gender|transgender symbol gender|multiply math|plus math|minus math|divide math|heavy equals sign math|infinity math|double exclamation mark punctuation|exclamation question mark punctuation|red question mark punctuation|white question mark punctuation|white exclamation mark punctuation|red exclamation mark punctuation|wavy dash punctuation|currency exchange|heavy dollar sign currency|medical symbol other|recycling symbol other|fleur de lis other symbol|trident emblem other symbol|name badge other symbol|japanese symbol for beginner other|hollow red circle other symbol|check mark button other symbol|check box with other symbol|check mark other symbol|cross mark other symbol|cross mark button other symbol|curly loop other symbol|double curly loop other symbol|part alternation mark other symbol|eight spoked asterisk other symbol|eight pointed star other symbol|sparkle other symbol|copyright other symbol|registered other symbol|trade mark other symbol|keycap|keycap|keycap 0|keycap 1|keycap 2|keycap 3|keycap 4|keycap 5|keycap 6|keycap 7|keycap 8|keycap 9|keycap 10|input latin uppercase alphanum|input latin lowercase alphanum|input numbers alphanum|input symbols alphanum|input latin letters alphanum|a button blood type alphanum|ab button blood type alphanum|b button blood type alphanum|cl button alphanum|cool button alphanum|free button alphanum|information alphanum|id button alphanum|circled m alphanum|new button alphanum|ng button alphanum|o button blood type alphanum|ok button alphanum|p button alphanum|sos button alphanum|up button alphanum|vs button alphanum|japanese here button alphanum|japanese service charge button alphanum|japanese monthly amount button alphanum|japanese not free of charge button alphanum|japanese reserved button alphanum|japanese bargain button alphanum|japanese discount button alphanum|japanese free of charge button alphanum|japanese prohibited button alphanum|japanese acceptable button alphanum|japanese application button alphanum|japanese passing grade button alphanum|japanese vacancy button alphanum|japanese congratulations button alphanum|japanese secret button alphanum|japanese open for business button alphanum|japanese no vacancy button alphanum|red circle geometric|orange circle geometric|yellow circle geometric|green circle geometric|blue circle geometric|purple circle geometric|brown circle geometric|black circle geometric|white circle geometric|red square geometric|orange square geometric|yellow square geometric|green square geometric|blue square geometric|purple square geometric|brown square geometric|black large square geometric|white large square geometric|black medium square geometric|white medium square geometric|black medium small square geometric|white medium small square geometric|black small square geometric|white small square geometric|large orange diamond geometric|large blue diamond geometric|small orange diamond geometric|small blue diamond geometric|red triangle pointed up geometric|red triangle pointed down geometric|diamond with a dot geometric|radio button geometric|white square button geometric|black square button geometric'.split('|'),
  },
  {
    name: 'Flags',
    emojis: '🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🏳️‍⚧️ 🏴‍☠️ 🇦🇨 🇦🇩 🇦🇪 🇦🇫 🇦🇬 🇦🇮 🇦🇱 🇦🇲 🇦🇴 🇦🇶 🇦🇷 🇦🇸 🇦🇹 🇦🇺 🇦🇼 🇦🇽 🇦🇿 🇧🇦 🇧🇧 🇧🇩 🇧🇪 🇧🇫 🇧🇬 🇧🇭 🇧🇮 🇧🇯 🇧🇱 🇧🇲 🇧🇳 🇧🇴 🇧🇶 🇧🇷 🇧🇸 🇧🇹 🇧🇻 🇧🇼 🇧🇾 🇧🇿 🇨🇦 🇨🇨 🇨🇩 🇨🇫 🇨🇬 🇨🇭 🇨🇮 🇨🇰 🇨🇱 🇨🇲 🇨🇳 🇨🇴 🇨🇵 🇨🇷 🇨🇺 🇨🇻 🇨🇼 🇨🇽 🇨🇾 🇨🇿 🇩🇪 🇩🇬 🇩🇯 🇩🇰 🇩🇲 🇩🇴 🇩🇿 🇪🇦 🇪🇨 🇪🇪 🇪🇬 🇪🇭 🇪🇷 🇪🇸 🇪🇹 🇪🇺 🇫🇮 🇫🇯 🇫🇰 🇫🇲 🇫🇴 🇫🇷 🇬🇦 🇬🇧 🇬🇩 🇬🇪 🇬🇫 🇬🇬 🇬🇭 🇬🇮 🇬🇱 🇬🇲 🇬🇳 🇬🇵 🇬🇶 🇬🇷 🇬🇸 🇬🇹 🇬🇺 🇬🇼 🇬🇾 🇭🇰 🇭🇲 🇭🇳 🇭🇷 🇭🇹 🇭🇺 🇮🇨 🇮🇩 🇮🇪 🇮🇱 🇮🇲 🇮🇳 🇮🇴 🇮🇶 🇮🇷 🇮🇸 🇮🇹 🇯🇪 🇯🇲 🇯🇴 🇯🇵 🇰🇪 🇰🇬 🇰🇭 🇰🇮 🇰🇲 🇰🇳 🇰🇵 🇰🇷 🇰🇼 🇰🇾 🇰🇿 🇱🇦 🇱🇧 🇱🇨 🇱🇮 🇱🇰 🇱🇷 🇱🇸 🇱🇹 🇱🇺 🇱🇻 🇱🇾 🇲🇦 🇲🇨 🇲🇩 🇲🇪 🇲🇫 🇲🇬 🇲🇭 🇲🇰 🇲🇱 🇲🇲 🇲🇳 🇲🇴 🇲🇵 🇲🇶 🇲🇷 🇲🇸 🇲🇹 🇲🇺 🇲🇻 🇲🇼 🇲🇽 🇲🇾 🇲🇿 🇳🇦 🇳🇨 🇳🇪 🇳🇫 🇳🇬 🇳🇮 🇳🇱 🇳🇴 🇳🇵 🇳🇷 🇳🇺 🇳🇿 🇴🇲 🇵🇦 🇵🇪 🇵🇫 🇵🇬 🇵🇭 🇵🇰 🇵🇱 🇵🇲 🇵🇳 🇵🇷 🇵🇸 🇵🇹 🇵🇼 🇵🇾 🇶🇦 🇷🇪 🇷🇴 🇷🇸 🇷🇺 🇷🇼 🇸🇦 🇸🇧 🇸🇨 🇸🇩 🇸🇪 🇸🇬 🇸🇭 🇸🇮 🇸🇯 🇸🇰 🇸🇱 🇸🇲 🇸🇳 🇸🇴 🇸🇷 🇸🇸 🇸🇹 🇸🇻 🇸🇽 🇸🇾 🇸🇿 🇹🇦 🇹🇨 🇹🇩 🇹🇫 🇹🇬 🇹🇭 🇹🇯 🇹🇰 🇹🇱 🇹🇲 🇹🇳 🇹🇴 🇹🇷 🇹🇹 🇹🇻 🇹🇼 🇹🇿 🇺🇦 🇺🇬 🇺🇲 🇺🇳 🇺🇸 🇺🇾 🇺🇿 🇻🇦 🇻🇨 🇻🇪 🇻🇬 🇻🇮 🇻🇳 🇻🇺 🇼🇫 🇼🇸 🇽🇰 🇾🇪 🇾🇹 🇿🇦 🇿🇲 🇿🇼 🏴󠁧󠁢󠁥󠁮󠁧󠁿 🏴󠁧󠁢󠁳󠁣󠁴󠁿 🏴󠁧󠁢󠁷󠁬󠁳󠁿'.split(' '),
    names: 'chequered flag|triangular flag|crossed flags flag|black flag|white flag|rainbow flag|transgender flag|pirate flag|flag ascension island country|flag andorra country|flag united arab emirates country|flag afghanistan country|flag antigua barbuda country|flag anguilla country|flag albania country|flag armenia country|flag angola country|flag antarctica country|flag argentina country|flag american samoa country|flag austria country|flag australia country|flag aruba country|flag aland islands country|flag azerbaijan country|flag bosnia herzegovina country|flag barbados country|flag bangladesh country|flag belgium country|flag burkina faso country|flag bulgaria country|flag bahrain country|flag burundi country|flag benin country|flag st barthelemy country|flag bermuda country|flag brunei country|flag bolivia country|flag caribbean netherlands country|flag brazil country|flag bahamas country|flag bhutan country|flag bouvet island country|flag botswana country|flag belarus country|flag belize country|flag canada country|flag cocos keeling islands country|flag congo kinshasa country|flag central african republic country|flag congo brazzaville country|flag switzerland country|flag cote divoire country|flag cook islands country|flag chile country|flag cameroon country|flag china country|flag colombia country|flag clipperton island country|flag costa rica country|flag cuba country|flag cape verde country|flag curacao country|flag christmas island country|flag cyprus country|flag czechia country|flag germany country|flag diego garcia country|flag djibouti country|flag denmark country|flag dominica country|flag dominican republic country|flag algeria country|flag ceuta melilla country|flag ecuador country|flag estonia country|flag egypt country|flag western sahara country|flag eritrea country|flag spain country|flag ethiopia country|flag european union country|flag finland country|flag fiji country|flag falkland islands country|flag micronesia country|flag faroe islands country|flag france country|flag gabon country|flag united kingdom country|flag grenada country|flag georgia country|flag french guiana country|flag guernsey country|flag ghana country|flag gibraltar country|flag greenland country|flag gambia country|flag guinea country|flag guadeloupe country|flag equatorial guinea country|flag greece country|flag south georgia sandwich islands country|flag guatemala country|flag guam country|flag guinea bissau country|flag guyana country|flag hong kong sar china country|flag heard mcdonald islands country|flag honduras country|flag croatia country|flag haiti country|flag hungary country|flag canary islands country|flag indonesia country|flag ireland country|flag israel country|flag isle of man country|flag india country|flag british indian ocean territory country|flag iraq country|flag iran country|flag iceland country|flag italy country|flag jersey country|flag jamaica country|flag jordan country|flag japan country|flag kenya country|flag kyrgyzstan country|flag cambodia country|flag kiribati country|flag comoros country|flag st kitts nevis country|flag north korea country|flag south korea country|flag kuwait country|flag cayman islands country|flag kazakhstan country|flag laos country|flag lebanon country|flag st lucia country|flag liechtenstein country|flag sri lanka country|flag liberia country|flag lesotho country|flag lithuania country|flag luxembourg country|flag latvia country|flag libya country|flag morocco country|flag monaco country|flag moldova country|flag montenegro country|flag st martin country|flag madagascar country|flag marshall islands country|flag north macedonia country|flag mali country|flag myanmar burma country|flag mongolia country|flag macao sar china country|flag northern mariana islands country|flag martinique country|flag mauritania country|flag montserrat country|flag malta country|flag mauritius country|flag maldives country|flag malawi country|flag mexico country|flag malaysia country|flag mozambique country|flag namibia country|flag new caledonia country|flag niger country|flag norfolk island country|flag nigeria country|flag nicaragua country|flag netherlands country|flag norway country|flag nepal country|flag nauru country|flag niue country|flag new zealand country|flag oman country|flag panama country|flag peru country|flag french polynesia country|flag papua new guinea country|flag philippines country|flag pakistan country|flag poland country|flag st pierre miquelon country|flag pitcairn islands country|flag puerto rico country|flag palestinian territories country|flag portugal country|flag palau country|flag paraguay country|flag qatar country|flag reunion country|flag romania country|flag serbia country|flag russia country|flag rwanda country|flag saudi arabia country|flag solomon islands country|flag seychelles country|flag sudan country|flag sweden country|flag singapore country|flag st helena country|flag slovenia country|flag svalbard jan mayen country|flag slovakia country|flag sierra leone country|flag san marino country|flag senegal country|flag somalia country|flag suriname country|flag south sudan country|flag sao tome principe country|flag el salvador country|flag sint maarten country|flag syria country|flag eswatini country|flag tristan da cunha country|flag turks caicos islands country|flag chad country|flag french southern territories country|flag togo country|flag thailand country|flag tajikistan country|flag tokelau country|flag timor leste country|flag turkmenistan country|flag tunisia country|flag tonga country|flag turkiye country|flag trinidad tobago country|flag tuvalu country|flag taiwan country|flag tanzania country|flag ukraine country|flag uganda country|flag us outlying islands country|flag united nations country|flag united states country|flag uruguay country|flag uzbekistan country|flag vatican city country|flag st vincent grenadines country|flag venezuela country|flag british virgin islands country|flag us virgin islands country|flag vietnam country|flag vanuatu country|flag wallis futuna country|flag samoa country|flag kosovo country|flag yemen country|flag mayotte country|flag south africa country|flag zambia country|flag zimbabwe country|flag england subdivision|flag scotland subdivision|flag wales subdivision'.split('|'),
  },
];
/** The emoji that exist in all skin tones. */
const TONED              = new Set('👋 🤚 🖐️ ✋ 🖖 🫱 🫲 🫳 🫴 🫷 🫸 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 🫵 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦵 🦶 👂 🦻 👃 👶 🧒 👦 👧 🧑 👱 👨 🧔 🧔‍♂️ 🧔‍♀️ 👨‍🦰 👨‍🦱 👨‍🦳 👨‍🦲 👩 👩‍🦰 🧑‍🦰 👩‍🦱 🧑‍🦱 👩‍🦳 🧑‍🦳 👩‍🦲 🧑‍🦲 👱‍♀️ 👱‍♂️ 🧓 👴 👵 🙍 🙍‍♂️ 🙍‍♀️ 🙎 🙎‍♂️ 🙎‍♀️ 🙅 🙅‍♂️ 🙅‍♀️ 🙆 🙆‍♂️ 🙆‍♀️ 💁 💁‍♂️ 💁‍♀️ 🙋 🙋‍♂️ 🙋‍♀️ 🧏 🧏‍♂️ 🧏‍♀️ 🙇 🙇‍♂️ 🙇‍♀️ 🤦 🤦‍♂️ 🤦‍♀️ 🤷 🤷‍♂️ 🤷‍♀️ 🧑‍⚕️ 👨‍⚕️ 👩‍⚕️ 🧑‍🎓 👨‍🎓 👩‍🎓 🧑‍🏫 👨‍🏫 👩‍🏫 🧑‍⚖️ 👨‍⚖️ 👩‍⚖️ 🧑‍🌾 👨‍🌾 👩‍🌾 🧑‍🍳 👨‍🍳 👩‍🍳 🧑‍🔧 👨‍🔧 👩‍🔧 🧑‍🏭 👨‍🏭 👩‍🏭 🧑‍💼 👨‍💼 👩‍💼 🧑‍🔬 👨‍🔬 👩‍🔬 🧑‍💻 👨‍💻 👩‍💻 🧑‍🎤 👨‍🎤 👩‍🎤 🧑‍🎨 👨‍🎨 👩‍🎨 🧑‍✈️ 👨‍✈️ 👩‍✈️ 🧑‍🚀 👨‍🚀 👩‍🚀 🧑‍🚒 👨‍🚒 👩‍🚒 👮 👮‍♂️ 👮‍♀️ 🕵️ 🕵️‍♂️ 🕵️‍♀️ 💂 💂‍♂️ 💂‍♀️ 🥷 👷 👷‍♂️ 👷‍♀️ 🫅 🤴 👸 👳 👳‍♂️ 👳‍♀️ 👲 🧕 🤵 🤵‍♂️ 🤵‍♀️ 👰 👰‍♂️ 👰‍♀️ 🤰 🫃 🫄 🤱 👩‍🍼 👨‍🍼 🧑‍🍼 👼 🎅 🤶 🧑‍🎄 🦸 🦸‍♂️ 🦸‍♀️ 🦹 🦹‍♂️ 🦹‍♀️ 🧙 🧙‍♂️ 🧙‍♀️ 🧚 🧚‍♂️ 🧚‍♀️ 🧛 🧛‍♂️ 🧛‍♀️ 🧜 🧜‍♂️ 🧜‍♀️ 🧝 🧝‍♂️ 🧝‍♀️ 💆 💆‍♂️ 💆‍♀️ 💇 💇‍♂️ 💇‍♀️ 🚶 🚶‍♂️ 🚶‍♀️ 🚶‍➡️ 🚶‍♀️‍➡️ 🚶‍♂️‍➡️ 🧍 🧍‍♂️ 🧍‍♀️ 🧎 🧎‍♂️ 🧎‍♀️ 🧎‍➡️ 🧎‍♀️‍➡️ 🧎‍♂️‍➡️ 🧑‍🦯 🧑‍🦯‍➡️ 👨‍🦯 👨‍🦯‍➡️ 👩‍🦯 👩‍🦯‍➡️ 🧑‍🦼 🧑‍🦼‍➡️ 👨‍🦼 👨‍🦼‍➡️ 👩‍🦼 👩‍🦼‍➡️ 🧑‍🦽 🧑‍🦽‍➡️ 👨‍🦽 👨‍🦽‍➡️ 👩‍🦽 👩‍🦽‍➡️ 🏃 🏃‍♂️ 🏃‍♀️ 🏃‍➡️ 🏃‍♀️‍➡️ 🏃‍♂️‍➡️ 💃 🕺 🕴️ 🧖 🧖‍♂️ 🧖‍♀️ 🧗 🧗‍♂️ 🧗‍♀️ 🏇 🏂 🏌️ 🏌️‍♂️ 🏌️‍♀️ 🏄 🏄‍♂️ 🏄‍♀️ 🚣 🚣‍♂️ 🚣‍♀️ 🏊 🏊‍♂️ 🏊‍♀️ ⛹️ ⛹️‍♂️ ⛹️‍♀️ 🏋️ 🏋️‍♂️ 🏋️‍♀️ 🚴 🚴‍♂️ 🚴‍♀️ 🚵 🚵‍♂️ 🚵‍♀️ 🤸 🤸‍♂️ 🤸‍♀️ 🤽 🤽‍♂️ 🤽‍♀️ 🤾 🤾‍♂️ 🤾‍♀️ 🤹 🤹‍♂️ 🤹‍♀️ 🧘 🧘‍♂️ 🧘‍♀️ 🛀 🛌 👭 👫 👬 💏 💑'.split(' '));
return { EMOJI_GROUPS, TONED };
})();
const part7 = (() => {
/** The mean distance between touches and what they were meant for, in key sizes, and how many touches it is from. */
/** Where a person really touches: the aim over all keys, and what single letters add to it. No text is kept. */
/** A touch and the letter it turned out to mean. */
const NO_AIM      = { x: 0, y: 0, touches: 0 };
/** Touches farther away than this were meant for another key or are accidents. */
const FARTHEST = 0.9;
/** After this many touches older ones slowly lose their weight, so that the model follows a new grip. */
const MEMORY = 200;
/** An aim from this many touches counts half. */
const HALF_TRUST_ALL = 15;
const HALF_TRUST_LETTER = 25;
function noTouches()             {
  return { all: NO_AIM, letters: {} };
}
function moved(aim     , x        , y        )      {
  const touches = Math.min(MEMORY, aim.touches + 1);
  return { x: aim.x + (x - aim.x) / touches, y: aim.y + (y - aim.y) / touches, touches };
}
function trusted(aim     , half        )        {
  const trust = aim.touches / (aim.touches + half);
  return { x: aim.x * trust, y: aim.y * trust };
}
/** Learns from the touches of a finished word. */
function withTouches(model            , touches              )             {
  return touches.reduce((current, { letter, touched, center }) => {
    const [x, y] = [touched.x - center.x, touched.y - center.y];
    if (Math.max(Math.abs(x), Math.abs(y)) > FARTHEST) return current;
    const all = moved(current.all, x, y);
    const own = moved(current.letters[letter] ?? NO_AIM, x - all.x, y - all.y);
    return { all, letters: { ...current.letters, [letter]: own } };
  }, model);
}
/** Moves a touch to where it was meant, first by the common aim and then by that of the letter it is nearest to. */
function meantPoint(model            , touched       , letterAt                          )        {
  const all = trusted(model.all, HALF_TRUST_ALL);
  const point = { x: touched.x - all.x, y: touched.y - all.y };
  const own = trusted(model.letters[letterAt(point)] ?? NO_AIM, HALF_TRUST_LETTER);
  return { x: point.x - own.x, y: point.y - own.y };
}
return { noTouches, withTouches, meantPoint };
})();
const part8 = (() => {
/** The least WCAG contrast of text. */
const READABLE = 4.5;
/** Red, green and blue from 0 to 255. */
function parts(color        )           {
  return [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
}
/** The "#RRGGBB" colour that lies this share of the way from one colour to another. */
function mix(from        , to        , share        )         {
  const goal = parts(to);
  const mixed = parts(from).map((value, i) => Math.round(value + (goal[i] - value) * share));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
function luminance(color        )         {
  const [red, green, blue] = parts(color).map((value) => value / 255)
    .map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
/** The WCAG contrast ratio, from 1 to 21. */
function contrast(a        , b        )         {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
/** Whether two colours have at least this contrast. */
function isApart(a        , b        , least        )          {
  return contrast(a, b) >= least;
}
/** Black or white, whichever is farther from a colour. */
function farEnd(color        )                        {
  return isApart(color, '#000000', contrast(color, '#FFFFFF')) ? '#000000' : '#FFFFFF';
}
return { READABLE, parts, mix, contrast, isApart, farEnd };
})();
const part9 = (() => {
const { contrast, mix, READABLE } = part8;
/** The board is one colour, or "top>bottom". */
const IOS        = { gap: 3, radius: 5, depth: 1 };
const SOFT        = { gap: 3, radius: 9, depth: 0 };
const ROUND        = { gap: 3, radius: 13, depth: 0 };
const PILL        = { gap: 3, radius: 19, depth: 0 };
const TIGHT        = { gap: 1, radius: 4, depth: 0 };
const TILE        = { gap: 2, radius: 7, depth: 0 };
const CRISP        = { gap: 2.5, radius: 3, depth: 0 };
const FLAT        = { gap: 0, radius: 8, depth: 0 };
const WHITE = '#FFFFFF';
const BLACK = '#000000';
function inkOn(color        )         {
  return contrast(WHITE, color) >= READABLE ? WHITE : mix(color, BLACK, 0.86);
}
function quietInk(ink        , board        )         {
  const quiet = mix(ink, board, 0.26);
  return contrast(quiet, board) >= READABLE ? quiet : mix(ink, board, 0.15);
}
function paletteOf(shape       , [board, key, special, agent, ink, extra]       )          {
  const [top, bottom = top] = board.split('>');
  return {
    board: [top, bottom], backdrop: '', shade: 0, band: '', key, special, specialInk: ink, agent, agentInk: agent.length > 0 ? inkOn(agent) : ink,
    pressed: mix(key.length > 0 ? key : top, ink, 0.2), ink, quiet: quietInk(ink, top), edge: '', ...shape, ...extra,
  };
}
function look(title        , shape       , light       , dark       )        {
  return { title, light: paletteOf(shape, light), dark: paletteOf(shape, dark) };
}
function always(title        , shape       , tones       )        {
  return look(title, shape, tones, tones);
}
const NEUTRAL = {
  cupertino: look('Cupertino', IOS,
    ['#D1D4DA', '#FFFFFF', '#ABB0BA', '#0A66D8', '#000000', { edge: '#A9ACB2' }],
    ['#2B2B2D', '#6A6A6D', '#464649', '#0A66D8', '#FFFFFF', { edge: '#1A1A1B', pressed: '#4A4A4D' }]),
  clear: look('Clear', SOFT, ['#E6E8ED', '#FFFFFF', '#FFFFFF', '#0A66D8', '#1C1C1E'], ['#1C1C1E', '#3A3A3C', '#3A3A3C', '#0A66D8', '#FFFFFF']),
  paper: look('Paper', SOFT, ['#FFFFFF', '#F2F2F7', '#E3E3EA', '#1C1C1E', '#1C1C1E'], ['#000000', '#1C1C1E', '#2C2C2E', '#F2F2F7', '#F2F2F7']),
  graphite: look('Graphite', SOFT, ['#C9CACD', '#F4F4F5', '#A3A5AA', '#3A3A3C', '#1C1C1E'], ['#222225', '#48484C', '#343437', '#D1D1D6', '#F5F5F7']),
  tuxedo: look('Tuxedo', SOFT,
    ['#F2F2F4', '#FFFFFF', '#1C1C1E', '#1C1C1E', '#1C1C1E', { specialInk: '#FFFFFF' }],
    ['#111113', '#2A2A2D', '#F2F2F4', '#F2F2F4', '#FFFFFF', { specialInk: '#1C1C1E' }]),
  titanium: look('Titanium', ROUND, ['#D9D6D1', '#F6F4F1', '#BEBAB3', '#5B5751', '#24221F'], ['#26241F', '#4A4741', '#36332E', '#CFC9BF', '#F6F4F0']),
  fog: look('Fog', ROUND, ['#EDEEF0', '#F8F8F9', '#E0E2E5', '#6A6D74', '#3A3C42'], ['#25272B', '#34363B', '#2C2E33', '#A9ADB6', '#D9DBE0']),
  bare: look('Bare', FLAT, ['#FFFFFF', '', '', '', '#1C1C1E', { agentInk: '#0A66D8' }], ['#000000', '', '', '', '#FFFFFF', { agentInk: '#64A8FF' }]),
  hairline: look('Hairline', SOFT,
    ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#1C1C1E', { edge: '#D1D1D6', agentInk: '#1C1C1E' }],
    ['#000000', '#000000', '#000000', '#000000', '#FFFFFF', { edge: '#3A3A3C', agentInk: '#FFFFFF' }]),
  onyx: always('Onyx', SOFT, ['#0A0A0B', '#1E1E20', '#141416', '#2F2F32', '#F2F2F7']),
};
const ACCENT = {
  signalBlue: look('Signal blue', SOFT,
    ['#F2F2F7', '#FFFFFF', '#DCE8FC', '#0A66D8', '#1C1C1E', { specialInk: '#0A58BD' }],
    ['#111215', '#26282D', '#16294A', '#5AA2FF', '#FFFFFF', { specialInk: '#8FC0FF' }]),
  indigo: look('Indigo', SOFT,
    ['#EFEFF6', '#FFFFFF', '#DEDDF8', '#5856D6', '#1C1B2E', { specialInk: '#4340B8' }],
    ['#121218', '#28283A', '#2B2A5C', '#A5A3FF', '#F4F3FF', { specialInk: '#C5C3FF' }]),
  teal: look('Teal', ROUND,
    ['#F0F4F5', '#FFFFFF', '#CFE9ED', '#0B7285', '#11282D', { specialInk: '#0B5C6B' }],
    ['#0F1617', '#223033', '#12393F', '#5BD0E0', '#EFFBFD', { specialInk: '#8BE3EF' }]),
  fern: look('Fern', ROUND,
    ['#F3F5F3', '#FFFFFF', '#D5EBDA', '#1F7A3D', '#152219', { specialInk: '#1A6333' }],
    ['#101411', '#242C26', '#173D23', '#5FD884', '#F0FAF2', { specialInk: '#94E8AD' }]),
  tangerine: look('Tangerine', SOFT,
    ['#F6F4F2', '#FFFFFF', '#E7E3DF', '#C24A00', '#221C17'],
    ['#151311', '#2E2A27', '#211E1B', '#FF9F4A', '#FBF6F1']),
  rose: look('Rose', ROUND,
    ['#F7F3F5', '#FFFFFF', '#F9DCE5', '#C81E54', '#2A161D', { specialInk: '#A8184A' }],
    ['#161214', '#302629', '#4A1A2B', '#FF7FA3', '#FDF2F5', { specialInk: '#FFADC3' }]),
  record: look('Record', IOS,
    ['#E9E9EB', '#FFFFFF', '#D0D0D4', '#D01F16', '#1C1C1E', { edge: '#CFCFD3' }],
    ['#161617', '#343436', '#242426', '#FF6B61', '#FFFFFF', { edge: '#0C0C0D' }]),
  violet: look('Violet', PILL,
    ['#F4F2F8', '#FFFFFF', '#E8DEF6', '#8A35C9', '#22182C', { specialInk: '#722AA8' }],
    ['#141118', '#2B2633', '#3A2350', '#CF93FF', '#F9F4FE', { specialInk: '#DDB3FF' }]),
  highlighter: look('Highlighter', SOFT,
    ['#F4F4F2', '#FFFFFF', '#E4E4DF', '#FFD60A', '#1C1C1A', { agentInk: '#1C1C1A' }],
    ['#121211', '#2B2B29', '#1E1E1C', '#FFD60A', '#FAFAF5', { agentInk: '#1C1C1A' }]),
  blueInk: look('Blue ink', FLAT,
    ['#FBFBFD', '', '', '', '#0A4FB0', { band: '#EEF2FA', agentInk: '#0A4FB0' }],
    ['#0A0D14', '', '', '', '#A9CCFF', { band: '#141A26', agentInk: '#A9CCFF' }]),
};
const TINTS = {
  sky: look('Sky', SOFT, ['#D8E6F3', '#F9FCFF', '#B9D0E6', '#1F5F9E', '#12263A'], ['#16212C', '#2D3F50', '#20303E', '#8FC4F5', '#EDF6FF']),
  blush: look('Blush', ROUND, ['#F3DEE0', '#FFFAFA', '#E4C2C6', '#9A3B4B', '#371A1F'], ['#2A1D1F', '#4A3539', '#382729', '#F2AEB9', '#FFF3F4']),
  sage: look('Sage', SOFT, ['#DCE4D9', '#FAFCF9', '#BFCCBA', '#46613F', '#1E2A1B'], ['#1D231B', '#384235', '#292F27', '#B4CFAA', '#F2F7F0']),
  lilac: look('Lilac', ROUND, ['#E4DFF0', '#FCFBFF', '#CBC2E0', '#5E4A94', '#241B3B'], ['#201C2A', '#3C364D', '#2D283A', '#C3B2F2', '#F6F2FF']),
  butter: look('Butter', SOFT, ['#F5ECCB', '#FFFDF5', '#E6D79E', '#7A5B00', '#332708'], ['#26221A', '#453E2D', '#332E22', '#F0D67A', '#FDF8E8']),
  peach: look('Peach', ROUND, ['#F8E0D2', '#FFFBF8', '#EBC3AC', '#A3451B', '#3B1D10'], ['#2B201B', '#4D3A32', '#392B25', '#FFB78F', '#FFF5EF']),
  ice: look('Ice', CRISP, ['#E3EFF2', '#FBFEFF', '#C6DDE3', '#23667A', '#10292F'], ['#142023', '#2B3E43', '#1E2E32', '#94D6E6', '#EEFAFD']),
  duneSand: look('Dune sand', TILE, ['#E8DFD0', '#FBF8F2', '#D1C3AB', '#6E5630', '#2D2415'], ['#25211A', '#443D31', '#332D24', '#DDC498', '#FAF5EB']),
  pistachio: look('Pistachio', PILL,
    ['#E2EBCF', '#FBFDF5', '#C8D8A8', '#4C6618', '#222C0D'],
    ['#1F2417', '#3A432C', '#2B3220', '#C3DE8B', '#F6FAEC']),
  heather: look('Heather', TILE, ['#DDDCE4', '#F8F8FB', '#BFBDCB', '#524E6B', '#201E2B'], ['#1F1E25', '#3B3A46', '#2C2B35', '#BBB6D6', '#F4F3FA']),
};
const DEEP = {
  midnight: look('Midnight', SOFT,
    ['#E3E7EF', '#FFFFFF', '#1B2A4A', '#1B2A4A', '#131D33', { specialInk: '#FFFFFF' }],
    ['#0B1220', '#1E2A42', '#141E32', '#86B1FF', '#EEF3FF']),
  pine: look('Pine', ROUND,
    ['#E4EAE6', '#FFFFFF', '#1D4236', '#1D4236', '#12291F', { specialInk: '#FFFFFF' }],
    ['#0C1A15', '#1E352C', '#142720', '#8AD6B4', '#ECF8F2']),
  aubergine: look('Aubergine', SOFT,
    ['#EBE4EA', '#FFFFFF', '#4A2245', '#4A2245', '#2C142A', { specialInk: '#FFFFFF' }],
    ['#1A0E19', '#372236', '#271827', '#E5A6DC', '#FCF0FA']),
  espresso: look('Espresso', TILE,
    ['#EAE5E0', '#FFFFFF', '#43302A', '#43302A', '#281C18', { specialInk: '#FFFFFF' }],
    ['#181210', '#352A26', '#251D1A', '#E0B79D', '#FAF3EF']),
  petrol: look('Petrol', SOFT,
    ['#E0E9EC', '#FFFFFF', '#0F4453', '#0F4453', '#0B2A33', { specialInk: '#FFFFFF' }],
    ['#07181D', '#17333B', '#0E252B', '#6FCFE6', '#E9F8FC']),
  bordeaux: look('Bordeaux', ROUND,
    ['#EEE4E5', '#FFFFFF', '#5E1826', '#5E1826', '#330F17', { specialInk: '#FFFFFF' }],
    ['#1B0B0F', '#3B1F26', '#2A141A', '#FF9FAE', '#FEF0F2']),
  storm: look('Storm', CRISP,
    ['#DDE1E5', '#FFFFFF', '#3C4955', '#3C4955', '#1D252C', { specialInk: '#FFFFFF' }],
    ['#181D22', '#323B44', '#242B32', '#A8C4DC', '#F0F5F9']),
  moss: look('Moss', TIGHT,
    ['#E7E8DE', '#FFFFFF', '#40461F', '#40461F', '#262A12', { specialInk: '#FFFFFF' }],
    ['#14160B', '#2C3019', '#1E2111', '#CFD886', '#F8FAEA']),
  deepSea: always('Deep sea', FLAT, ['#0E2A47>#0A1C33', '', '', '', '#FFFFFF', { agentInk: '#8CC8FF' }]),
  blackcurrant: look('Blackcurrant', PILL,
    ['#E6E4EF', '#FFFFFF', '#2E2A5A', '#2E2A5A', '#1A1836', { specialInk: '#FFFFFF' }],
    ['#0F0E1E', '#252341', '#19182E', '#ABA5FF', '#F2F1FF']),
};
const GRADIENTS = {
  dawn: look('Dawn', ROUND,
    ['#FBE6DC>#E3E0F2', '#FFFDFC', '#F0D5D2', '#8A4058', '#33202A'],
    ['#2E2129>#1B1B2B', '#463843', '#352A36', '#F5B5C4', '#FFF4F6']),
  dusk: look('Dusk', ROUND,
    ['#DCE0F2>#F0DDE6', '#FDFCFF', '#CDCCE4', '#4F4A8C', '#23213C'],
    ['#1A1D33>#33202F', '#3B3850', '#2B293F', '#C6BDFF', '#F6F3FF']),
  horizon: look('Horizon', SOFT,
    ['#D5E6F6>#F6F1EA', '#FFFFFF', '#CADAE8', '#1E609B', '#172838'],
    ['#12212F>#262320', '#36414B', '#28323B', '#92C8F6', '#F1F7FC']),
  pearl: look('Pearl', ROUND,
    ['#F7F5F3>#E6E8EC', '#FFFFFF', '#E3E1E0', '#55565C', '#26272B'],
    ['#2C2B2C>#1D1F23', '#454548', '#343437', '#D4D3D6', '#F8F7F6']),
  glacier: look('Glacier', SOFT,
    ['#E6F3F5>#CBDDEA', '#FBFEFF', '#BAD3DF', '#1E6480', '#122A36'],
    ['#15272C>#121C2A', '#2D414C', '#20313B', '#8AD3EA', '#EDF9FD']),
  haze: look('Haze', PILL,
    ['#EEE9F5>#DCE7F3', '#FFFFFF', '#D5D3E8', '#5A559C', '#25243E'],
    ['#24202F>#17212D', '#3B3B4C', '#2C2C3B', '#C0BAF8', '#F5F4FE']),
  sorbet: look('Sorbet', ROUND,
    ['#FCE4E4>#FBEFD8', '#FFFDFB', '#F5D2C8', '#A83E33', '#3B1D19'],
    ['#331F21>#2C2419', '#4C3A37', '#3A2B29', '#FFB0A0', '#FFF5F2']),
  meadow: look('Meadow', SOFT,
    ['#EEF3DD>#D4E8DF', '#FCFEFA', '#C9DDC6', '#2F6647', '#182A20'],
    ['#23281B>#13231E', '#36443A', '#26332C', '#9ADDB7', '#F0FAF4']),
  tide: always('Tide', FLAT, ['#155E75>#1E3A6E', '', '', '', '#FFFFFF', { agentInk: '#A5EDFA' }]),
  ember: always('Ember', FLAT, ['#3A2230>#1C1620', '', '', '', '#FFFFFF', { agentInk: '#FFB59A' }]),
};
const GALLERY                             = { ...NEUTRAL, ...ACCENT, ...TINTS, ...DEEP, ...GRADIENTS };
/** Names a group in the code; the texts have its title. */
const GALLERY_GROUPS                                                      = [
  { title: 'Neutral', names: Object.keys(NEUTRAL)                  },
  { title: 'Accent', names: Object.keys(ACCENT)                  },
  { title: 'Tints', names: Object.keys(TINTS)                  },
  { title: 'Deep', names: Object.keys(DEEP)                  },
  { title: 'Gradients', names: Object.keys(GRADIENTS)                  },
];
return { SOFT, ROUND, PILL, CRISP, GALLERY, GALLERY_GROUPS };
})();
const part10 = (() => {
const { CRISP, GALLERY, GALLERY_GROUPS, PILL, ROUND, SOFT } = part9;
const { contrast, farEnd, isApart, mix, READABLE } = part8;
/** A picture behind the keys; "photo" is the user's own. */
/** The shape of the keys: the theme's own, letters without key shapes, or one of the others in the theme's colours. */
const SCHEME_NAMES           = ['auto', 'light', 'dark'];
const KEY_LAYOUTS              = ['theme', 'flat', 'square', 'soft', 'round', 'pill'];
/** The colours and shapes of one look; an empty colour is not drawn. */
const PLAIN = { backdrop: ''            , shade: 0 };
const FLAT_SHAPE = { ...PLAIN, key: '', special: '', agent: '', edge: '', gap: 0, radius: 8, depth: 0 };
const KEY_SHAPE = { ...PLAIN, band: '', gap: 3, radius: 6, depth: 1 };
const FLAT_LIGHT          = {
  ...FLAT_SHAPE, board: ['#F6F7F9', '#F6F7F9'], band: '#E4E7EC', agentInk: '#15181E', pressed: '#BFC7D4',
  ink: '#15181E', specialInk: '#15181E', quiet: '#565E6C',
};
const FLAT_DARK          = {
  ...FLAT_SHAPE, board: ['#17191D', '#17191D'], band: '#24272D', agentInk: '#F2F4F7', pressed: '#4A515E',
  ink: '#F2F4F7', specialInk: '#F2F4F7', quiet: '#A3ABB9',
};
const KEYS_LIGHT          = {
  ...KEY_SHAPE, board: ['#D3D7DE', '#D3D7DE'], key: '#FFFFFF', special: '#AEB5C1', agent: '#1C5FD6', agentInk: '#FFFFFF',
  pressed: '#8F99A9', ink: '#111318', specialInk: '#111318', quiet: '#474E5B', edge: '#8D94A0',
};
const KEYS_DARK          = {
  ...KEY_SHAPE, board: ['#202226', '#202226'], key: '#4B4F57', special: '#33363C', agent: '#1C5FD6', agentInk: '#FFFFFF',
  pressed: '#6A717D', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#B9BFCA', edge: '#0F1012',
};
const GLASS_LIGHT          = {
  ...PLAIN, board: ['#EEF2F7', '#DCE3EC'], band: '', key: '#FAFCFE', special: '#E6ECF3', agent: '#0A66D8', agentInk: '#FFFFFF',
  pressed: '#BCC9DA', ink: '#12161C', specialInk: '#12161C', quiet: '#4C5766', edge: '#FFFFFF', gap: 3, radius: 12, depth: 0,
};
const GLASS_DARK          = {
  ...PLAIN, board: ['#2A2F37', '#1B1F25'], band: '', key: '#434A55', special: '#353B45', agent: '#0A66D8', agentInk: '#FFFFFF',
  pressed: '#6B7687', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#B7C0CD', edge: '#59626F', gap: 3, radius: 12, depth: 0,
};
const BLACK          = {
  ...FLAT_SHAPE, board: ['#000000', '#000000'], band: '', agentInk: '#7FB2FF', pressed: '#3A3F48', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#A7AEBA',
};
const CONTRAST_LIGHT          = {
  ...PLAIN, board: ['#FFFFFF', '#FFFFFF'], band: '', key: '#FFFFFF', special: '#FFE45C', agent: '#000000', agentInk: '#FFFFFF',
  pressed: '#FFC400', ink: '#000000', specialInk: '#000000', quiet: '#000000', edge: '#000000', gap: 2, radius: 4, depth: 1,
};
const CONTRAST_DARK          = {
  ...PLAIN, board: ['#000000', '#000000'], band: '', key: '#000000', special: '#4A3F00', agent: '#FFE45C', agentInk: '#000000',
  pressed: '#8A6D00', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#FFFFFF', edge: '#FFFFFF', gap: 2, radius: 4, depth: 1,
};
const MECHANICAL_LIGHT          = {
  ...PLAIN, board: ['#B9BDC4', '#A9AEB6'], band: '', key: '#F2F0EA', special: '#D6D3CA', agent: '#C8501E', agentInk: '#FFFFFF',
  pressed: '#CFCBC0', ink: '#24262B', specialInk: '#24262B', quiet: '#2F333A', edge: '#8A877E', gap: 2, radius: 5, depth: 5,
};
const MECHANICAL_DARK          = {
  ...PLAIN, board: ['#1A1C20', '#121317'], band: '', key: '#3A3D44', special: '#2A2D33', agent: '#B8481A', agentInk: '#FFFFFF',
  pressed: '#555A64', ink: '#F4F2EC', specialInk: '#F4F2EC', quiet: '#B5BAC4', edge: '#0A0B0D', gap: 2, radius: 5, depth: 5,
};
const SUNSET          = {
  ...FLAT_SHAPE, board: ['#5B2A6E', '#A23B4E'], band: '', agentInk: '#FFE3B8', pressed: '#7D3560', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#F3DDE6',
};
const MINT_LIGHT          = {
  ...KEY_SHAPE, board: ['#CFE9DF', '#CFE9DF'], key: '#F5FCF9', special: '#A9D3C3', agent: '#136B50', agentInk: '#FFFFFF',
  pressed: '#8CC0AD', ink: '#0E2B22', specialInk: '#0E2B22', quiet: '#2B5143', edge: '#A0C9B9', depth: 0, radius: 10,
};
const MINT_DARK          = {
  ...KEY_SHAPE, board: ['#12241E', '#12241E'], key: '#28473C', special: '#1C352C', agent: '#8FD9BE', agentInk: '#0E2B22',
  pressed: '#437262', ink: '#EAF8F2', specialInk: '#EAF8F2', quiet: '#A4CDBD', edge: '#12241E', depth: 0, radius: 10,
};
/** White letters straight on a colour gradient. */
function gradient(top        , bottom        , pressed        , agentInk        )          {
  return {
    ...FLAT_SHAPE, board: [top, bottom], band: '', agentInk, pressed, ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#F1F3F8',
  };
}
const LAGOON = gradient('#0C6B68', '#4A3A8C', '#2C5178', '#B8F5E2');
const NAVY = gradient('#14264D', '#14264D', '#3A5288', '#9CC2FF');
const SLATE = gradient('#3E4853', '#3E4853', '#5F6C7A', '#A9D3FF');
const PHOTO          = { ...gradient('#30343B', '#30343B', '#5A616D', '#FFFFFF'), backdrop: 'photo', shade: 0.6 };
const MOUNTAINS          = { ...gradient('#23415E', '#16302F', '#4A6C86', '#BFE6FF'), backdrop: 'mountains' };
const DUNES          = { ...gradient('#6B3B4A', '#5E3A22', '#8A5648', '#FFE2B5'), backdrop: 'dunes' };
const CORAL          = {
  ...KEY_SHAPE, board: ['#F7B5A6', '#F7B5A6'], key: '#FFF5F2', special: '#EE9A88', agent: '#A3321C', agentInk: '#FFFFFF',
  pressed: '#E58C79', ink: '#3A120A', specialInk: '#3A120A', quiet: '#5C2417', edge: '#DE8B79', depth: 0, radius: 10,
};
const COBALT          = {
  ...KEY_SHAPE, board: ['#000000', '#000000'], key: '#565656', special: '#1F1F1F', agent: '#1F1F1F', agentInk: '#35C3FF',
  pressed: '#0B6C96', ink: '#FFFFFF', specialInk: '#35C3FF', quiet: '#C4C4C4', edge: '#2B2B2B', gap: 1, radius: 3,
};
const CHALKBOARD          = {
  ...FLAT_SHAPE, board: ['#4A4C4E', '#232526'], band: '', agentInk: '#9ADBE0', pressed: '#4E5D5F', ink: '#CDEBEC',
  specialInk: '#9ADBE0', quiet: '#C6DADB',
};
const SNOW          = {
  ...KEY_SHAPE, board: ['#1B2A49', '#0C4AA8'], key: '#2C4A7E', special: '#1F3A6B', agent: '#1F3A6B', agentInk: '#FFFFFF',
  pressed: '#4C6DA6', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#DCE6F7', edge: '#3B5C94', depth: 0, radius: 2, gap: 2,
};
const HUE_STEP = 30;
/** A "#RRGGBB" colour from hue in degrees and saturation and lightness from 0 to 1. */
function hsl(hue        , saturation        , lightness        )         {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const part = (offset        )         => {
    const at = (offset + hue / 30) % 12;
    const value = lightness - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0').toUpperCase();
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}
/** A whole look from one colour. */
function paletteFromHue(hue        , isDark         )          {
  const tone = (saturation        , lightness        )         => hsl(hue, saturation, lightness);
  const [board, key, special, pressed] = isDark
    ? [tone(0.35, 0.1), tone(0.3, 0.2), tone(0.35, 0.15), tone(0.3, 0.3)]
    : [tone(0.45, 0.85), tone(0.6, 0.97), tone(0.35, 0.75), tone(0.35, 0.67)];
  const ink = isDark ? tone(0.4, 0.95) : tone(0.5, 0.1);
  return {
    ...KEY_SHAPE, board: [board, board], key, special, agent: isDark ? tone(0.6, 0.8) : tone(0.7, 0.22),
    agentInk: isDark ? tone(0.5, 0.1) : '#FFFFFF', pressed, ink, specialInk: ink, quiet: isDark ? tone(0.25, 0.78) : tone(0.4, 0.22),
    edge: special, depth: 0, radius: 10,
  };
}
function same(title        , palette         )        {
  return { title, light: palette, dark: palette };
}
const CLASSICS                             = {
  lagoon: same('Lagoon', LAGOON),
  sunset: same('Sunset', SUNSET),
  flat: { title: 'Flat', light: FLAT_LIGHT, dark: FLAT_DARK },
  keys: { title: 'Keys', light: KEYS_LIGHT, dark: KEYS_DARK },
  glass: { title: 'Glass', light: GLASS_LIGHT, dark: GLASS_DARK },
  black: same('Black', BLACK),
  contrast: { title: 'Contrast', light: CONTRAST_LIGHT, dark: CONTRAST_DARK },
  mechanical: { title: 'Mechanical', light: MECHANICAL_LIGHT, dark: MECHANICAL_DARK },
  cobalt: same('Cobalt', COBALT),
  chalkboard: same('Chalkboard', CHALKBOARD),
  snow: same('Snow', SNOW),
  slate: same('Slate', SLATE),
  coral: same('Coral', CORAL),
  navy: same('Navy', NAVY),
  mint: { title: 'Mint', light: MINT_LIGHT, dark: MINT_DARK },
  mountains: same('Mountains', MOUNTAINS),
  dunes: same('Dunes', DUNES),
  color: { title: 'My colour', light: paletteFromHue(0, false), dark: paletteFromHue(0, true) },
  photo: same('My photo', PHOTO),
};
const THEMES                           = { ...CLASSICS, ...GALLERY };
const THEME_NAMES = Object.keys(THEMES)               ;
/** What the theme picker shows at once. */
const THEME_GROUPS               = [...GALLERY_GROUPS, { title: 'Classic', names: Object.keys(CLASSICS)                  }];
/** The place of the group with this theme in THEME_GROUPS. */
function groupOf(theme           )         {
  const group = THEME_GROUPS.findIndex(({ names }) => names.includes(theme));
  if (group < 0) throw new Error(`${theme} is in no group`);
  return group;
}
/** The English name of a theme; the texts have what the user reads. */
function themeLabel(name           )         {
  return THEMES[name].title;
}
/** What decides the colours: the stored choice and the system's light or dark mode. */
const LAYOUT_SHAPES                                                      = { square: CRISP, soft: SOFT, round: ROUND, pill: PILL };
/** How much of the accent colour the strip behind the middle row gets. */
const STRIP_TINT = 0.07;
/** How far keys move from the board, away from the letters or, where the board is too light or dark for that, towards them. */
const KEY_LIFT = 0.24;
const KEY_TINT = 0.08;
/** The least contrast between a key and the board. */
const VISIBLE = 1.1;
const PRESSED_TINT = 0.2;
/** The two ends of the board; first the one that is closer to the colour of the letters. */
function byInk({ board, ink }         )           {
  return [...board].sort((a, b) => contrast(a, ink) - contrast(b, ink));
}
/** Letters straight on the board; colours that were made for a key stay where they are readable without it. */
function withoutKeys(palette         )          {
  const { board, ink, specialInk, agent, agentInk } = palette;
  const band = board[0] === board[1] ? mix(board[0], agent, STRIP_TINT) : '';
  const isReadable = (color        )          => [...board, band].every((under) => under.length === 0 || contrast(color, under) >= READABLE);
  const firstReadable = (...colors          )         => colors.find(isReadable) ?? ink;
  return { ...palette, ...FLAT_SHAPE, band, pressed: mix(byInk(palette)[0], ink, PRESSED_TINT), specialInk: firstReadable(specialInk), agentInk: firstReadable(agent, agentInk) };
}
/** Keys for a theme that has none, darker or lighter than the whole gradient so that they show in each row. */
function withKeys(palette         )          {
  const { ink } = palette;
  const [nearInk, farFromInk] = byInk(palette);
  const lifted = mix(farFromInk, farEnd(ink), KEY_LIFT);
  const key = contrast(lifted, farFromInk) >= VISIBLE ? lifted : mix(nearInk, ink, KEY_TINT);
  return { ...palette, band: '', key, special: key, agent: key };
}
function shaped(palette         , layout           )          {
  const isFlat = palette.key.length === 0;
  switch (layout) {
    case 'theme':
      return palette;
    case 'flat':
      return isFlat ? palette : withoutKeys(palette);
    default:
      return { ...(isFlat ? withKeys(palette) : palette), ...LAYOUT_SHAPES[layout] };
  }
}
function ownPalette({ theme, scheme, hue }      , isSystemDark         )          {
  const isDark = scheme === 'auto' ? isSystemDark : scheme === 'dark';
  if (theme === 'color') return paletteFromHue(hue, isDark);
  return isDark ? THEMES[theme].dark : THEMES[theme].light;
}
function paletteFor(look      , isSystemDark         )          {
  return shaped(ownPalette(look, isSystemDark), look.keyLayout);
}
/** The colours of a word in the bar, and of the part that a moving finger has filled. */
const LEAST_SPOT = 1.5;
const LEAST_FILL = 1.15;
const FILL_SHARES = [0.28, 0.6, 1];
const WRITTEN_TINT = 0.12;
/** The filled part moves away from the letters, or towards them where there is no room. */
function spotOf(color        , ink        )       {
  const away = FILL_SHARES.map((share) => mix(color, farEnd(ink), share)).find((candidate) => isApart(candidate, color, LEAST_FILL));
  return { color, ink, fill: away === undefined ? mix(color, ink, WRITTEN_TINT) : away };
}
/** next: the word that a swipe to the right writes, in the accent colour of the theme; written: the chosen word once it is in the text. */
function barColors({ board, ink, quiet, agent, agentInk }         )                                               {
  const shows = (color        )          => board.every((back) => isApart(color, back, LEAST_SPOT));
  const [color, letters] = agent === '' ? [agentInk, board[0]] : shows(agent) ? [agent, agentInk] : [agentInk, agent];
  return { quiet, next: spotOf(color, letters), written: spotOf(mix(board[0], ink, WRITTEN_TINT), ink) };
}
/** The colours of the pages that stand above the keys. */
const CARD_LIFT = 0.09;
const CHIP_TINT = 0.06;
/** Takes the first colour that is readable on all of these. */
function readableOn(backs          , ...colors          )         {
  const found = colors.find((color) => backs.every((back) => isApart(color, back, READABLE)));
  if (found === undefined) throw new Error(`none of ${colors.join(' ')} is readable on ${backs.join(' and ')}`);
  return found;
}
function sheetOf({ board: [ground], ink, quiet, agent, agentInk, specialInk }         )        {
  const isDark = farEnd(ink) === '#000000';
  const card = isDark ? mix(ground, '#FFFFFF', CARD_LIFT) : '#FFFFFF';
  const backs = [ground, card];
  const accent = readableOn(backs, ...[agent, agentInk, specialInk].filter((color) => color !== ''), ink);
  return {
    isDark, ground, card, ink, quiet: readableOn(backs, quiet, ink), chip: mix(card, ink, CHIP_TINT), accent, onAccent: readableOn([accent], card, ground, '#FFFFFF', '#000000'),
  };
}
return { SCHEME_NAMES, KEY_LAYOUTS, HUE_STEP, paletteFromHue, THEME_NAMES, THEME_GROUPS, groupOf, themeLabel, paletteFor, barColors, sheetOf };
})();
const part11 = (() => {
const { chosenLanguages, LANGUAGE_CODES, LANGUAGES, USUAL_LETTERS } = part1;
const { arrangementsOf } = part5;
const { NORMAL_FEEL } = part0;
const { TONED } = part6;
const { noTouches } = part7;
const { ICON_SETS } = part4;
const { KEY_LAYOUTS, SCHEME_NAMES, THEME_NAMES } = part10;
const EDIT_ACTIONS               = ['selectAll', 'cut', 'copy', 'paste'];
/** What the bar above the keys shows. */
const BAR_NAMES        = ['suggestions', 'shortcuts', 'off'];
const SPLIT_NAMES          = ['auto', 'on', 'off'];
const HAND_NAMES         = ['left', 'both', 'right'];
const VIBRATION_NAMES              = ['off', 'light', 'medium', 'strong'];
/** What the action button does. */
const ACTION_NAMES               = ['agent', 'enter', 'emoji', 'symbols', 'undo', 'language', 'clipboard', 'dictionary', 'settings', 'hide'];
/** The words of one day, named as in "2026-12-28". */
/** What the statistics count; no text is kept. */
function isSameScreen(a        , b        )          {
  return a.width === b.width && a.height === b.height && a.halfFolded === b.halfFolded;
}
const EMOJIS = '😂 ❤️ 😊 👍 🙏 😍 😭 🎉 🔥 😅 👏 💪 🤔 😘 🙌 👋 ✨ 😎 🥰 👌 🙈 ☕ 🚀 ✅'.split(' ');
const TONES = ['', '🏻', '🏼', '🏽', '🏾', '🏿'];
const MOST_RECENT_EMOJI = 32;
const MOST_DAYS = 30;
const LIFT_STEP = 24;
/** Screens from this width in vp have room for two halves and more columns. */
const WIDE = 600;
/** The height of the bar above the keys, which is lower where it is turned off or the screen has little room. */
const STRIP_HEIGHT = 48;
const LOW_STRIP_HEIGHT = 30;
const SHORT_SCREEN = 480;
/** The letters may cover this much of a low screen, such as a phone on its side or a small cover screen. */
const TALLEST_LETTERS = 0.55;
/** HarmonyOS allows a keyboard this much of the screen height. */
const TALLEST_PANEL = 0.7;
/** Space below the keys for the system's navigation bar, in vp. */
const NAVIGATION_SPACE = 28;
const SIZES                                    = [
  { name: 'tiny', scale: 0.8 }, { name: 'small', scale: 0.9 }, { name: 'normal', scale: 1 }, { name: 'large', scale: 1.12 }, { name: 'huge', scale: 1.25 },
];
const SWIPE_LENGTHS = [
  { name: 'normal', distance: NORMAL_FEEL.swipeDistance }, { name: 'long', distance: 36 }, { name: 'very long', distance: 44 },
];
const HOLD_TIMES = [
  { name: 'short', time: 220 }, { name: 'normal', time: NORMAL_FEEL.holdMilliseconds }, { name: 'long', time: 480 },
];
const DELETE_SPEEDS = [
  { name: 'slow', firstPause: 400, shortestPause: 400 },
  { name: 'normal', firstPause: NORMAL_FEEL.firstPause, shortestPause: NORMAL_FEEL.shortestPause },
  { name: 'fast', firstPause: 240, shortestPause: 70 },
];
const SIZE_NAMES           = SIZES.map(({ name }) => name);
const SWIPE_NAMES           = SWIPE_LENGTHS.map(({ name }) => name);
const HOLD_NAMES           = HOLD_TIMES.map(({ name }) => name);
const DELETE_NAMES           = DELETE_SPEEDS.map(({ name }) => name);
const LIFT_NAMES = ['low', 'middle', 'high'];
const LETTER_ROWS = 3;
const SPLIT_KEY_WIDTH = 62;
function defaultSettings()           {
  return {
    theme: 'teal',
    keyLayout: 'theme',
    icons: 'line',
    scheme: 'auto',
    hue: 180,
    photo: '',
    corrects: true,
    capitalizes: true,
    learnsWords: true,
    readsPrevious: true,
    suggestsNext: false,
    swipeReach: 0,
    holdTime: 1,
    deleteSpeed: 1,
    clips: [],
    letters: USUAL_LETTERS,
    language: 'en',
    hasChosenLanguage: false,
    hasSwiped: false,
    bottomRow: true,
    barAction: true,
    action: 'enter',
    sound: true,
    vibration: 'light',
    numberRow: false,
    periodKey: false,
    holdsShortcut: false,
    split: 'auto',
    hand: 'both',
    bar: 'suggestions',
    touchZones: true,
    learnsTouch: true,
    touch: noTouches(),
    size: 2,
    highlightsRow: true,
    popUps: true,
    skinTone: 0,
    lift: 0,
    shortcuts: {
      a: { kind: 'action', action: 'selectAll' },
      x: { kind: 'action', action: 'cut' },
      c: { kind: 'action', action: 'copy' },
      v: { kind: 'action', action: 'paste' },
      z: { kind: 'undo' },
      l: { kind: 'text', text: '😂' },
      h: { kind: 'text', text: '❤️' },
    },
    emojis: EMOJIS,
    counts: { letters: 0, words: 0, corrected: 0, deletedWords: 0, shortcuts: 0, emoji: 0 },
    days: [],
    ownPairs: [],
    ownUses: [],
    pinsPhrases: false,
    phrases: [],
    sentences: [],
  };
}
function isKnown(shortcut          )          {
  return shortcut.kind === 'action' ? EDIT_ACTIONS.includes(shortcut.action) : ['undo', 'text'].includes(shortcut.kind);
}
function known   (value   , values     , usual   )    {
  return values.includes(value) ? value : usual;
}
function knownIndex(index        , names          , usual        )         {
  return known(index, names.map((_, i) => i), usual);
}
/** A language keeps its place with its usual letters when its arrangement is unknown. */
function knownLetters(letters         )          {
  const read          = {};
  for (const code of LANGUAGE_CODES) {
    const stored = letters[code];
    if (stored !== undefined) read[code] = known(stored, arrangementsOf(code), LANGUAGES[code].letters);
  }
  return chosenLanguages(read).length > 0 ? read : USUAL_LETTERS;
}
/** Reads stored settings, also of a later version: missing and unknown choices get their defaults. A record without hasSwiped has the agent only because it was the default. */
function parseSettings(stored        )           {
  if (stored.length === 0) return defaultSettings();
  const usual = defaultSettings();
  const read = JSON.parse(stored)                            ;
  if (read === null) return usual;
  const settings           = { ...usual, hasChosenLanguage: true, hasSwiped: true, ...read };
  const shortcuts = Object.entries(settings.shortcuts).filter(([, shortcut]) => isKnown(shortcut));
  return withChosenLanguage({
    ...settings,
    theme: known(settings.theme, THEME_NAMES, usual.theme),
    keyLayout: known(settings.keyLayout, KEY_LAYOUTS, 'theme'),
    icons: known(settings.icons, ICON_SETS, usual.icons),
    scheme: known(settings.scheme, SCHEME_NAMES, usual.scheme),
    split: known(settings.split, SPLIT_NAMES, usual.split),
    hand: known(settings.hand, HAND_NAMES, usual.hand),
    bar: known(settings.bar, BAR_NAMES, usual.bar),
    lift: knownIndex(settings.lift, LIFT_NAMES, usual.lift),
    action: known(settings.action, ACTION_NAMES.filter((name) => name !== 'agent' || read.hasSwiped !== undefined), usual.action),
    vibration: known(settings.vibration, VIBRATION_NAMES, usual.vibration),
    skinTone: knownIndex(settings.skinTone, TONES, usual.skinTone),
    size: knownIndex(settings.size, SIZE_NAMES, usual.size),
    swipeReach: knownIndex(settings.swipeReach, SWIPE_NAMES, usual.swipeReach),
    holdTime: knownIndex(settings.holdTime, HOLD_NAMES, usual.holdTime),
    deleteSpeed: knownIndex(settings.deleteSpeed, DELETE_NAMES, usual.deleteSpeed),
    letters: knownLetters(settings.letters),
    shortcuts: Object.fromEntries(shortcuts),
  });
}
/** The settings after the user chose the first language, which is on beside English. */
function startedIn(settings          , language          )           {
  const letters = { [language]: LANGUAGES[language].letters, ...settings.letters };
  return { ...settings, hasChosenLanguage: true, language, letters };
}
/** A language that is unknown or turned off gives way to the first one that is on. */
function withChosenLanguage(settings          )           {
  const chosen = chosenLanguages(settings.letters);
  return chosen.includes(settings.language) ? settings : { ...settings, language: chosen[0] };
}
function toned(emoji        , skinTone        )         {
  if (skinTone === 0 || !TONED.has(emoji)) return emoji;
  const [first, ...rest] = [...emoji];
  // A tone takes the place of the mark that asks for a coloured picture.
  return first + TONES[skinTone] + rest.join('').replace(/^\uFE0F/, '');
}
function withRecentEmoji(settings          , emoji        )           {
  return { ...settings, emojis: [emoji, ...settings.emojis.filter((other) => other !== emoji)].slice(0, MOST_RECENT_EMOJI) };
}
function two(value        )         {
  return String(value).padStart(2, '0');
}
function dayName(date      )         {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
/** The days among the last 30 calendar days, with today as the last one. */
function recentDays(days       , now      )        {
  const first = dayName(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (MOST_DAYS - 1)));
  return days.filter(({ day }) => day >= first);
}
/** Counts a word for its day; a clock that was wrong can give later days, so the list also has a longest length. */
function withWord(days       , now      )        {
  const day = dayName(now);
  const recent = recentDays(days, now);
  if (recent.some((known) => known.day === day)) return recent.map((known) => (known.day === day ? { day, words: known.words + 1 } : known));
  return [...recent, { day, words: 1 }].slice(-MOST_DAYS);
}
function isSplit(split       , screen        )          {
  if (split !== 'auto') return split === 'on';
  const standsOnTable = screen.halfFolded && screen.height > screen.width;
  return screen.width >= WIDE && !standsOnTable;
}
/** The rows of the letter board, which all other boards share the height of. */
function letterRows({ bottomRow, numberRow }       )         {
  return LETTER_ROWS + (bottomRow ? 1 : 0) + (numberRow ? 1 : 0);
}
function stripHeight({ bar }          , { height }        )         {
  return bar === 'off' || height < SHORT_SCREEN ? LOW_STRIP_HEIGHT : STRIP_HEIGHT;
}
/** Chooses split and row height for the screen: unfolded, folded, half folded or landscape. */
function panelShape(settings          , screen        )             {
  const columns = isSplit(settings.split, screen) ? Math.round(screen.width / SPLIT_KEY_WIDTH) : 0;
  const { bottomRow, numberRow, periodKey, letters } = settings;
  const shape = { columns, bottomRow, numberRow, periodKey, letters };
  const rows = letterRows(shape);
  const room = Math.floor((screen.height * TALLEST_LETTERS - stripHeight(settings, screen)) / rows);
  return { ...shape, rowHeight: Math.min((screen.halfFolded ? 64 : 52) * SIZES[settings.size].scale, room) };
}
/** The row height of the largest key height that the user can choose on this screen. */
function tallestRow(settings          , screen        )         {
  return Math.max(...SIZES.map((_, size) => panelShape({ ...settings, size }, screen).rowHeight));
}
/** The free space under the keys: what the user chose, as far as the screen has room above the board. */
function liftHeight(settings          , screen        , boardHeight        )         {
  const room = screen.height * TALLEST_PANEL - NAVIGATION_SPACE - stripHeight(settings, screen) - boardHeight;
  return Math.max(0, Math.min(settings.lift * LIFT_STEP, Math.floor(room)));
}
function feelOf({ swipeReach, holdTime, deleteSpeed }          )       {
  const { firstPause, shortestPause } = DELETE_SPEEDS[deleteSpeed];
  return { swipeDistance: SWIPE_LENGTHS[swipeReach].distance, holdMilliseconds: HOLD_TIMES[holdTime].time, firstPause, shortestPause };
}
const MOST_CLIPS = 7;
const LONGEST_CLIP = 500;
/** Puts a pasted text first; the oldest one leaves a full list. */
function withClip(settings          , text        )           {
  if (text.trim().length === 0 || text.length > LONGEST_CLIP) return settings;
  return { ...settings, clips: [text, ...settings.clips.filter((clip) => clip !== text)].slice(0, MOST_CLIPS) };
}
return { BAR_NAMES, SPLIT_NAMES, HAND_NAMES, VIBRATION_NAMES, ACTION_NAMES, isSameScreen, TONES, WIDE, TALLEST_PANEL, NAVIGATION_SPACE, SIZE_NAMES, SWIPE_NAMES, HOLD_NAMES, DELETE_NAMES, LIFT_NAMES, defaultSettings, parseSettings, startedIn, withChosenLanguage, toned, withRecentEmoji, dayName, recentDays, withWord, letterRows, stripHeight, panelShape, tallestRow, liftHeight, feelOf, withClip };
})();
const part12 = (() => {
const { shifted } = part2;
const { graphemes } = part3;
const { actionIcon, EMOJI_ICONS, iconIn } = part4;
const { LANGUAGES } = part1;
const { ACTION_NAMES } = part11;
const { parts } = part8;
/** How one key looks; an empty colour is not drawn. */
/** The settings that labels and colours depend on; the others can change without a new face. */
/** What the labels and colours of the keys depend on. */
const SHORTCUT_LABEL_LENGTH = 4;
const CLIP_LABEL_LENGTH = 20;
const SPECIAL            = ['shift', 'page', 'back', 'layer', 'emojiGroup', 'search'];
/** The keys whose names say nothing about a text. */
const CONTROLS                      = ['shift', 'page', 'back', 'layer', 'space', 'action', 'setting', 'paste', 'emojiGroup', 'search'];
const PANEL_KINDS            = ['setting', 'clip', 'paste', 'character'];
/** How much of the letter colour fills a box in themes without key shapes. */
const BOX_FILL = 0.1;
/** What a screen reader says about a key or a place of the bar; a private field leaves only the controls. */
function nameOf(label        , kind                 , isPrivate         )         {
  return isPrivate && !CONTROLS.includes(kind) ? '' : label;
}
/** A text on one line, cut after so many characters. */
function shorten(text        , length        )         {
  const letters = graphemes(text.replace(/\s+/g, ' '));
  return letters.length > length ? `${letters.slice(0, length - 1).join('')}…` : letters.join('');
}
function shortcutLabel(shortcut                      , { keys }       )         {
  switch (shortcut?.kind) {
    case 'action':
      return shortcut.action === 'selectAll' ? keys.all : keys[shortcut.action];
    case 'undo':
      return keys.undo;
    case 'text':
      return shorten(shortcut.text, SHORTCUT_LABEL_LENGTH);
    default:
      return '·';
  }
}
function letterLabel(letter        , scene       )         {
  if (scene.showsShortcuts) return shortcutLabel(scene.settings.shortcuts[letter], scene.texts);
  const name = scene.hasLetters ? LANGUAGES[scene.language].keyNames[letter] : undefined;
  if (name !== undefined && !scene.isUpper) return name;
  return scene.hasLetters && scene.isUpper ? shifted(letter, scene.language) : letter;
}
/** The action button leads from the symbols to the letters, which has no picture. */
function leadsBack({ settings, hasLetters }       )          {
  return settings.action === 'symbols' && !hasLetters;
}
/** The labels that differ from the key's own. */
const LABELS                                                               = {
  letter: (key, scene) => letterLabel(key.label, scene),
  extra: (key, scene) => LANGUAGES[scene.language].keyNames[key.label] ?? (scene.isUpper ? shifted(key.label, scene.language) : key.label),
  space: (_key, scene) => LANGUAGES[scene.language].name,
  action: (_key, scene) => (leadsBack(scene) ? 'ABC' : scene.texts.settings.action.options[ACTION_NAMES.indexOf(scene.settings.action)]),
  back: (_key, { texts }) => texts.labels.remove,
  emojiGroup: (key, { texts }) => texts.labels.emojiGroups[Number(key.label)],
  search: (_key, { texts }) => texts.labels.search,
  character: (key) => shorten(key.label, CLIP_LABEL_LENGTH),
  clip: (key) => shorten(key.label, CLIP_LABEL_LENGTH),
  paste: (_key, { texts }) => texts.keys.pasteButton,
  setting: (_key, { texts }) => texts.keys.done,
};
function shiftIcon(scene       )                                                      {
  if (!scene.isCorrecting) return 'shift_exact';
  if (scene.isLocked) return 'shift_lock';
  return scene.isUpper ? 'shift_on' : 'shift';
}
const ICONS                                                                  = {
  shift: (scene) => iconIn(scene.settings.icons, shiftIcon(scene)),
  back: ({ settings }) => iconIn(settings.icons, 'backspace'),
  action: (scene) => (leadsBack(scene) ? '' : actionIcon(scene.settings.action, scene.settings.icons)),
  emojiGroup: (_scene, key) => EMOJI_ICONS[Number(key.label)],
  search: () => 'search',
};
/** Words on a letter key, such as "paste", must fit its width. */
function sizeOf(kind         , label        )         {
  switch (kind) {
    case 'action':
      return label.length > 2 ? 14 : 20;
    case 'letter':
      return label.length > 2 ? 12 : 22;
    case 'period':
    case 'extra':
      return 22;
    default:
      return kind === 'setting' ? 13 : 15;
  }
}
/** A see-through form of a "#RRGGBB" colour that both the browser and ArkUI read. */
function faint(color        )         {
  const [red, green, blue] = parts(color);
  return `rgba(${red}, ${green}, ${blue}, ${BOX_FILL})`;
}
function colorsOf({ kind, label }     , palette         , { emojiGroup }       )                                 {
  if (kind === 'emojiGroup' && Number(label) === emojiGroup) return { ink: palette.ink, color: palette.pressed };
  if (kind === 'action') return { ink: palette.agentInk, color: palette.agent };
  if (SPECIAL.includes(kind)) return { ink: palette.specialInk, color: palette.special };
  const isBareBox = palette.key.length === 0 && PANEL_KINDS.includes(kind);
  return { ink: palette.ink, color: isBareBox ? faint(palette.ink) : palette.key };
}
/** The action button when it is in the bar and not on the board. */
function actionFace(palette         , scene       )       {
  const [face] = facesOf({ columns: 1, rows: 1, keys: [{ kind: 'action', label: 'action', x: 0, y: 0, w: 1 }] }, palette, scene);
  return face;
}
/** One face for each key of a layout. */
function facesOf(layout        , palette         , scene       )         {
  return layout.keys.map((key) => {
    const label = LABELS[key.kind]?.(key, scene) ?? key.label;
    const draws = ICONS[key.kind];
    return { label, name: nameOf(label, key.kind, scene.isPrivate), icon: draws === undefined ? '' : draws(scene, key), size: sizeOf(key.kind, label), ...colorsOf(key, palette, scene) };
  });
}
return { nameOf, shorten, shortcutLabel, actionFace, facesOf };
})();
const part13 = (() => {
/** Written by npm run words. */
const WORD_FILES                                    = {
  'ar.dict': { bytes: 267626, sha256: '67e8cf9d8b1a67e75681ad4a6bac580bdb7eb41017277393d52b56c90839ebac' },
  'de.dict': { bytes: 5742320, sha256: 'b47d24e3acf737d10bf9dffbba75b64883f44928e46803dcc976e42cd56c0f89' },
  'de.pairs': { bytes: 637342, sha256: '5135842b708d313fa7fafbbe4debadf306438d3c7f10b67f028a2a437fbc9bc1' },
  'en_GB.dict': { bytes: 2963088, sha256: '46df78421a1180701786923a99c4963125a40a65d2538498b675d0e57a3bfe96' },
  'es.dict': { bytes: 3820594, sha256: '099ca84a76ce11865a8d0f47392ffeb4c558f6229780e28a855bde2adce60bc6' },
  'es.pairs': { bytes: 394022, sha256: '937e037b2bf418879a422fa5c200fea41b6df45c70c5740c4f542775ca40dbc6' },
  'fil.dict': { bytes: 380108, sha256: '49aaf1d3d461fb3c7caa4b54a744d38d01351c31f66c18855102c504f1a91b10' },
  'fr.dict': { bytes: 4701454, sha256: '8c6a6e3806fbe223dd419ad666d6b6f4894265a81700bbb3e9a1736fbdb6226a' },
  'fr.pairs': { bytes: 588707, sha256: 'a9d773ef03d6dd0b6c6b9301585297831a8373660e79b9064879e62db407790e' },
  'id.dict': { bytes: 151922, sha256: '1d8043a796c9e3d0e1cfa67198a007ee82cb27a8b35faa88f5a032c2487265c1' },
  'it.dict': { bytes: 3618198, sha256: 'fd85d2d47b28a1fbdbd3f531a09e4bb6a5b0ad46dcefbde0243e86306a7c9d29' },
  'it.pairs': { bytes: 599347, sha256: '2ea4634ab9c4970d486a1f5c15fdf6f5a6d2e8173e0d69d4b871e91961ef28dd' },
  'ja.words': { bytes: 5637778, sha256: '58b36a38d1cdbbdf1add968578fb6a09685c39a6e72fd75c16b45c814a61da8f' },
  'kk.dict': { bytes: 78806, sha256: '10c3540449e88482da30963f73d4158531bd307d8e7be97cac3bf485a3a45ef1' },
  'kk_Latn.dict': { bytes: 79160, sha256: '5e9505c34ef0c38b66ef44dc5fb942e5587efef5364f467c04390124cb5b72c5' },
  'ms.dict': { bytes: 81260, sha256: '0fd63e00f2ba09cc317655e0d8ca4f15b31ed71186b83bf59c1957729b21e787' },
  'nl.dict': { bytes: 5016576, sha256: 'c3dca0332ceebc377d34c586d200ba454b8728d958b25eb9cef455c239f93cd7' },
  'nl.pairs': { bytes: 162762, sha256: '50f01f7aeca4ab437f90c97dff08f5c834143c653578f6114eabe47c3275e846' },
  'pl.dict': { bytes: 3191748, sha256: '9427c0ecb924482ea7284c149068d89e84ad3e01be0b93effb6ee147c87e72c3' },
  'pl.pairs': { bytes: 96367, sha256: '76da758d633d0c79c4df339d57530a293a5521a06f09d28e5f4d2928a91a6828' },
  'pt.dict': { bytes: 3207416, sha256: '92ab29b65c2e37c68ac0896ddc2e83590d18a74968786faf4c029e43a3a307f5' },
  'pt.pairs': { bytes: 412367, sha256: '4a7ef05b05b947d50f5455c46a7f75cfc6b2baf5fc56972a9e672e4fd92c4e80' },
  'pt_PT.dict': { bytes: 4325846, sha256: '78b595ce025da690361eb709b621fe421108b93842f47e885d378bd117b7df63' },
  'ru.dict': { bytes: 3613832, sha256: 'd6951988583b9a7215eb2fefe2643ecf614be10e21c0e2d59e7b670c887fb368' },
  'ru.pairs': { bytes: 765457, sha256: '2f7fbf67d024042f92b8d0f8b15100562f9be60c9f3ec8c169e496939d3a4fa2' },
  'tr.dict': { bytes: 3187832, sha256: 'bc8443da3b6ab8d53a7b5a1157e0758d2a7b01912b2bd9d81bff9fc40646f170' },
  'tr.pairs': { bytes: 388272, sha256: '60d997dac882d7ca0d2aeeca109d437a351f0341574fbe73189fa4c2003e6e8c' },
  'ug.dict': { bytes: 100264, sha256: '6741f62e5fe94a78aba964c301fa31e275ab6854854099b12145bc59b062c4bd' },
  'vi.dict': { bytes: 46482, sha256: 'fc615ee3e0ed78879359b2906eccb09803c8a1442829b82e0b974ef80b03d648' },
  'zh.dict': { bytes: 862384, sha256: 'c67e8b85fda2252051cb6fe35f2a2d134b97bb78fbb2d98cee98bcf22daf74a3' },
  'zh.words': { bytes: 3375290, sha256: '5706ddd333eecaa0b00fc618c591d19b5c0a803994abcde36a7ba8870a6ec768' },
  'zh_Bopo.words': { bytes: 3081820, sha256: 'e42986ac9a55aa8dc354b57416f519838e7a381cdb45e3b9d6a14afe9e0325c9' },
  'zh_Cang.words': { bytes: 883490, sha256: 'de51d12704e135746d0d016634a106acb9b812e356aef75b2d16f0d3e2af1059' },
};
return { WORD_FILES };
})();
const part14 = (() => {
const { filesOf } = part1;
const { WORD_FILES } = part13;
/** What a downloaded file must be. */
/** A file for the shell to fetch, check and store. */
/** The folder `downloads` at a tag, because installed apps accept only the files that they were built with. */
const WORDS_ADDRESS = 'https://raw.githubusercontent.com/Yunaik/flicky-keyboard/words-1/downloads/';
/** This language works without a download. */
const BUNDLED             = ['en'];
function isBundled(name        )          {
  return BUNDLED.some((language) => filesOf(language).includes(name));
}
/** Where a file with words is on the phone, so that a later version of the app does not read an older file. */
function storedName(name        )         {
  const file = WORD_FILES[name];
  return isBundled(name) || file === undefined ? name : `${file.sha256.slice(0, 8)}-${name}`;
}
/** The downloads for these file names; an unknown name is a mistake in the list of files. */
function downloadsOf(names          )             {
  return names.map((name) => {
    const file = WORD_FILES[name];
    if (file === undefined) throw new Error(`${name} is not in the list of word files`);
    return { name, stored: storedName(name), address: WORDS_ADDRESS + name, bytes: file.bytes, sha256: file.sha256 };
  });
}
function megabytes(downloads            )         {
  return `${Math.max(0.1, downloads.reduce((sum, { bytes }) => sum + bytes, 0) / 1e6).toFixed(1)} MB`;
}
return { isBundled, storedName, downloadsOf, megabytes };
})();
const part15 = (() => {
const { nameOf } = part12;
/** One place of the bar above the keys; the places share its width. */
/** Where a finger moves before it lifts or swipes. */
/** The colours of the words; `barColors` in theme.ts makes them. */
/** An action that the bar offers without a word. */
/** What the bar has to show; the first part that is not empty wins. */
const WORD_SIZE = 16;
const TEXT_SIZE = 14;
const EMOJI_SIZE = 28;
const ARROWS                            = { up: '↑', down: '↓', left: '←', right: '→' };
function plain(label        , size        , { quiet }           )        {
  return { text: label, label, name: label, icon: '', arrow: '', size, ink: quiet, color: '', share: 0, fill: '', fillsBack: false };
}
/** An arrow to the right points away from its word, and the others lead to theirs. */
function withArrow(place       , arrow                )        {
  if (arrow === '') return place;
  return { ...place, arrow, text: arrow === 'right' ? `${place.label} ${ARROWS[arrow]}` : `${ARROWS[arrow]} ${place.label}` };
}
function filled(place       , { color, ink, fill }      , share        )        {
  return { ...place, color, ink, fill, share };
}
/** The swipe that writes the word at this distance from the chosen one. */
function arrowOf(distance        , isWritten         )                 {
  if (distance === 0) return isWritten ? '' : 'right';
  if (distance === -1) return 'up';
  return distance === 1 && isWritten ? 'down' : '';
}
function wordsOf({ options: { words, index }, isWritten, hasArrows, isSearch, lean }     , colors           )          {
  const { next, written } = colors;
  return words.map((word, i) => {
    const arrow = hasArrows ? arrowOf(i - index, isWritten) : '';
    const place = withArrow(plain(word, isSearch ? EMOJI_SIZE : WORD_SIZE, colors), arrow);
    const share = lean !== null && lean.direction === arrow ? lean.share : 0;
    if (i !== index) return share > 0 ? filled(place, written, share) : place;
    return filled(place, isWritten || !hasArrows ? written : next, share);
  });
}
/** The whole bar as one place that says what the finger is about to do. */
function doing({ direction, share, label }      , colors           )        {
  return { ...filled(withArrow(plain(label, WORD_SIZE, colors), direction), colors.written, share), fillsBack: direction === 'left' };
}
function shownIn(bar     , colors           )          {
  if (bar.lean !== null && bar.lean.label !== '') return [doing(bar.lean, colors)];
  if (bar.notice !== '') return [plain(bar.notice, TEXT_SIZE, colors)];
  if (bar.options.words.length > 0) return wordsOf(bar, colors);
  if (bar.lesson !== '') return [withArrow(plain(bar.lesson, TEXT_SIZE, colors), 'right')];
  return bar.tools.map(({ label, icon }) => ({ ...plain(label, TEXT_SIZE, colors), icon }));
}
function placesOf(bar     , colors           )          {
  return shownIn(bar, colors).map((place) => ({ ...place, name: nameOf(place.label, 'bar', bar.isPrivate) }));
}
return { placesOf };
})();
const part16 = (() => {
/** Gives the last result again while the inputs are the same, so that a screen can tell by identity what changed. */
function kept                                  (make                               )                                {
  let last                                            = null;
  return (...inputs) => {
    const known = last;
    if (known !== null && inputs.every((input, i) => input === known.inputs[i])) return known.result;
    last = { inputs, result: make(...inputs) };
    return last.result;
  };
}
return { kept };
})();
const part17 = (() => {
/** A place where a phrase can end: the word that is shown for it, and the phrase up to there. */
const LONGEST_PHRASE = 80;
const MOST_PHRASES = 20;
const MOST_STOPS = 5;
/** A phrase has at least two words on one line. */
function isPhrase(text        )          {
  return text.length <= LONGEST_PHRASE && /^\S+( +\S+)+$/.test(text);
}
/** Digits of all the scripts on the keys, and what is written in addresses. */
const NUMBER_OR_ADDRESS =
  /[\d@\u0660-\u0669\u06f0-\u06f9\u0e50-\u0e59\u0ed0-\u0ed9\u0f20-\u0f29\u1040-\u1049\u17e0-\u17e9\u1810-\u1819\uff10-\uff19]|\S\.\S|:\/\//;
/** Numbers and addresses may be secrets, so they are pinned only by hand. */
function canCount(text        )          {
  return isPhrase(text) && !NUMBER_OR_ADDRESS.test(text);
}
/** True when a phrase is in the list, whatever its capitals. */
function hasPhrase(phrases          , phrase        )          {
  return phrases.some((other) => other.toLowerCase() === phrase.toLowerCase());
}
/** Puts a phrase first; the oldest one leaves a full list. */
function withPhrase(phrases          , phrase        )           {
  return [phrase, ...phrases.filter((other) => !hasPhrase([other], phrase))].slice(0, MOST_PHRASES);
}
/** True when a text has the first word of a phrase and the letters after it, whatever their capitals. */
function begins(phrase        , text        )          {
  return /\S\s/.test(text) && phrase.slice(0, text.length).toLowerCase() === text.toLowerCase();
}
/** Where a phrase can end after a text that begins it; the last place in a long list is the end of the phrase. */
function stopsOf(phrase        , text        )         {
  if (!begins(phrase, text)) return [];
  const stops = [...phrase.matchAll(/\S+/g)].map(({ 0: label, index })       => ({ label, text: phrase.slice(0, index + label.length + 1) }));
  const left = stops.filter((stop) => stop.text.trimEnd().length > text.length);
  if (left.length <= MOST_STOPS) return left;
  const last = left[left.length - 1];
  return [...left.slice(0, MOST_STOPS - 1), { label: `… ${last.label}`, text: last.text }];
}
return { isPhrase, canCount, hasPhrase, withPhrase, stopsOf };
})();
const part18 = (() => {
/** The hash of two words that the user wrote one after the other, or of one word that the user kept, and how often. */
const MOST_PAIRS = 1000;
const MOST_TIMES = 255;
/** The 32-bit FNV-1a hash of core/src/pairs.rs. */
function hashOf(text        )         {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}
/** How often the user wrote a pair. */
function timesOf(pairs           , hash        )         {
  const known = pairs.find(([other]) => other === hash);
  return known === undefined ? 0 : known[1];
}
/** Gives a hash the highest count, which never changes again by counting. */
function withMost(pairs           , hash        )            {
  return pairs.map(([other, times])          => [other, other === hash ? MOST_TIMES : times]);
}
/** True for a hash with the highest count. */
function hasMost(pairs           , hash        )          {
  return timesOf(pairs, hash) === MOST_TIMES;
}
/** Takes back one count of a pair; one without counts leaves the list. */
function withoutPair(pairs           , hash        )            {
  const lowered = pairs.map(([other, times])          => [other, other === hash ? times - 1 : times]);
  return lowered.filter(([, times]) => times > 0);
}
/** Counts a pair and puts it last. */
function withPair(pairs           , hash        )            {
  return withTimes(pairs, hash, timesOf(pairs, hash) + 1);
}
/** Sets a count and puts it last; a count of 0 leaves the list, and so does the oldest one of a full list. */
function withTimes(pairs           , hash        , times        )            {
  const others = pairs.filter(([other]) => other !== hash);
  return times === 0 ? others : [...others, [hash, Math.min(MOST_TIMES, times)]           ].slice(-MOST_PAIRS);
}
return { hashOf, timesOf, withMost, hasMost, withoutPair, withPair, withTimes };
})();
const part19 = (() => {
const { themeLabel } = part10;
/** Themes have the same names everywhere, except for the two that the user fills. */
function themeTitle(name           , { myColour, myPhoto }       )         {
  switch (name) {
    case 'color':
      return myColour;
    case 'photo':
      return myPhoto;
    default:
      return themeLabel(name);
  }
}
return { themeTitle };
})();
const part20 = (() => {
const { noTouches } = part7;
const { chosenLanguages, LANGUAGE_CODES, LANGUAGES } = part1;
const { arrangementsOf } = part5;
const { actionIcon, ICON_SETS, iconIn, SETTING_ICONS } = part4;
const {
  ACTION_NAMES, BAR_NAMES, dayName, DELETE_NAMES, HAND_NAMES, HOLD_NAMES, LIFT_NAMES, recentDays, SIZE_NAMES, SPLIT_NAMES, SWIPE_NAMES, TONES, toned, VIBRATION_NAMES,
} = part11;
const { themeTitle } = part19;
const { KEY_LAYOUTS, paletteFor, SCHEME_NAMES, THEME_GROUPS, THEME_NAMES } = part10;
/**
 * switch and choice: one of the options is chosen; open: a tap goes somewhere; info: only shown; word: a tap removes it.
 */
/** A theme as a small picture of its keys; an empty colour is not drawn. */
/** The parts of a page that shows one of them at a time. */
/** A scrolling page in place of the keys. */
const DONE = 'done';
const OPEN_THEMES = 'themes';
const OPEN_WORDS = 'words';
const OPEN_STATISTICS = 'statistics';
const OPEN_CLIPS = 'clips';
const OPEN_PHRASES = 'phrases';
const PIN_TEXT = 'pin text';
const OPEN_LANGUAGES = 'languages';
const OPEN_APP = 'app';
const ADD_WORD = 'add word';
const NEW_SHORTCUT = 'shortcut';
const BACK_TO_SETTINGS = 'settings';
const BACK_TO_EMOJI = 'emoji';
const WORD = 'word ';
const PHRASE = 'phrase ';
const THEME = 'theme ';
/** The row whose options are the tabs of the page. */
const CHOOSE_TAB = 'tab';
const START = 'start ';
function choiceOf(id             , count        , chosen                  , change                  )         {
  return {
    id, count, kind: 'choice', chosen, change, icon: SETTING_ICONS[id], pictures: () => [],
    title: ({ settings }) => settings[id].title, hint: ({ settings }) => settings[id].hint, options: ({ settings }) => settings[id].options,
  };
}
function switchOf(id                                        , change                                      )         {
  return { ...choiceOf(id, 2, (s) => (s[id] ? 1 : 0), (_s, option) => change(option === 1)), kind: 'switch', options: ({ offOn }) => offOn };
}
function flag(field        )         {
  return switchOf(field, (isOn) => ({ [field]: isOn }));
}
/** A setting that is stored as the index of its option. */
function levelOf(field       , count        )         {
  return choiceOf(field, count, (s) => s[field], (_s, option) => ({ [field]: option }));
}
/** A setting that is stored as one of these names. */
function nameOf                 (field   , names               )         {
  return choiceOf(field, names.length, (s) => names.indexOf(s[field]), (_s, option) => ({ [field]: names[option] }));
}
/** Turns a language on with a letter layout, or off; the last language stays on. */
function languageOf(language          )         {
  const arrangements = arrangementsOf(language);
  return {
    id: `letters ${language}`, kind: 'choice', count: arrangements.length + 1, title: () => LANGUAGES[language].name, hint: () => '', icon: '', pictures: () => [],
    options: ({ offOn }) => [offOn[0], ...arrangements.map((name) => name.toUpperCase())],
    chosen: ({ letters }) => {
      const current = letters[language];
      return current === undefined ? 0 : arrangements.indexOf(current) + 1;
    },
    change: (s, option) => {
      const letters          = { ...s.letters };
      if (option > 0) letters[language] = arrangements[option - 1];
      else delete letters[language];
      return chosenLanguages(letters).length > 0 ? { letters, hasChosenLanguage: true } : {};
    },
  };
}
/** Shown, or hidden with or without the action button in the bar. */
const BOTTOM_ROW         = choiceOf(
  'bottomRow', 3, ({ bottomRow, barAction }) => (bottomRow ? 0 : barAction ? 1 : 2), (_s, option) => ({ bottomRow: option === 0, barAction: option < 2 }),
);
const LOOK           = [
  { ...nameOf('icons', ICON_SETS), pictures: () => ICON_SETS.map((set) => iconIn(set, 'backspace')) },
  nameOf('keyLayout', KEY_LAYOUTS), nameOf('scheme', SCHEME_NAMES), levelOf('size', SIZE_NAMES.length), levelOf('lift', LIFT_NAMES.length),
  nameOf('hand', HAND_NAMES), flag('highlightsRow'), flag('popUps'),
];
const KEYS           = [
  BOTTOM_ROW, { ...nameOf('action', ACTION_NAMES), pictures: ({ icons }) => ACTION_NAMES.map((action) => actionIcon(action, icons)) },
  flag('numberRow'), flag('periodKey'), nameOf('bar', BAR_NAMES), nameOf('split', SPLIT_NAMES),
];
const FEEL           = [
  flag('sound'), nameOf('vibration', VIBRATION_NAMES), levelOf('swipeReach', SWIPE_NAMES.length), levelOf('holdTime', HOLD_NAMES.length),
  levelOf('deleteSpeed', DELETE_NAMES.length), flag('holdsShortcut'),
];
const TYPING           = [
  flag('corrects'), flag('capitalizes'), flag('learnsWords'), flag('readsPrevious'), flag('touchZones'),
  switchOf('learnsTouch', (isOn) => ({ learnsTouch: isOn, touch: noTouches() })),
];
const EMOJI           = [{ ...levelOf('skinTone', TONES.length), options: () => TONES.map((_, tone) => toned('👍', tone)) }];
const EXPERIMENTAL           = [flag('suggestsNext'), switchOf('pinsPhrases', (isOn) => ({ pinsPhrases: isOn, sentences: [] }))];
const LANGUAGE_CHOICES           = LANGUAGE_CODES.map(languageOf);
const CHOICES           = [...LANGUAGE_CHOICES, ...LOOK, ...KEYS, ...FEEL, ...TYPING, ...EMOJI, ...EXPERIMENTAL];
function rowOf(settings          , choice        , texts       )      {
  const options = choice.options(texts);
  return {
    id: choice.id, title: choice.title(texts), hint: choice.hint(texts), kind: choice.kind, value: options[choice.chosen(settings)], options,
    icon: choice.icon, pictures: choice.pictures(settings),
  };
}
function open(id        , { title, hint }             , value        )      {
  return { id, title, hint, kind: 'open', value, options: [], icon: '', pictures: [] };
}
/** A row of the settings that leads somewhere. */
function leads(id        , name             , { settings }       , value        )      {
  return { ...open(id, settings[name], value), icon: SETTING_ICONS[name] };
}
function bare(title        )              {
  return { title, hint: '', options: [] };
}
function info(title        , value                 )      {
  return { id: title, title, hint: '', kind: 'info', value: String(value), options: [], icon: '', pictures: [] };
}
const WEEK = 7;
/** The last seven days with their words, also those without any. */
function week(days       , now      , { weekdays }       )           {
  const words = new Map(days.map((day) => [day.day, day.words]));
  return Array.from({ length: WEEK }, (_, at) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (WEEK - 1 - at));
    return { label: weekdays[date.getDay()], value: words.get(dayName(date)) ?? 0 };
  });
}
function share({ corrected, words }        )         {
  return `${corrected} (${words === 0 ? 0 : Math.round((100 * corrected) / words)}%)`;
}
/** Where the user touches compared with the middle of the keys, in percent of a key. */
function aim({ all }            , { statistics }       )         {
  const percent = (value        )         => Math.round(100 * Math.abs(value));
  return `${percent(all.x)}% ${all.x < 0 ? statistics.left : statistics.right}, ${percent(all.y)}% ${all.y < 0 ? statistics.high : statistics.low}`;
}
function summary(settings          , now      , texts       )          {
  const { statistics } = texts;
  const bars = week(settings.days, now, texts);
  return {
    title: statistics.week, bars,
    rows: [
      info(statistics.today, bars[WEEK - 1].value), info(statistics.allWords, settings.counts.words), info(statistics.corrected, share(settings.counts)),
      open(OPEN_STATISTICS, bare(statistics.all), ''),
    ],
  };
}
function experiments(settings          , texts       )          {
  const list = leads(OPEN_PHRASES, 'phrases', texts, String(settings.phrases.length));
  const rows = EXPERIMENTAL.map((choice) => rowOf(settings, choice, texts));
  return { title: texts.sections.experimental, bars: [], rows: settings.pinsPhrases || settings.phrases.length > 0 ? [...rows, list] : rows };
}
function settingsPage(settings          , learned        , now      , texts       , opensApp         )       {
  const { sections, settings: rows } = texts;
  const section = (title        , choices          , more       )          =>
    ({ title, bars: [], rows: [...more, ...choices.map((choice) => rowOf(settings, choice, texts))] });
  return {
    title: texts.settingsTitle, back: DONE,
    sections: [
      summary(settings, now, texts),
      section(sections.look, LOOK, [leads(OPEN_THEMES, 'theme', texts, themeTitle(settings.theme, texts))]),
      section(sections.keys, KEYS, [leads(OPEN_LANGUAGES, 'languages', texts, chosenLanguages(settings.letters).map((code) => LANGUAGES[code].name).join(', '))]),
      section(sections.touch, FEEL, []),
      section(sections.typing, TYPING, []),
      section(sections.emoji, EMOJI, []),
      section(sections.own, [], [
        leads(NEW_SHORTCUT, 'shortcut', texts, ''), leads(OPEN_WORDS, 'words', texts, String(learned)), leads(OPEN_CLIPS, 'clips', texts, String(settings.clips.length)),
        opensApp ? leads(OPEN_APP, 'feedback', texts, '') : { ...info(rows.feedback.title, ''), hint: rows.feedback.hint, icon: SETTING_ICONS.feedback },
      ]),
      experiments(settings, texts),
    ],
  };
}
/** The sections of settingsPage on each tab, the most used first. */
const SETTING_TABS = [[1], [2], [3], [4], [6, 5, 7], [0]];
/** One part of the settings; a part of one section has its name on the tab. */
function settingsTab(page      , chosen        , { sections, statistics, statisticsTitle }       )       {
  const names = [sections.look, sections.keys, sections.touch, sections.typing, statistics.words, statisticsTitle];
  const shown = SETTING_TABS[chosen].map((at) => page.sections[at]);
  return { ...page, tabs: { names, chosen }, sections: shown.length > 1 ? shown : [{ ...shown[0], title: '' }] };
}
/** One group of themes, each in its own colours. */
function themesPage(settings          , chosen        , isSystemDark         , texts       )       {
  const names = THEME_GROUPS.map(({ title }) => texts.themeGroups[title]);
  const tiles = THEME_GROUPS[chosen].names.map((theme)       => {
    const { board, key, special, agent, agentInk, ink, radius } = paletteFor({ ...settings, theme, keyLayout: 'theme' }, isSystemDark);
    return { id: THEME + theme, title: themeTitle(theme, texts), isChosen: theme === settings.theme, board, key, special, accent: agent === '' ? agentInk : agent, ink, radius };
  });
  return { title: texts.settings.theme.title, back: DONE, tabs: { names, chosen }, sections: [{ title: '', bars: [], rows: [], tiles }] };
}
/** The theme of a picture on the page of themes. */
function themeOf(id        )                        {
  return THEME_NAMES.find((name) => id === THEME + name);
}
function statisticsPage(settings          , learned        , now      , texts       )       {
  const { counts, days, touch } = settings;
  const { statistics } = texts;
  const bars = week(days, now, texts);
  const best = Math.max(0, ...recentDays(days, now).map(({ words }) => words));
  return {
    title: texts.statisticsTitle, back: BACK_TO_SETTINGS,
    sections: [
      { title: statistics.week, bars, rows: [info(statistics.lastWeek, bars.reduce((sum, { value }) => sum + value, 0)), info(statistics.best, best)] },
      {
        title: statistics.start, bars: [],
        rows: [
          info(statistics.words, counts.words), info(statistics.corrected, share(counts)), info(statistics.letters, counts.letters),
          info(statistics.deleted, counts.deletedWords), info(statistics.shortcuts, counts.shortcuts), info(statistics.emoji, counts.emoji),
          info(statistics.learned, learned), info(statistics.aim, aim(touch, texts)),
        ],
      },
      { title: statistics.onlyNumbers, bars: [], rows: [] },
    ],
  };
}
function languagesPage(settings          , texts       )       {
  const rows = LANGUAGE_CHOICES.map((choice) => rowOf(settings, choice, texts));
  return { title: texts.settings.languages.title, back: BACK_TO_SETTINGS, sections: [{ title: texts.nextLanguage, bars: [], rows }] };
}
/** The first question of the keyboard; size says how much the language of the phone has to fetch. */
function startPage(language          , size        , { start }       )       {
  const row = (code          , value        )      => open(START + code, bare(LANGUAGES[code].name), value);
  return { title: start.title, back: `${START}en`, sections: [{ title: start.hint, bars: [], rows: [row(language, size), row('en', '')] }] };
}
/** The language of a row on the first page. */
function startLanguageOf(id        )                       {
  return LANGUAGE_CODES.find((code) => id === START + code);
}
const MARKS = /[\u0300-\u036f]/g;
/** Letters that Unicode does not take apart into a plain letter and a mark. */
const PLAIN_LETTERS                         = { ł: 'l', ø: 'o', œ: 'oe', æ: 'ae', ı: 'i', ß: 'ss', đ: 'd' };
/** Words by their letters, whatever their accents and capitals; the JavaScript of the Android app has no Intl. */
function alphabetical(words          )           {
  const lettersOf = (word        )         => word.normalize('NFD').replace(MARKS, '').toLowerCase().replace(/[łøœæıßđ]/g, (letter) => PLAIN_LETTERS[letter]);
  const plain = words.map((word) => ({ word, letters: lettersOf(word) }));
  const order = (a        , b        )         => (a < b ? -1 : a > b ? 1 : 0);
  return plain.sort((a, b) => order(a.letters, b.letters) || order(a.word, b.word)).map(({ word }) => word);
}
/** A row whose tap removes what it shows. */
function removable(prefix        , title        )      {
  return { id: prefix + title, title, kind: 'word', value: '', options: [], hint: '', icon: '', pictures: [] };
}
/** The pinned phrases, newest first. */
function phrasesPage(phrases          , { settings, phrases: texts }       )       {
  const list          = { title: phrases.length > 0 ? texts.tapToRemove : texts.none, bars: [], rows: phrases.map((phrase) => removable(PHRASE, phrase)) };
  return { title: settings.phrases.title, back: BACK_TO_SETTINGS, sections: [{ title: '', bars: [], rows: [open(PIN_TEXT, { ...bare(texts.add), hint: texts.addHint }, '')] }, list] };
}
/** The phrase of a row on the page of phrases. */
function phraseOf(id        )                     {
  return id.startsWith(PHRASE) ? id.slice(PHRASE.length) : undefined;
}
/** The user's dictionary by first letter. */
function wordsPage(words          , texts       )       {
  const title = words.length > 0 ? texts.tapToForget : texts.noWords;
  const groups = new Map               ();
  for (const word of alphabetical(words)) {
    const letter = word.charAt(0).toUpperCase();
    const row = removable(WORD, word);
    const group = groups.get(letter);
    if (group === undefined) groups.set(letter, [row]);
    else group.push(row);
  }
  const letters = [...groups].map(([letter, rows])          => ({ title: letter, bars: [], rows }));
  return { title: texts.settings.words.title, back: BACK_TO_SETTINGS, sections: [{ title, bars: [], rows: [open(ADD_WORD, bare(texts.addWord), '')] }, ...letters] };
}
/** The word of a row on the page of the dictionary. */
function wordOf(id        )                     {
  return id.startsWith(WORD) ? id.slice(WORD.length) : undefined;
}
/** The settings after an option of a row was chosen, or undefined for a row that is no setting. */
function changed(settings          , id        , option        )                       {
  const choice = CHOICES.find((candidate) => candidate.id === id);
  if (choice === undefined || option < 0 || option >= choice.count) return undefined;
  return { ...settings, ...choice.change(settings, option) };
}
return { DONE, OPEN_THEMES, OPEN_WORDS, OPEN_STATISTICS, OPEN_CLIPS, OPEN_PHRASES, PIN_TEXT, OPEN_LANGUAGES, OPEN_APP, ADD_WORD, NEW_SHORTCUT, BACK_TO_SETTINGS, BACK_TO_EMOJI, CHOOSE_TAB, settingsPage, settingsTab, themesPage, themeOf, statisticsPage, languagesPage, startPage, startLanguageOf, phrasesPage, phraseOf, wordsPage, wordOf, changed };
})();
const part21 = (() => {
/** Joins a typed letter with the word before the cursor and gives the whole new word. */
const SYLLABLES = 0xac00;
const LAST_SYLLABLE = 0xd7a3;
const LEADS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
/** The first place stands for no final consonant. */
const TAILS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const JOINED                                  = {
  ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ', ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ',
  ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
};
const PARTS = new Map(Object.entries(JOINED).map(([parts, whole]) => [whole          , parts]         ));
function syllableOf(char        )                  {
  const code = char.charCodeAt(0);
  if (char.length === 0 || code < SYLLABLES || code > LAST_SYLLABLE) return null;
  const place = code - SYLLABLES;
  const vowels = Math.floor(place / TAILS.length);
  return {
    lead: LEADS.charAt(Math.floor(vowels / VOWELS.length)), vowel: VOWELS.charAt(vowels % VOWELS.length), tail: TAILS.charAt(place % TAILS.length).trim(),
  };
}
function written({ lead, vowel, tail }          )         {
  const end = tail === '' ? 0 : TAILS.indexOf(tail);
  return String.fromCharCode(SYLLABLES + (LEADS.indexOf(lead) * VOWELS.length + VOWELS.indexOf(vowel)) * TAILS.length + end);
}
/** The last character with one more vowel; a final consonant moves to the new syllable. */
function withVowel(last        , vowel        )         {
  const syllable = syllableOf(last);
  if (syllable === null) {
    if (last.length > 0 && LEADS.includes(last)) return written({ lead: last, vowel, tail: '' });
    return JOINED[last + vowel] ?? last + vowel;
  }
  const { tail } = syllable;
  if (tail === '') {
    const joined = JOINED[syllable.vowel + vowel];
    return joined === undefined ? last + vowel : written({ ...syllable, vowel: joined });
  }
  const parts = PARTS.get(tail) ?? tail;
  return written({ ...syllable, tail: parts.slice(0, -1) }) + written({ lead: parts.slice(-1), vowel, tail: '' });
}
function withConsonant(last        , consonant        )         {
  const syllable = syllableOf(last);
  if (syllable === null) return last + consonant;
  const tail = syllable.tail === '' ? consonant : JOINED[syllable.tail + consonant];
  return tail === undefined || !TAILS.includes(tail) ? last + consonant : written({ ...syllable, tail });
}
function hangul(word        , letter        )         {
  const [before, last] = [word.slice(0, -1), word.slice(-1)];
  if (VOWELS.includes(letter)) return before + withVowel(last, letter);
  return LEADS.includes(letter) ? before + withConsonant(last, letter) : word + letter;
}
/** A syllable without the letter that was typed last, or nothing when it had only one. */
function withoutLastJamo(char        )         {
  const syllable = syllableOf(char);
  if (syllable === null) return PARTS.get(char)?.charAt(0) ?? '';
  const { lead, vowel, tail } = syllable;
  if (tail !== '') return written({ ...syllable, tail: PARTS.get(tail)?.charAt(0) ?? '' });
  const first = PARTS.get(vowel)?.charAt(0);
  return first === undefined ? lead : written({ lead, vowel: first, tail: '' });
}
/** Every vowel with its tones, in the order of TONES. */
const TONED = [
  'aáàảãạ', 'ăắằẳẵặ', 'âấầẩẫậ', 'eéèẻẽẹ', 'êếềểễệ', 'iíìỉĩị', 'oóòỏõọ', 'ôốồổỗộ', 'ơớờởỡợ', 'uúùủũụ', 'ưứừửữự', 'yýỳỷỹỵ',
];
/** The letters that set no tone, acute, grave, hook, tilde and dot below. */
const TONES = 'zsfrxj';
const HATS                                  = { aa: 'â', ee: 'ê', oo: 'ô', dd: 'đ', aw: 'ă', ow: 'ơ', uw: 'ư' };
function vowelOf(letter        )               {
  const row = TONED.find((vowels) => vowels.includes(letter));
  return row === undefined ? null : { plain: row.charAt(0), tone: row.indexOf(letter) };
}
function toned({ plain, tone }       )         {
  return (TONED.find((vowels) => vowels.startsWith(plain))          ).charAt(tone);
}
/** A letter without its tone, but with its hat. */
function plainOf(letter        )         {
  const vowel = vowelOf(letter);
  return vowel === null ? letter : vowel.plain;
}
/** The place of the vowel that gets the tone: one with a hat, else the last before a consonant, else the first of a pair. */
function tonePlace(letters          )         {
  const isGlide = (at        )          => at === 1 && ['qu', 'gi'].includes(letters[0] + (vowelOf(letters[1])?.plain ?? ''));
  const all = letters.map((_, at) => at).filter((at) => vowelOf(letters[at]) !== null);
  const places = all.length > 1 ? all.filter((at) => !isGlide(at)) : all;
  if (places.length === 0) return -1;
  const hats = places.filter((at) => 'ăâêôơư'.includes((vowelOf(letters[at])         ).plain));
  if (hats.length > 0) return hats[hats.length - 1];
  const last = places[places.length - 1];
  if (last < letters.length - 1 || places.length === 1) return last;
  return places[places.length - 2];
}
/** Puts a tone on a word, or null when it has no vowel or that tone already. */
function withTone(letters          , tone        )                  {
  const place = tonePlace(letters);
  if (place < 0 || (vowelOf(letters[place])         ).tone === tone) return null;
  return letters.map((letter, at) => {
    const vowel = vowelOf(letter);
    if (vowel === null) return letter;
    return toned({ plain: vowel.plain, tone: at === place ? tone : 0 });
  });
}
/** Adds the hat that a repeated letter or W gives, also over the consonants after the vowel. */
function withHat(letters          , letter        )                  {
  for (let at = letters.length - 1; at >= 0; at--) {
    if (HATS[plainOf(letters[at]) + letter] === undefined) continue;
    const place = letter === 'w' ? hornPlace(letters, at, 'u') : at;
    return withPairedHorns(withPlain(letters, place, HATS[plainOf(letters[place]) + letter]          ), place);
  }
  return null;
}
/** Gives the letter at a place another form and keeps its tone. */
function withPlain(letters          , place        , plain        )           {
  return letters.map((letter, at) => {
    if (at !== place) return letter;
    const vowel = vowelOf(letter);
    return vowel === null ? plain : toned({ plain, tone: vowel.tone });
  });
}
/** The place of the horn that W gives: before the last letter of "ua", "uu" and "uou", but the U of "qu" is no vowel. */
function hornPlace(letters          , at        , first           )         {
  const isPair = ['a', 'u'].includes(plainOf(letters[at])) && plainOf(letters[at - 1]) === first && letters[at - 2] !== 'q';
  const isUou = plainOf(letters[at]) === 'u' && plainOf(letters[at - 1]) === 'o' && plainOf(letters[at - 2]) === 'u';
  return isPair || isUou ? at - 1 : at;
}
function withCapitals(letters          , from        )         {
  return letters.map((char, at) => (from.charAt(at) === from.charAt(at).toLowerCase() ? char : char.toUpperCase())).join('');
}
/** "uơ" stays at the end of a word and is "ươ" before another letter; at is the place of the "ơ". */
function withPairedHorns(letters          , at        )           {
  const isPair = at < letters.length - 1 && plainOf(letters[at]) === 'ơ' && plainOf(letters[at - 1]) === 'u' && letters[at - 2] !== 'q';
  return isPair ? withPlain(letters, at - 1, 'ư') : letters;
}
/** A letter or hat after the tone can move it: hóa and n are hoán. */
function withMovedTone(word        )         {
  const all = word.toLowerCase().split('');
  const letters = withPairedHorns(all, all.length - 2);
  const tone = Math.max(0, ...letters.map((letter) => vowelOf(letter)?.tone ?? 0));
  const moved = tone === 0 ? null : withTone(letters, tone);
  return withCapitals(moved ?? letters, word);
}
/** The word without a tone or hat that the same key just gave; the key then writes itself, as in "ass" for "as". */
function withoutMark(letters          , key        , tone        )                  {
  const place = tonePlace(letters);
  if (tone > 0) return place >= 0 && (vowelOf(letters[place])         ).tone === tone ? withTone(letters, 0) : null;
  const last = key === 'w' ? hornPlace(letters, letters.length - 1, 'ư') : letters.length - 1;
  const base = Object.keys(HATS).find((keys) => keys.charAt(1) === key && HATS[keys] === plainOf(letters[last]));
  return base === undefined ? null : letters.map((letter, at) => (at === last ? base.charAt(0) : letter));
}
/** Telex: letters after a vowel give its hat and tone. */
function telex(word        , letter        )         {
  const [letters, key] = [word.toLowerCase().split(''), letter.toLowerCase()];
  const tone = TONES.indexOf(key);
  const plain = withoutMark(letters, key, tone);
  if (plain !== null) return withCapitals(plain, word) + letter;
  const changed = tone >= 0 ? withTone(letters, tone) : withHat(letters, key);
  return withMovedTone(changed === null ? word + letter : withCapitals(changed, word));
}
const LATIN_VOWELS = 'aiueo';
/** Kana by their consonant, in the order of LATIN_VOWELS. */
const KANA                                  = {
  '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ',
  d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ', x: 'ぁぃぅぇぉ', l: 'ぁぃぅぇぉ',
};
const GLIDES = 'ゃぃゅぇょ';
const SMALL = 'ぁぃぅぇぉ';
/** Consonants whose first kana takes a small one after it. */
const GLIDING                                  = { sh: 'し', ch: 'ち', j: 'じ' };
/** Consonants whose kana takes a small vowel after it. */
const LIPS                                  = { f: 'ふ', v: 'ゔ', ts: 'つ' };
const OTHER_KANA                                  = {
  ya: 'や', yu: 'ゆ', yo: 'よ', wa: 'わ', wo: 'を', wi: 'うぃ', we: 'うぇ', shi: 'し', chi: 'ち', tsu: 'つ', ji: 'じ', fu: 'ふ', vu: 'ゔ', nn: 'ん', xtu: 'っ', ltu: 'っ', xtsu: 'っ',
  xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', thi: 'てぃ', dhi: 'でぃ',
};
/** The first kana of "kya" or "sha", for all but the vowel. */
function glidingKana(consonant        )                     {
  const isGlide = consonant.length === 2 && consonant.endsWith('y');
  return GLIDING[consonant] ?? (isGlide ? KANA[consonant.charAt(0)]?.charAt(1) : undefined);
}
function kanaOf(romaji        )                {
  const other = OTHER_KANA[romaji];
  if (other !== undefined) return other;
  const vowel = LATIN_VOWELS.indexOf(romaji.slice(-1));
  if (vowel < 0) return null;
  const consonant = romaji.slice(0, -1);
  const first = glidingKana(consonant);
  if (first !== undefined) return first + GLIDES.charAt(vowel);
  const lips = LIPS[consonant];
  return lips === undefined ? KANA[consonant]?.charAt(vowel) ?? null : lips + SMALL.charAt(vowel);
}
/** Turns Latin letters at the end into kana as soon as they are a syllable. */
function romaji(word        , letter        )         {
  const latin = (word.match(/[a-z]*$/)                    )[0];
  const [before, typed] = [word.slice(0, word.length - latin.length), latin + letter];
  const kana = kanaOf(typed);
  if (kana !== null) return before + kana;
  if (latin === 'n' && letter !== 'y') return `${before}ん${letter}`;
  // A doubled consonant is a small tsu.
  return latin.length === 1 && latin === letter ? `${before}っ${letter}` : before + typed;
}
/** One N at the end of a word needs no second one. */
function finishedKana(typed        )         {
  return typed.replace(/n$/, 'ん');
}
function katakana(text        )         {
  return text.replace(/[ぁ-ゖ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) + 0x60));
}
const COMPOSERS                                                  = { hangul, telex, romaji };
return { withoutLastJamo, finishedKana, katakana, COMPOSERS };
})();
const part22 = (() => {
const { lower } = part2;
const { centerOf } = part5;
/** The Rust engine as the phones and the WebAssembly build offer it; core/src/engine.rs has the questions and tables. */
/** The files of a language; null for one that it does not have. */
/** A typed letter; point is null when only the text is known. */
/** Characters for the first `used` typed letters. */
/** Candidates, and whether the previous word helped to order them. */
/** Stands for the word before the first one of a sentence. */
const SENTENCE_START = '^';
const PAIRS = 0;
const CHARACTERS = 1;
const SPELL = 0;
const SPELL_COMPOUND = 1;
const NEXT_LETTERS = 2;
const SUGGEST = 3;
const FREQUENCY = 4;
const RANK = 5;
const CONVERT = 6;
const SPELL_OWN = 7;
const LEARN = 8;
const FORGET = 9;
const MOVE_KEYS = 10;
const PREPARE = 11;
const IS_READY = 12;
const NEXT_WORDS = 13;
const LEARN_PAIRS = 14;
/** A dictionary file with one node, the root of no words. */
const NO_WORDS = new Uint32Array([0x4b434c46, 1, 0, 0, 1, 1, 0]).buffer;
function linesOf(answer        )           {
  return answer.split('\n').filter((line) => line.length > 0);
}
function keysOf(layout        )         {
  const letters = layout.keys.filter((key) => key.kind === 'letter');
  return letters.map((key) => `${key.label},${centerOf(key).x},${centerOf(key).y}`).join(' ');
}
function tapsOf(letters               )         {
  return letters.map(({ letter, point }) => (point === null ? letter : `${letter},${point.x},${point.y}`)).join(' ');
}
function candidateOf(line        )            {
  const [word, cost, score] = line.split('\t');
  return { word, cost: Number(cost), score: Number(score) };
}
function rankText(letters               , previous               )         {
  return `${previous === null ? '' : previous}\t${tapsOf(letters)}`;
}
/** The words of one language and those of the user, on one letter layout. */
class WordBook {
                   engine              ;
                   number        ;
                   language          ;
  constructor(engine              , { dictionary, pairs, characters }            , language          , layout        ) {
    this.engine = engine;
    this.language = language;
    this.number = engine.open(dictionary === null ? NO_WORDS : dictionary, keysOf(layout));
    try {
      if (characters !== null) engine.attach(this.number, CHARACTERS, characters);
    } catch (error) {
      this.close();
      throw error;
    }
    if (pairs !== null) this.attachPairs(pairs);
  }
          attachPairs(pairs             )       {
    try {
      this.engine.attach(this.number, PAIRS, pairs);
    } catch {
      // The words are still corrected without a usable file of pairs, each one alone.
    }
  }
  close()       {
    this.engine.close(this.number);
  }
  setLayout(layout        )       {
    this.ask(MOVE_KEYS, keysOf(layout));
  }
  /** Makes words the user's own, exactly as they are written. */
  learn(words          )       {
    this.ask(LEARN, words.map((word) => this.ownLine(word)).join('\n'));
  }
  forget(word        )       {
    this.ask(FORGET, this.ownLine(word));
  }
  /** How the user spells a word of their own, or null for another word. */
  spellOwn(word        )                {
    return this.spelling(SPELL_OWN, word);
  }
  /** The normal spelling of a word, or null when the dictionary does not contain it. */
  spell(word        , compounds         )                {
    return this.spelling(compounds ? SPELL_COMPOUND : SPELL, word);
  }
  /** Letters that can follow a prefix, with the frequency of the best word behind each. */
  nextLetters(prefix        )                      {
    const lines = linesOf(this.ask(NEXT_LETTERS, lower(prefix, this.language)));
    return new Map(lines.map((line) => [line.charAt(0), Number(line.slice(2))]                    ));
  }
  /** How common a word is, from 1 to 255, or 0 when it is unknown. */
  frequency(word        )         {
    return Number(this.ask(FREQUENCY, lower(word, this.language)));
  }
  /** The words of the dictionary that fit the touches, best first. */
  suggest(letters               )              {
    return linesOf(this.ask(SUGGEST, tapsOf(letters))).map(candidateOf);
  }
  /** The words of the dictionary and the user that fit the touches and the word before them, best first. */
  rank(letters               , previous               )          {
    const [known, ...lines] = linesOf(this.ask(RANK, rankText(letters, previous)));
    return { found: lines.map(candidateOf), knowsPrevious: known === '1' };
  }
  /** Common words that often follow a word in small letters, or the start of a sentence, best first. */
  nextWords(previous        )           {
    return linesOf(this.ask(NEXT_WORDS, previous));
  }
  /** Sets how often the user wrote these pairs; 0 forgets one. */
  learnPairs(pairs           )       {
    this.ask(LEARN_PAIRS, pairs.map(([hash, times]) => `${hash} ${times}`).join('\n'));
  }
  /** What typed letters can mean in characters, best first; the touches find a typing error. */
  convert(typed        , letters               )               {
    return linesOf(this.ask(CONVERT, `${typed}\t${tapsOf(letters)}`)).map((line) => {
      const [text, used, isRepaired] = line.split('\t');
      return { text, used: Number(used), isRepaired: isRepaired === '1' };
    });
  }
  /** Starts in the background what the same call of rank will ask. */
  prepareRank(letters               , previous               )       {
    this.ask(PREPARE, `${RANK} ${rankText(letters, previous)}`);
  }
  prepareConversion(typed        , letters               )       {
    this.ask(PREPARE, `${CONVERT} ${typed}\t${tapsOf(letters)}`);
  }
  /** False while a prepared answer is still searched for; asking for it then waits. */
  isReady()          {
    return this.ask(IS_READY, '') === '1';
  }
          ownLine(word        )         {
    return `${lower(word, this.language)}\t${word}`;
  }
          spelling(question        , word        )                {
    const spelling = this.ask(question, lower(word, this.language));
    return spelling.length === 0 ? null : spelling;
  }
          ask(question        , text        )         {
    return this.engine.ask(this.number, question, text);
  }
}
return { SENTENCE_START, WordBook };
})();
const part23 = (() => {
/** The options of a finished word, the letters that were typed for it and the word the keyboard would write. */
/** A finished word in the text. */
/** The typed word first and then the others, best first; the index is that of the best one. */
function ownFirst(typed        , bestFirst          )          {
  const words = [...new Set([typed, ...bestFirst])];
  return { words, index: bestFirst.length === 0 ? 0 : words.indexOf(bestFirst[0]) };
}
function chosenWord({ words, index }         )         {
  return words[index];
}
/** The words that an edit left whole: it kept the text up to a position, and joins says that it wrote on without a space. */
function untouched(all           , kept        , joins         )            {
  return all.filter(({ end }) => end < kept || (end === kept && !joins));
}
/** Spaces and the marks of all the languages; a line end or an emoji is none of them. */
const BETWEEN = /^[ -~\u00A0-\u00BF\u060C\u061B\u061F\u0964\u2010-\u205E\u3000-\u301F\uFF01-\uFF65]*$/;
/** True for text without letters that may stand between a word and the cursor while its suggestions show. */
function isBetween(text        )          {
  return BETWEEN.test(text);
}
return { ownFirst, chosenWord, untouched, isBetween };
})();
const part24 = (() => {
const { capitalize, lower, shifted, upper, withoutAccents } = part2;
const { COMPOSERS, finishedKana, katakana, withoutLastJamo } = part21;
const { lastGrapheme } = part3;
const { filesOf, LANGUAGES, USUAL_LETTERS } = part1;
const { letterLayout } = part5;
const { hashOf, timesOf, withoutPair, withPair, withTimes } = part18;
const { SENTENCE_START, WordBook } = part22;
const { isBetween, ownFirst, untouched, chosenWord } = part23;
/** A change at the cursor: remove UTF-16 units before it, then insert text. */
/** What the session knows about the text before the cursor beside the text itself. */
/** Takes an edit back; known is from before the edit. */
/** What the user lets the keyboard do by itself in ordinary text fields. */
/** A committed word: whether it was corrected, and the touches of its letters. */
/** A word that came into the user's dictionary or left it. */
/** Where a session keeps what it learns. */
const TEXT_FIELD             = { correct: true, capitalize: true };
const PLAIN_FIELD             = { correct: false, capitalize: false };
/** Characters before the cursor that a session needs to continue a text. */
const CONTEXT_LENGTH = 256;
const WHOLE_BOARD        = {
  columns: 0, bottomRow: false, numberRow: false, periodKey: false, letters: USUAL_LETTERS,
};
const PUNCTUATION = ['.', ',', '?', '!', ':', ';'];
const CLOSING = '.,?!:;)]}';
/** Chinese marks for the ones on the keys. */
const WIDE_MARKS                                  = {
  ',': '，', '.': '。', '?': '？', '!': '！', ':': '：', ';': '；', '(': '（', ')': '）',
};
const USES_BEFORE_LEARNING = 2;
const VARIANT_COST = 0.11;
/** The dictionary frequency of rude words, which stay as typed. */
const NEVER_SUGGESTED = 1;
/** How much better another word must fit before it replaces a real one. */
const TOUCH_MARGIN = 0.15;
/** The same when the previous word also speaks for the other one. */
const CONTEXT_MARGIN = 0.1;
const VARIANT_MARGIN = 0.1;
const NO_EDIT       = { deleteBefore: 0, insert: '' };
const NO_OPTIONS          = { words: [], index: 0 };
const MOST_UNDO = 50;
/** Older words lose their suggestions. */
const MOST_WRITTEN = 100;
const MOST_OPTIONS = 5;
/** From this dictionary frequency on, a word is common enough to expect a space after it. */
const COMMON = 100;
function isDigit(char        )          {
  return char >= '0' && char <= '9';
}
/** First and last letters or marks of scripts without capitals, without their digits and punctuation. */
const OTHER_LETTERS                     = [
  ['\u0620', '\u065f'], ['\u066e', '\u06d3'], ['\u06d5', '\u06d5'], ['\u0e01', '\u0e3a'], ['\u0e40', '\u0e4e'], ['\u0e81', '\u0ecd'], ['\u0edc', '\u0edf'],
  ['\u0f40', '\u0fbc'], ['\u1000', '\u103f'], ['\u1780', '\u17d3'], ['\u1820', '\u18aa'], ['\u3131', '\u3163'], ['\uac00', '\ud7a3'],
];
/** The last letter of Thai, Lao, Tibetan, Burmese or Khmer text with its vowels and tones, and with the letters stacked above it. */
const LETTER_WITH_MARKS =
  /(?:[\u1000-\u17b3]\u103a?[\u1039\u17d2])*[\u0e01-\u17b3][\u0e31\u0e33-\u0e3a\u0e47-\u0e4e\u0eb1\u0eb3-\u0ebc\u0ec8-\u0ecd\u0f39\u0f71-\u0f84\u0f8d-\u0fbc\u102b-\u103e\u17b6-\u17d3]*$/;
function isOtherLetter(char        )          {
  return OTHER_LETTERS.some(([first, last]) => char >= first && char <= last);
}
/** Accents and Mongolian letter forms that follow their letter as separate characters. */
const FOLLOWING_MARKS = /^[\u0300-\u036f\u180b-\u180e]+/;
function isWordCharacter(char        )          {
  return char.toLowerCase() !== char.toUpperCase() || isOtherLetter(char) || isDigit(char) || char === "'" || char === '’' || FOLLOWING_MARKS.test(char);
}
/** True when a word may contain all these characters. */
function isWord(text        )          {
  return text.length > 0 && lastWord(text) === text && !text.split('').some(isDigit);
}
function lastWord(text        )         {
  let start = text.length;
  while (start > 0 && isWordCharacter(text.charAt(start - 1))) start--;
  return text.slice(start).replace(FOLLOWING_MARKS, '');
}
/** The small letters of a word, the same in every language: I, İ, ı and i are one letter. */
function useKey(word        )         {
  return lower(word, 'tr').replace(/ı/g, 'i');
}
function isInCapitals(word        , language          )          {
  return word.length > 1 && word === upper(word, language);
}
/** Gives a dictionary spelling the capitals of the typed text. */
function matchCase(typed        , word        , language          )         {
  if (isInCapitals(typed, language)) return upper(word, language);
  // Only the start counts: "what I" becomes "What I", "l'Italie" becomes "L'Italie", and "iPhone" stays.
  const first = word.split(/[ '’]/)[0];
  const mixed = first !== lower(first, language);
  return !mixed && typed.charAt(0) !== lower(typed.charAt(0), language) ? capitalize(word, language) : word;
}
function replacement(before        , after        )       {
  let same = 0;
  while (same < before.length && before.charAt(same) === after.charAt(same)) same++;
  return { deleteBefore: before.length - same, insert: after.slice(same) };
}
/** True when a text ends with the first characters of another one. */
function endsWithStartOf(text        , other        )          {
  return other.split('').some((_, last) => text.endsWith(other.slice(0, last + 1)));
}
/** The end of a text that a session keeps, without half an emoji at its start. */
function contextOf(text        )         {
  return text.slice(-CONTEXT_LENGTH).replace(/^[\udc00-\udfff]/, '');
}
/** The end of an inserted text, or null when only the text up to a position was kept and that cuts it. */
function upTo(insertedTo               , kept        )                {
  return insertedTo !== null && insertedTo <= kept ? insertedTo : null;
}
function hasWord(text        )          {
  return text.split('').some(isWordCharacter);
}
/** Turns key actions into text edits. It tracks the text before the cursor, so no action reads the app. */
class Session {
                   engine              ;
                   library         ;
                   memory        ;
                   learned             ;
  /** How often a word was kept, by useKey, because the start of a sentence gives it a capital. */
          uses            = [];
  /** Own words, as they are spelled, that only their uses brought into the dictionary. */
                   learnedByUse = new Set        ();
          book          ;
          shape        = WHOLE_BOARD;
          language           = 'en';
          rules             = TEXT_FIELD;
          habits         = { corrects: true, capitalizes: true, learnsWords: true, readsPrevious: true, suggestsNext: false };
  /** The words of the language are on the phone; asking for that at every touch would be slow. */
          hasWords         ;
  /** The typed letters stand for characters, whose table is on the phone. */
          hasCharacters = false;
          shift        = 'auto';
          before = '';
  /** The position of the first character of before, in the count of Written. */
          origin = 0;
          autoCapital = false;
          letters                = [];
  /** The finished words of this text, oldest first. */
          written            = [];
          lastId = 0;
  /** The finished words that were counted as kept. */
          kept = new Set        ();
          pairs            = [];
  /** The pairs that were counted, by the finished word that ends them. */
          paired = new Map                ();
  /** Words up to this one were written before next words were turned on or off, and are not counted. */
          lastUnpaired = 0;
  /** The mark that the last swipe wrote, which the next one changes. */
          mark                = null;
          undos         = [];
  /** How many characters before the cursor were typed and not finished; only they become characters, because finished text has such letters too. */
          writing = 0;
  /** Where a shortcut's text or a pasted one ends, in the count of Written; right after it nothing is corrected. */
          insertedTo                = null;
  /** The known text that was deleted since the last sync and since the last other edit. */
          gone = '';
  /** The text before the cursor is unknown until the next sync. */
          isLost = false;
  /** Whether the keys showed capitals when the text became unknown. */
          lastLook = false;
  /** before is all the text before the cursor, back to the start of the field. */
          isWhole = false;
          ready                                                                     = null;
  /** The app says that the field has text beside before, such as after the cursor. */
          hasOther = false;
  /** The text of a field that the app has emptied, until the controller takes it. */
          sent                = null;
  constructor(engine              , library         , learned          , memory        ) {
    this.engine = engine;
    this.library = library;
    this.memory = memory;
    this.learned = new Set(learned.map((word) => word.normalize('NFC')));
    this.hasWords = this.missingFiles(this.language).length === 0;
    this.book = this.openBook(this.language, this.hasWords);
  }
  /** Begins at a new cursor position with the text before it. */
  start(before        , rules            )       {
    this.countWritten();
    this.written = [];
    this.kept.clear();
    this.paired.clear();
    this.mark = null;
    this.origin = 0;
    this.rules = rules;
    this.before = contextOf(before);
    this.letters = [];
    this.ready = null;
    this.shift = 'auto';
    this.undos = [];
    this.writing = 0;
    this.insertedTo = null;
    this.isLost = false;
    this.isWhole = false;
    this.autoCapital = false;
  }
  /** Forgets the text before the cursor after a change that the session did not make. */
  loseContext()       {
    this.lastLook = this.looksUpper();
    this.start('', this.rules);
    this.isLost = true;
  }
  /** Releases the dictionaries. */
  close()       {
    this.book.close();
  }
  /** True for fields whose text must not be shown or stored. */
  isPrivate()          {
    return !this.rules.correct;
  }
  /** Compares with the real text before the cursor and starts again when it was changed; hasOther says whether the field has text beside it. */
  sync(before        , hasOther          )       {
    if (!this.isWhole) this.reveal(before);
    const actual = contextOf(before);
    const isSame = this.isWhole ? actual === this.before : (this.before.length > 0 || actual.length === 0) && actual.endsWith(this.before);
    if (isSame) {
      this.origin -= actual.length - this.before.length;
      this.before = actual;
      this.isLost = false;
    } else {
      if (before.length === 0 && hasOther !== true) this.keepSent();
      this.start(actual, this.rules);
    }
    this.isWhole = before.length < CONTEXT_LENGTH;
    this.hasOther = hasOther === true;
    this.gone = '';
  }
  /** Takes the text that came into view because all the known text was deleted; undo stays possible. */
  reveal(before        )       {
    // An app that refused or has not finished the deletions still shows the first of the deleted characters.
    if (this.before.length > 0 || this.gone === '' || endsWithStartOf(before, this.gone)) return;
    this.before = contextOf(before);
    this.origin -= this.before.length;
    this.gone = '';
  }
  /** Remembers the text of a field that the app empties now, if it was all the text. */
          keepSent()       {
    // The app may delete more than the keyboard asked for, such as a selection.
    const isDeleted = this.gone !== '';
    if (this.isWhole && !this.hasOther && !isDeleted && !this.isPrivate()) this.sent = this.before.trim();
  }
  /** The text that was in the field when the app emptied it, as after sending a message; only once, or null. */
  takeSent()                {
    const { sent } = this;
    this.sent = null;
    return sent;
  }
  /** All the text before the cursor, or null when it is private, its start is unknown or other text follows an empty one. */
  wholeText()                {
    const isPlace = this.isWhole && !this.isPrivate() && !(this.hasOther && this.before.length === 0);
    return isPlace ? this.before : null;
  }
  /** Writes a phrase in the place of its beginning, unless the text has changed since the phrase was offered. */
  writePhrase(phrase        , beginning        )       {
    if (this.wholeText() !== beginning) return NO_EDIT;
    if (this.shift !== 'lock') this.shift = 'auto';
    this.letters = [];
    const edit = this.apply(replacement(beginning, phrase));
    if (/\S$/.test(phrase)) this.insertedTo = this.position();
    return edit;
  }
  hasText()          {
    return this.before.length > 0;
  }
  /** The app could delete only the last characters of what the last edit wanted; undo gives those back. */
  shorten(deleted        )       {
    const undo = this.undos.pop();
    if (undo === undefined) return;
    const { edit, known } = undo;
    const kept = edit.insert.slice(0, Math.max(0, edit.insert.length - deleted));
    const gone = edit.insert.slice(kept.length);
    this.change({ deleteBefore: 0, insert: kept });
    this.recall({
      ...known, written: untouched(known.written, this.position(), false), mark: gone === '' ? known.mark : null,
      writing: Math.max(0, known.writing - gone.length),
    });
    this.undos.push({ edit: { deleteBefore: 0, insert: gone }, known });
  }
  /** Uses the key positions of another board shape; typed letters keep their meaning. */
  setShape(shape       )       {
    const { columns, numberRow, letters } = this.shape;
    this.shape = shape;
    const moved = shape.letters[this.language] !== letters[this.language];
    if (shape.columns === columns && shape.numberRow === numberRow && !moved) return;
    this.book.setLayout(letterLayout(this.language, shape));
    this.forgetPositions();
  }
  currentLanguage()           {
    return this.language;
  }
  /** The files of a language that are not on the phone. */
  missingFiles(language          )           {
    return filesOf(language).filter((file) => !this.library.has(file));
  }
  /** True when the words arrived after the language was opened, perhaps through another copy of the keyboard. */
  hasNewWords()          {
    return !this.hasWords && this.missingFiles(this.language).length === 0;
  }
  /** Opens the words of the language again after a download. */
  reload()       {
    this.openLanguage(this.language);
  }
  /** Opens the words of a language and releases those of the last one. */
  setLanguage(language          )       {
    if (language === this.language) return;
    this.openLanguage(language);
  }
          openLanguage(language          )       {
    // Counting can learn a word, which the new book must know.
    this.countWritten();
    // A file that cannot be read stops here, with the last language still whole.
    const hasWords = this.missingFiles(language).length === 0;
    const book = this.openBook(language, hasWords);
    // Letters of another language are finished text for this one.
    const isSame = language === this.language;
    if (!isSame) this.writing = 0;
    // The two ways of writing put different spaces after a choice.
    if (this.hasCharacters || LANGUAGES[language].converts !== null) {
      this.written = [];
      this.mark = null;
      this.undos = this.undos.map(({ edit, known }) => ({ edit, known: { ...known, written: [], mark: null, writing: isSame ? known.writing : 0 } }));
    }
    this.book.close();
    this.book = book;
    this.language = language;
    this.hasWords = hasWords;
    this.hasCharacters = LANGUAGES[language].converts !== null && hasWords;
    this.forgetPositions();
  }
  setHabits({ corrects, capitalizes, learnsWords, readsPrevious, suggestsNext }        )       {
    if (suggestsNext !== this.habits.suggestsNext) this.lastUnpaired = this.lastId;
    if (!learnsWords && this.habits.learnsWords) this.uses = [];
    // Words that were written while words were not learned never count.
    if (learnsWords && !this.habits.learnsWords) this.written.forEach(({ id }) => this.kept.add(id));
    this.habits = { corrects, capitalizes, learnsWords, readsPrevious, suggestsNext };
    this.ready = null;
    if (!suggestsNext) this.forgetPairs();
  }
  /** How often the user kept each word, the newest last. */
  ownUses()            {
    return this.uses;
  }
  knowUses(uses           )       {
    this.uses = uses;
  }
  /** The pairs of words that the user wrote, the newest last. */
  ownPairs()            {
    return this.pairs;
  }
  knowPairs(pairs           )       {
    this.pairs = pairs;
    this.book.learnPairs(pairs);
  }
          forgetPairs()       {
    const hashes = this.pairs.map(([hash]) => hash);
    this.pairs = [];
    this.paired.clear();
    this.tellPairs(hashes);
  }
  /** Gives the engine the counts of these pairs. */
          tellPairs(hashes          )       {
    this.book.learnPairs(hashes.map((hash) => [hash, timesOf(this.pairs, hash)]));
  }
  /** Takes the count of a finished word back when another word takes its place. */
          uncountPair(id        )       {
    const hash = this.paired.get(id);
    if (hash === undefined) return;
    this.paired.delete(id);
    this.pairs = withoutPair(this.pairs, hash);
    this.tellPairs([hash]);
  }
  isCorrecting()          {
    return this.shouldCorrect() && this.hasWords;
  }
  /** True when only the missing words stop the correction. */
  lacksWords()          {
    return this.shouldCorrect() && !this.hasWords;
  }
          shouldCorrect()          {
    return this.habits.corrects && this.canHaveWords();
  }
          canHaveWords()          {
    return this.rules.correct && LANGUAGES[this.language].dictionary !== null;
  }
          knowsWords()          {
    return this.canHaveWords() && this.hasWords;
  }
  /** Characters come from a table that learns no words. */
          isLearning()          {
    return this.habits.learnsWords && !this.hasCharacters && this.isCorrecting();
  }
  isUpper()          {
    return this.shift === 'on' || this.shift === 'lock' || (this.shift === 'auto' && this.startsSentence());
  }
  /** Whether the keys show capitals; unknown text keeps the last look, so that the keys do not blink. */
  looksUpper()          {
    return this.isLost && this.shift === 'auto' ? this.lastLook : this.isUpper();
  }
  isLocked()          {
    return this.shift === 'lock';
  }
  tapShift()       {
    if (this.shift === 'on') this.shift = 'lock';
    else if (this.shift === 'lock') this.shift = 'off';
    else this.shift = this.isUpper() ? 'off' : 'on';
  }
  /** Letters that can follow the unfinished word, with their weights. */
  nextLetters()                      {
    return this.book.nextLetters(this.unfinished());
  }
  /** True when the letters so far are a word that people often write, so that a space may follow; never in passwords. */
  isFinished()          {
    return !this.isPrivate() && this.book.frequency(this.unfinished()) >= COMMON;
  }
  type(letter        , point              , touched        )       {
    const text = this.isUpper() ? shifted(letter, this.language) : letter;
    if (lastWord(this.before).length === 0) this.autoCapital = this.shift === 'auto' && this.isUpper();
    if (this.shift !== 'lock') this.shift = 'auto';
    this.syncLetters();
    this.letters.push({ letter, point, touched });
    // The same letters touched at other places can mean another word.
    this.ready = null;
    const { composes } = LANGUAGES[this.language];
    if (this.isPrivate()) return this.apply({ deleteBefore: 0, insert: text });
    const word = this.unfinished();
    return this.rewrite(composes === null ? word + text : COMPOSERS[composes](word.normalize('NFC'), text));
  }
  typeSymbol(symbol        )       {
    if (this.hasCharacters && !this.isPrivate()) return this.typeWideSymbol(symbol);
    const afterCommit = this.rules.correct && this.before.endsWith(' ') && lastWord(this.before.slice(0, -1)).length > 0;
    return this.apply({ deleteBefore: afterCommit && CLOSING.includes(symbol) ? 1 : 0, insert: symbol });
  }
  /** Chinese marks finish the pinyin before them; an apostrophe separates its syllables. */
          typeWideSymbol(symbol        )       {
    const isWaiting = this.hasUnconverted();
    if (isWaiting && symbol === '-' && this.writesKana()) return this.rewrite(`${finishedKana(this.unfinished())}ー`);
    if (isWaiting && symbol === "'") return this.rewrite(this.writesKana() ? finishedKana(this.unfinished()) : `${this.unfinished()}'`);
    const mark = this.wideMark(symbol);
    return isWaiting ? this.commit(mark) : this.apply({ deleteBefore: 0, insert: mark });
  }
          wideMark(symbol        )         {
    if (symbol === '.' && isDigit(this.before.slice(-1))) return symbol;
    return symbol === ',' && this.writesKana() ? '、' : WIDE_MARKS[symbol] ?? symbol;
  }
          writesKana()          {
    return LANGUAGES[this.language].converts === 'kana';
  }
  /** True while typed pinyin waits for its characters. */
  hasUnconverted()          {
    return this.hasCharacters && !this.isPrivate() && this.wordAtCursor() === null && this.unfinished().length > 0;
  }
  /** True while the word before the cursor waits for its correction. */
  isWriting()          {
    return this.mark === null && this.wordAtCursor() === null && this.unfinished().length > 0;
  }
  /** Puts a new form of the unfinished word in its place. */
          rewrite(word        )       {
    const edit = replacement(this.unfinished(), word);
    const writing = Math.max(0, this.writing - edit.deleteBefore) + edit.insert.length;
    const applied = this.apply(edit);
    this.writing = writing;
    return applied;
  }
  /** The word before the cursor; where letters become characters, only those that wait for that. */
          unfinished()         {
    if (this.isAfterInserted()) return '';
    if (!this.hasCharacters) return lastWord(this.before);
    const { converts } = LANGUAGES[this.language];
    const typed = this.before.slice(Math.max(0, this.before.length - this.writing));
    if (converts === 'kana') return typed;
    const letters = typed.match(converts === 'zhuyin' ? /[\u3105-\u3129][\u3105-\u3129ˊˇˋ˙']*$/ : /[A-Za-z][A-Za-z']*$/);
    return letters === null ? '' : letters[0];
  }
  /** Inserts an emoji or a shortcut's text as it is. */
  insert(text        )       {
    const edit = this.apply({ deleteBefore: 0, insert: text });
    this.insertedTo = this.position();
    return edit;
  }
          isAfterInserted()          {
    return this.insertedTo === this.position();
  }
  /** The run of text before the cursor up to the last space, such as an address for a new shortcut. */
  lastRun()         {
    if (this.isPrivate()) return '';
    const text = this.before.trimEnd();
    return text.slice(Math.max(text.lastIndexOf(' '), text.lastIndexOf('\n')) + 1);
  }
  /** Corrects the word and adds a space; after a space it adds punctuation. */
  swipeRight()       {
    if (this.isPrivate() || this.isAfterInserted()) return this.apply({ deleteBefore: 0, insert: ' ' });
    if (this.unfinished().length > 0) return this.commit(' ');
    // Only the one space after a word or mark makes room for a mark; more spaces and line ends stay.
    if (!this.hasCharacters && /\S $/.test(this.before)) return this.punctuate(this.before.slice(0, -1));
    return this.apply({ deleteBefore: 0, insert: ' ' });
  }
  finishWord()       {
    const edit = this.unfinished().length > 0 && !this.isPrivate() ? this.commit('') : NO_EDIT;
    this.countWritten();
    return edit;
  }
  /** Shows the next (1) or the previous (-1) option up to the last one; an unfinished word becomes the best one (1) or stays as typed (-1). */
  cycle(direction        )       {
    if (this.isPrivate()) return NO_EDIT;
    if (this.mark !== null) return this.writeMark(this.mark, this.mark + direction);
    const word = this.wordAtCursor();
    if (word !== null) return this.choose(word, word.choice.index + direction);
    const typed = this.unfinished();
    if (typed.length === 0) return NO_EDIT;
    return direction === 1 ? this.commit(' ') : this.pick(this.options().words.lastIndexOf(typed));
  }
  /** True when the option with this number is the finished word in the text. */
  isWritten(index        )          {
    return this.finished()?.index === index;
  }
  /** Moves a finished word that stayed as typed into or out of the dictionary. */
  teach()                          {
    const word = this.ownAtCursor();
    return word === null ? null : this.toggle(word);
  }
  /** Moves a finished word that stayed as typed into the dictionary; one that is there stays. Without the words of the language every word would look new. */
  addWritten()                          {
    if (!this.knowsWords()) return null;
    const word = this.ownAtCursor();
    return word === null || this.isTaught(word.choice.typed) ? null : this.toggle(word);
  }
  /** The finished word before the cursor if it stayed as typed. */
          ownAtCursor()                 {
    const word = this.mark === null ? this.wordAtCursor() : null;
    if (word === null || this.hasCharacters) return null;
    const { words, index, typed } = word.choice;
    const isOwn = words[index] === typed || (lower(words[index], this.language) === lower(typed, this.language) && this.isTaught(typed));
    return isOwn ? word : null;
  }
  /** The finished word that the bar shows and swipes up and down change, or null. */
  finished()                {
    return this.mark === null ? this.wordAtCursor()?.choice ?? null : null;
  }
  /** The finished word before the cursor when only spaces and marks follow it. */
          wordAtCursor()                 {
    const word = this.written[this.written.length - 1];
    if (word === undefined || word.end - chosenWord(word.choice).length < this.origin) return null;
    const tail = this.textAfter(word);
    return isBetween(tail) && !hasWord(tail) ? word : null;
  }
          textAfter({ end }         )         {
    return this.before.slice(end - this.origin);
  }
          position()         {
    return this.origin + this.before.length;
  }
          toggle({ id, choice }         )                          {
    const { typed, best, isAutoCapital } = choice;
    const taught = this.spellOwn(typed);
    if (taught !== null) {
      this.forget(taught);
      // This use of the word is not counted, so that it is learned only after two more.
      this.kept.add(id);
      return { word: taught, isAdded: false };
    }
    if (!this.needsTeaching(typed, best) || !this.learn(typed, isAutoCapital)) return null;
    return { word: this.learnedWords()[0], isAdded: true };
  }
  backspace()       {
    // Only a syllable that is being written comes apart.
    const last = this.before.slice(-1);
    const isWriting = LANGUAGES[this.language].composes === 'hangul' && this.writing > 0 && isOtherLetter(last);
    this.letters.pop();
    if (isWriting) {
      const left = withoutLastJamo(last);
      const edit = this.apply({ deleteBefore: 1, insert: left });
      this.writing = left.length;
      return edit;
    }
    return this.apply({ deleteBefore: Math.max(1, lastGrapheme(this.before).length), insert: '' });
  }
  deleteWord()       {
    this.letters = [];
    const text = this.before.trimEnd();
    const spaces = this.before.length - text.length;
    let length = this.deletable(text);
    if (length === 0) while (length < text.length && CLOSING.includes(text.charAt(text.length - 1 - length))) length++;
    if (length === 0) length = lastGrapheme(text).length;
    const edit = this.apply({ deleteBefore: Math.max(1, spaces + length), insert: '' });
    this.autoCapital = false;
    return edit;
  }
  /** The letters of the last word; without spaces between words only the last letter with its marks. */
          deletable(text        )         {
    if (LANGUAGES[this.language].joinsWords) return (text.match(LETTER_WITH_MARKS) ?? [''])[0].length;
    return this.unfinished().length || lastWord(text).length;
  }
  /** Takes back the last edit; the text before the cursor must not have changed since. */
  undo()       {
    const undo = this.undos.pop();
    if (undo === undefined) return NO_EDIT;
    this.letters = [];
    this.change(undo.edit);
    this.recall(undo.known);
    return undo.edit;
  }
          recall({ written, mark, writing, insertedTo, autoCapital }           )       {
    this.written = written;
    this.mark = mark;
    this.writing = writing;
    this.insertedTo = insertedTo;
    this.autoCapital = autoCapital;
  }
  /** Tells the session that the app went to a new line. */
  newLine()       {
    this.change({ deleteBefore: 0, insert: '\n' });
    this.undos = [];
  }
  /** Writes one of the options instead of the current one or the unfinished word. */
  pick(index        )       {
    if (this.hasUnconverted()) return this.pickCharacters(index);
    if (this.mark !== null) return this.writeMark(this.mark, index);
    const word = this.wordAtCursor();
    if (word !== null) return this.choose(word, index);
    const { words, index: best } = this.options();
    if (words[index] === undefined) return NO_EDIT;
    return this.write({ words, index, typed: lastWord(this.before), best: words[best], isAutoCapital: this.autoCapital }, ' ', words[index]);
  }
  /** Finishes the unfinished word with a choice; meant is as in finish. */
          write(choice        , ending        , meant               )       {
    return this.finish(choice, choice.typed, ending, meant);
  }
  /** Puts the chosen word in the place of the letters before the cursor and reports it; meant has the letters that the touches were for, or null when they are unknown. */
          finish(choice        , letters        , ending        , meant               )       {
    this.memory.committed({ corrected: meant !== choice.typed, touches: meant === null ? [] : this.touchesOf(meant) });
    const previous = this.wordBefore(letters);
    const edit = this.apply(replacement(letters, chosenWord(choice) + ending));
    // A word that stays as typed changes no text, but it is finished.
    this.writing = 0;
    this.lastId++;
    this.written = [...this.written.slice(1 - MOST_WRITTEN), { id: this.lastId, choice, previous, end: this.position() - ending.length, isOpen: true }];
    return edit;
  }
  /** Words that may come next, best first, or none while the bar has something else to say about the last word. */
  nextWords()           {
    if (!this.habits.suggestsNext || !this.knowsWords() || this.hasCharacters || this.mark !== null || /\S$/.test(this.before)) return [];
    const word = this.wordAtCursor();
    const previous = this.wordBefore('');
    if (previous === null || (word !== null && !this.isSettled(word.choice))) return [];
    return this.book.nextWords(previous.normalize('NFC')).map((next) => this.withCapitals(next));
  }
  /** Writes a word and a space if it is still one of the next words. */
  writeNext(word        )       {
    if (!this.nextWords().includes(word)) return NO_EDIT;
    const isAutoCapital = this.shift === 'auto' && this.isUpper();
    if (this.shift !== 'lock') this.shift = 'auto';
    this.letters = [];
    return this.finish({ words: [word], index: 0, typed: word, best: word, isAutoCapital }, '', ' ', word);
  }
          withCapitals(word        )         {
    if (this.isLocked()) return upper(word, this.language);
    return this.isUpper() ? capitalize(word, this.language) : word;
  }
  /** True for a known word that stands in the text as it was typed. */
          isSettled(choice        )          {
    const [written, typed] = [chosenWord(choice), choice.typed].map((word) => lower(word, this.language));
    return written === typed && !this.needsTeaching(choice.typed, choice.best);
  }
  /** Characters for only the first letters leave the other letters as pinyin. */
          pickCharacters(index        )       {
    const typed = this.unfinished();
    const all = this.conversions(typed);
    const picked = all[index];
    if (index > all.length) return NO_EDIT;
    if (picked !== undefined && picked.used < typed.length) {
      this.letters = this.letters.slice(picked.used);
      const rest = typed.slice(picked.used).replace(/^['ˊˇˋ˙]/, '');
      const edit = this.apply(replacement(typed, picked.text + rest));
      this.writing = rest.length;
      return edit;
    }
    const { words, index: best } = this.wholeWords(all, typed);
    const text = picked === undefined ? typed : picked.text;
    return this.write({ words, index: words.indexOf(text), typed, best: words[best], isAutoCapital: this.autoCapital }, this.gapAfter(text, typed), picked?.isRepaired === true ? null : typed);
  }
          conversions(typed        )               {
    if (!this.hasCharacters) return [];
    this.syncLetters();
    const found = this.book.convert(this.convertible(typed), this.letters);
    if (!this.writesKana()) return found;
    return [...found, ...[finishedKana(typed), katakana(finishedKana(typed))].map((text) => ({ text, used: typed.length, isRepaired: false }))];
  }
          convertible(typed        )         {
    return this.writesKana() ? finishedKana(typed) : lower(typed, this.language);
  }
  /** What all the letters can mean, after the letters themselves. */
          wholeWords(all              , typed        )          {
    return ownFirst(typed, all.filter(({ used }) => used === typed.length).map(({ text }) => text));
  }
  /** Characters have no space after them, and Latin letters among them do. */
          gapAfter(word        , typed        )         {
    return !this.hasCharacters || (word === typed && /[a-z]$/i.test(word)) ? ' ' : '';
  }
  /** The words that swipes and taps can write, with the number of the one that is written or would be next. */
  options()          {
    if (this.isPrivate()) return NO_OPTIONS;
    if (this.mark !== null) return { words: PUNCTUATION, index: this.mark };
    const word = this.wordAtCursor();
    if (word !== null) return { words: word.choice.words, index: word.choice.index };
    const typed = this.unfinished();
    if (this.hasUnconverted()) return { words: [...this.conversions(typed).map(({ text }) => text), typed], index: 0 };
    return typed.length === 0 ? NO_OPTIONS : this.optionsFor(typed);
  }
  /** Starts the search for the next options in the background. */
  prepare()       {
    const typed = this.unfinished();
    if (typed.length === 0 || this.mark !== null || this.wordAtCursor() !== null) return;
    if (this.hasUnconverted()) {
      this.syncLetters();
      this.book.prepareConversion(this.convertible(typed), this.letters);
    } else if (this.isRanked(typed) && !this.isRankedNow(typed, this.previousWord(typed))) {
      this.syncLetters();
      this.book.prepareRank(this.letters, this.previousWord(typed));
    }
  }
  /** False while a search runs; asking for the options then waits for it. */
  isPrepared()          {
    return this.book.isReady();
  }
          startsSentence()          {
    if (!this.rules.capitalize || !this.habits.capitalizes || this.isLost || !LANGUAGES[this.language].capitalizes) return false;
    const before = this.before.replace(/[¿¡]+$/, '');
    const text = before.trimEnd();
    if (text.length === 0 || before.endsWith('\n')) return true;
    return text.length < before.length && '.!?'.includes(text.charAt(text.length - 1));
  }
          commit(ending        )       {
    if (this.hasUnconverted()) return this.commitCharacters(ending);
    // A word that lost only its space was counted before.
    if (this.wordAtCursor() !== null) return ending === '' ? NO_EDIT : this.apply({ deleteBefore: 0, insert: ending });
    const typed = lastWord(this.before);
    const options = this.optionsFor(typed);
    const best = chosenWord(options);
    return this.write({ ...options, typed, best, isAutoCapital: this.autoCapital }, ending, best);
  }
          commitCharacters(ending        )       {
    const typed = this.unfinished();
    const all = this.conversions(typed);
    const options = this.wholeWords(all, typed);
    const best = chosenWord(options);
    const isRepaired = all.length > 0 && all[0].isRepaired;
    const end = ending === ' ' ? this.gapAfter(best, typed) : ending;
    return this.write({ ...options, typed, best, isAutoCapital: this.autoCapital }, end, isRepaired ? null : typed);
  }
  /** The touches of a word when each of them stands for one of its letters. */
          touchesOf(word        )                    {
    const letters = lower(word, this.language).split('');
    if (letters.length !== this.letters.length) return [];
    return this.letters.flatMap(({ touched }, i) => (touched === undefined ? [] : [{ letter: letters[i], touched }]));
  }
          punctuate(text        )       {
    const current = PUNCTUATION.indexOf(text.charAt(text.length - 1));
    if (current >= 0) return this.writeMark(current, current + 1);
    const edit = this.apply({ deleteBefore: 1, insert: `${PUNCTUATION[0]} ` });
    this.mark = 0;
    return edit;
  }
  /** Puts the mark with this number, counted around the ends, in the place of the current one. */
          writeMark(current        , option        )       {
    const next = (option + PUNCTUATION.length) % PUNCTUATION.length;
    const edit = this.apply(replacement(`${PUNCTUATION[current]} `, `${PUNCTUATION[next]} `));
    this.mark = next;
    return edit;
  }
  /** Writes the option with this number in the place of the word; marks after it stay. */
          choose(word         , option        )       {
    const { id, choice } = word;
    const { words, index, typed } = choice;
    if (option === index || words[option] === undefined) return NO_EDIT;
    this.uncountPair(id);
    // A word that was counted as kept and is replaced now was not kept.
    if (this.kept.delete(id)) this.uncount(typed);
    const others = this.written.slice(0, -1);
    // Undo brings the word back, and then it counts again.
    this.written = [...others, { ...word, isOpen: true }];
    const old = this.textAfter(word);
    const isPlain = old === '' || old === this.gapAfter(words[index], typed);
    const tail = isPlain ? this.gapAfter(words[option], typed) : old;
    const edit = this.apply(replacement(words[index] + old, words[option] + tail));
    this.written = [...others, { ...word, choice: { ...choice, index: option }, end: this.position() - tail.length, isOpen: true }];
    return edit;
  }
  /** True for a word that the keyboard does not know or would replace. */
          needsTeaching(word        , best        )          {
    return !this.isKnown(word) || lower(best, this.language) !== lower(word, this.language);
  }
  /** Counts the words that are finished; a word that a later swipe changes is counted again only if it was not kept yet. */
          countWritten()       {
    this.countUses();
    this.written.filter(({ isOpen }) => isOpen).forEach((word) => this.countPair(word));
    this.written = this.written.map((word) => (word.isOpen ? { ...word, isOpen: false } : word));
  }
  /** Counts the finished words that were kept; a later swipe can still take the last one back. */
  countUses()       {
    this.written.filter(({ isOpen }) => isOpen).forEach(({ id, choice }) => this.count(id, choice));
  }
  /** A word that is kept as typed often enough is learned. */
          count(id        , choice        )       {
    const word = chosenWord(choice);
    if (!this.isLearning() || word !== choice.typed || this.kept.has(id) || !this.isCounted(word, choice.best)) return;
    this.kept.add(id);
    const uses = this.usesOf(word) + 1;
    this.setUses(word, uses);
    if (uses >= USES_BEFORE_LEARNING && this.learn(word, choice.isAutoCapital)) this.learnedByUse.add(this.learnedWords()[0]);
  }
  /** True for a word that its uses can teach; one with digits may be a secret. */
          isCounted(word        , best        )          {
    return !word.split('').some(isDigit) && this.needsTeaching(word, best) && !this.isAccentChoice(word, best);
  }
  /** Takes back one use, and the learning that needed it. */
          uncount(word        )       {
    const uses = Math.max(0, this.usesOf(word) - 1);
    const own = this.spellOwn(word);
    if (own !== null && this.learnedByUse.has(own) && uses < USES_BEFORE_LEARNING) this.forget(own);
    this.setUses(word, uses);
  }
  /** Counts a word with the one before it; numbers may be secrets and stay out. */
          countPair({ id, choice, previous }         )       {
    const pair = `${previous} ${lower(chosenWord(choice), this.language)}`.normalize('NFC');
    const isLearned = this.habits.suggestsNext && this.habits.learnsWords && this.knowsWords() && !this.hasCharacters;
    if (!isLearned || previous === null || id <= this.lastUnpaired || this.paired.has(id) || pair.split('').some(isDigit)) return;
    const hash = hashOf(pair);
    this.paired.set(id, hash);
    this.pairs = withPair(this.pairs, hash);
    this.tellPairs([hash]);
  }
  /** True when only accents differ and they have no keys: "esta" and "está" are both right, each in its place. */
          isAccentChoice(word        , best        )          {
    return LANGUAGES[this.language].extras !== '' && withoutAccents(word) === withoutAccents(best);
  }
          usesOf(word        )         {
    return timesOf(this.uses, hashOf(useKey(word)));
  }
          setUses(word        , uses        )       {
    this.uses = withTimes(this.uses, hashOf(useKey(word)), uses);
  }
  /** The words learned from the user, newest first. */
  learnedWords()           {
    return [...this.learned].reverse();
  }
  forget(word        )       {
    this.learned.delete(word);
    this.setUses(word, 0);
    this.book.forget(word);
    this.ready = null;
    this.memory.learned([...this.learned]);
  }
          learn(word        , isAutoCapital         )          {
    if (this.isPrivate() || word.split('').some(isDigit) || this.isTaught(word)) return false;
    // In a word in capitals the first one was meant too.
    const hasOwnCapital = !isAutoCapital || isInCapitals(word, this.language);
    this.add((hasOwnCapital ? word : lower(word.charAt(0), this.language) + word.slice(1)).normalize('NFC'));
    return true;
  }
  /** Adds a word to the user's dictionary exactly as it is written; it replaces the same word with other capitals. */
  add(word        )       {
    const taught = this.book.spellOwn(word);
    // The engine comes first, because every start fails with a stored word that it refuses.
    this.book.learn([word]);
    if (taught !== null) {
      this.learned.delete(taught);
      if (taught !== word) this.book.forget(taught);
    }
    this.learned.add(word);
    this.learnedByUse.delete(word);
    this.ready = null;
    this.memory.learned([...this.learned]);
  }
          openBook(language          , hasWords         )           {
    const tables = hasWords ? this.tables(language) : { dictionary: null, pairs: null, characters: null };
    const book = new WordBook(this.engine, tables, language, letterLayout(language, this.shape));
    try {
      book.learn([...this.learned]);
      book.learnPairs(this.pairs);
    } catch (error) {
      book.close();
      throw error;
    }
    return book;
  }
          tables(language          )             {
    const { dictionary, pairs, converts } = LANGUAGES[language];
    return {
      dictionary: dictionary === null ? null : this.library.dictionary(dictionary),
      pairs: pairs === null ? null : this.library.pairs(pairs),
      characters: converts === null ? null : this.library.characters(language),
    };
  }
          forgetPositions()       {
    this.letters = this.letters.map(({ letter }) => ({ letter, point: null }));
    this.ready = null;
  }
          isTaught(word        )          {
    return this.spellOwn(word) !== null;
  }
  /** The user's spelling of a word; own words are kept with whole letters. */
          spellOwn(word        )                {
    return this.book.spellOwn(word.normalize('NFC'));
  }
          isKnown(word        )          {
    return (this.spellKnown(word) ?? this.spellCut(word)) !== null;
  }
          spellKnown(word        )                {
    const learned = this.spellOwn(word);
    return learned === null ? this.book.spell(word.normalize('NFC'), LANGUAGES[this.language].joinsNouns) : learned;
  }
  /** A known word with an apostrophe at its end, as in "un po'" or "the dogs' food". */
          spellCut(word        )                {
    const known = word.endsWith("'") && word.length > 2 ? this.spellKnown(word.slice(0, -1)) : null;
    if (known === null) return null;
    // The more frequent word was meant: "can't" for "cant'", but "dogs'" and not "dog's".
    const moved = `${known.slice(0, -1)}'${known.slice(-1)}`;
    return this.book.frequency(moved) > this.book.frequency(known) ? null : `${known}'`;
  }
          optionsFor(typed        )          {
    const previous = this.previousWord(typed);
    if (this.ready === null || !this.isRankedNow(typed, previous)) this.ready = { word: typed, previous, options: this.rank(typed, previous) };
    return this.ready.options;
  }
          isRankedNow(typed        , previous               )          {
    return this.ready?.word === typed && this.ready.previous === previous;
  }
          isRanked(typed        )          {
    return this.isCorrecting() && !typed.split('').some(isDigit);
  }
  /** The word that helps to correct the one that is typed now, as in wordBefore. */
          previousWord(typed        )                {
    return this.habits.readsPrevious ? this.wordBefore(typed) : null;
  }
  /** The word before the one that is typed now, the start of a sentence, or null when neither is known. */
          wordBefore(typed        )                {
    if (this.isLost) return null;
    const all = this.before.slice(0, this.before.length - typed.length);
    const text = all.trimEnd();
    if (text.length === 0 || all.slice(text.length).includes('\n') || '.!?¿¡'.includes(text.charAt(text.length - 1))) return SENTENCE_START;
    const word = lower(lastWord(text.replace(/[,;:]$/, '')), this.language);
    return word.length === 0 ? null : word;
  }
          rank(typed        , previous               )          {
    if (!this.isRanked(typed)) return ownFirst(typed, []);
    this.syncLetters();
    const { found, margin } = this.candidatesAfter(previous);
    const words = found.slice(0, MOST_OPTIONS).map(({ word }) => (LANGUAGES[this.language].joinsNouns ? this.joinNouns(word) : word));
    const known = this.spellKnown(typed) ?? this.spellCut(typed);
    if (known !== null && !this.isReplaceable(found, known, margin)) words.unshift(known);
    const cased = words.map((word) => matchCase(typed, word, this.language));
    // A word whose accents are separate characters looks the same as its spelling in the list, so it stays.
    return ownFirst(typed, cased.map((word) => (word === typed.normalize('NFC') ? typed : word)));
  }
  /** The words that fit the touches, best first, and how much better one must be to replace a real word. */
          candidatesAfter(previous               )                                         {
    const { found, knowsPrevious } = this.book.rank(this.letters, previous);
    return { found, margin: knowsPrevious ? CONTEXT_MARGIN : TOUCH_MARGIN };
  }
  /** German writes two nouns as one word: "Haus Tür" is "Haustür". */
          joinNouns(words        )         {
    const parts = words.split(' ');
    const areNouns = parts.length === 2 && parts.every((part) => part.charAt(0) !== part.charAt(0).toLowerCase());
    return areNouns ? parts[0] + parts[1].toLowerCase() : words;
  }
  /** A word that the user taught is never replaced. */
          isReplaceable(found             , known        , margin        )          {
    return !this.isTaught(known) && (this.isBetterVariant(found, known) || this.isMistouched(found, known, margin));
  }
  /** True for pairs such as "wont" and "won't", or "Strasse" and "Straße", where the rarer one is a shortcut. */
          isBetterVariant(found             , known        )          {
    const typed = found.find((candidate) => candidate.word === known);
    if (typed === undefined || found[0] === typed) return false;
    // Without a key for an accent, plain letters do not say that the plain word was meant.
    const isPlainForced = found[0].word.includes('ß') || LANGUAGES[this.language].extras !== '';
    const margin = isPlainForced ? 0 : VARIANT_MARGIN;
    return found[0].cost <= VARIANT_COST && found[0].score + margin < typed.score;
  }
  /** True when a real word was hit by accident: the touches fit another word clearly better, as in "fore" for "ford". */
          isMistouched(found             , known        , margin        )          {
    const isListed = this.book.frequency(known) > NEVER_SUGGESTED;
    if (!isListed || found.length === 0 || found[0].word === known) return false;
    const typed = found.find((candidate) => candidate.word === known);
    return typed === undefined || found[0].score + margin < typed.score;
  }
  /** Drops touch positions that no longer belong to the word before the cursor. */
          syncLetters()       {
    const word = lower(this.unfinished(), this.language).normalize('NFC');
    if (this.letters.map((typed) => typed.letter).join('') === word) return;
    this.letters = word.split('').map((letter) => ({ letter, point: null }));
  }
          apply(edit      )       {
    const removed = this.before.slice(Math.max(0, this.before.length - edit.deleteBefore));
    const { written, mark, writing, insertedTo, autoCapital } = this;
    const back       = { deleteBefore: edit.insert.length, insert: removed, removed: edit.insert };
    this.undos = [...this.undos.slice(1 - MOST_UNDO), { edit: back, known: { written, mark, writing, insertedTo, autoCapital } }];
    this.change(edit);
    return { ...edit, removed };
  }
          change(edit      )       {
    const kept = this.before.slice(0, Math.max(0, this.before.length - edit.deleteBefore));
    const text = kept + edit.insert;
    this.isWhole = this.isWhole && text.length < CONTEXT_LENGTH;
    const joins = !this.hasCharacters && isWordCharacter(edit.insert.charAt(0));
    this.written = untouched(this.written, this.origin + kept.length, joins);
    this.insertedTo = upTo(this.insertedTo, this.origin + kept.length);
    const isKnown = edit.insert.length === 0 && edit.deleteBefore <= this.before.length;
    this.gone = isKnown ? this.before.slice(kept.length) + this.gone : '';
    this.mark = null;
    this.before = contextOf(text);
    this.origin += text.length - this.before.length;
    this.writing = edit.insert.length > 0 ? 0 : Math.max(0, this.writing - edit.deleteBefore);
    // The keyboard may close before the next word is finished.
    if (edit.insert.length > 0) this.countWritten();
  }
}
return { TEXT_FIELD, PLAIN_FIELD, CONTEXT_LENGTH, isWord, Session };
})();
const part25 = (() => {
const { withoutAccents } = part2;
const { EMOJI_GROUPS } = part6;
/** Words that people type for emoji whose Unicode names say something else. */
const MEANINGS = new Map(Object.entries          ({
  angry: ['enraged', 'angry', 'pouting'], beach: ['beach', 'umbrella on ground'], bike: ['bicycle'], bye: ['waving hand'], car: ['automobile', 'car'],
  coffee: ['hot beverage'], congrats: ['party', 'clapping', 'confetti'], cool: ['sunglasses', 'cool'], dance: ['dancing'], flex: ['flexed'],
  football: ['soccer', 'football'], funny: ['joy', 'rolling on the floor'], good: ['thumbs up', 'ok hand'], gym: ['lifting weights', 'flexed'],
  haha: ['joy', 'laughing'], happy: ['smiling', 'grinning'], hello: ['waving hand'], hey: ['waving hand'], hi: ['waving hand'], home: ['house'],
  heart: ['red heart', 'heart'], hug: ['open hands', 'hugging'], lol: ['joy', 'laughing'], love: ['red heart', 'love', 'hearts'], no: ['thumbs down', 'cross mark', 'no'],
  please: ['folded hands', 'pleading'], poop: ['pile of poo'], run: ['running'], sad: ['crying', 'frowning', 'sad'], sick: ['unwell', 'nauseated'],
  sleep: ['sleeping', 'sleepy', 'zzz'], smile: ['smiling', 'grinning'], smiley: ['smiling', 'grinning'], sorry: ['pleading', 'folded hands'],
  summer: ['sun', 'beach'], thanks: ['folded hands'], travel: ['airplane', 'luggage'], turkey: ['turkey', 'turkiye'], tv: ['television'], uk: ['united kingdom'],
  usa: ['united states'], wow: ['open mouth', 'astonished', 'exploding'], xmas: ['christmas'], yes: ['thumbs up', 'check mark'],
}));
const NO_MATCH = Infinity;
/** How much sooner a name comes that begins with the word or its first meaning. */
const START = 2;
/** How far a name is from the query: whole words come before beginnings of words, and short names before long ones. */
function distance(name        , query          )         {
  const all = ` ${name} `;
  const meanings = query.map((word) => MEANINGS.get(word) ?? [word]);
  if (!meanings.every((words) => words.some((word) => all.includes(` ${word}`)))) return NO_MATCH;
  const isWhole = meanings.every((words) => words.some((word) => all.includes(` ${word} `)));
  const isStart = meanings.some(([best]) => all.startsWith(` ${best} `));
  return name.split(' ').length + (isWhole ? 0 : name.length) - (isStart ? START : 0);
}
/** The emoji whose English names fit, those that the user used last first; without a query only the last used ones. */
function findEmoji(text        , recent          , most        )           {
  const query = withoutAccents(text).split(' ').filter((word) => word.length > 0);
  if (query.length === 0) return recent.slice(0, most);
  const all = EMOJI_GROUPS.flatMap(({ emojis, names }) => emojis.map((emoji, at) => ({ emoji, far: distance(names[at], query) })));
  const found = all.filter(({ far }) => far < NO_MATCH).sort((a, b) => a.far - b.far).map(({ emoji }) => emoji);
  return [...recent.filter((emoji) => found.includes(emoji)), ...found.filter((emoji) => !recent.includes(emoji))].slice(0, most);
}
return { findEmoji };
})();
const part26 = (() => {
/** The settings that have a title and an explanation, by the names of their rows. */
/** Why the words of a language did not come. */
/** What the bar above the keys says; {} stands for a word, a key or a theme. */
/** What the shells write on their own views. */
/** Every text of the keyboard in one language. */
function filled(text        , value        )         {
  return text.split('{}').join(value);
}
return { filled };
})();
const part27 = (() => {
const { GestureReader } = part0;
const { actionFace, facesOf, shorten, shortcutLabel } = part12;
const { meantPoint, withTouches } = part7;
const { shifted } = part2;
const { downloadsOf, megabytes } = part14;
const { chosenLanguages, LANGUAGES } = part1;
const { actionIcon, EMOJI_ICONS } = part4;
const { placesOf } = part15;
const { kept } = part16;
const { canCount, hasPhrase, isPhrase, stopsOf, withPhrase } = part17;
const { hashOf, hasMost, timesOf, withMost, withPair } = part18;
const { aimedKey, centerOf, emojiLayout, gridLayout, keyAt, letterLayout, moreSymbolLayout, symbolLayout } = part5;
const {
  ADD_WORD, BACK_TO_EMOJI, BACK_TO_SETTINGS, changed, CHOOSE_TAB, DONE, languagesPage, NEW_SHORTCUT, OPEN_APP, OPEN_CLIPS, OPEN_LANGUAGES, OPEN_PHRASES, PIN_TEXT, phraseOf, phrasesPage, OPEN_STATISTICS, OPEN_THEMES, OPEN_WORDS, settingsPage, settingsTab, startLanguageOf, startPage, statisticsPage, themeOf, themesPage, wordOf, wordsPage,
} = part20;
const { isWord } = part24;
const { chosenWord } = part23;
const {
  ACTION_NAMES, feelOf, isSameScreen, letterRows, liftHeight, NAVIGATION_SPACE, panelShape, recentDays, startedIn, stripHeight, TALLEST_PANEL, tallestRow, toned, WIDE, withChosenLanguage, withClip, withRecentEmoji, withWord,
} = part11;
const { findEmoji } = part25;
const { filled } = part26;
const { themeTitle } = part19;
const { barColors, groupOf, HUE_STEP, paletteFor, sheetOf } = part10;
/** The app side of the keyboard: a HarmonyOS input client or a test field. */
/** The sounds that a key can make. */
/** The keys on which a swipe to the left goes on deleting. */
const SWEPT                = ['letter', 'space', 'extra'];
/** What the emoji panel shows besides the groups of emoji. */
/** The place for the emoji among the keys, in vp from the left end and the first row of the board. */
/** The action button at the right end of the bar; touches on it have a negative y. */
/** The enlarged letter above the finger, in vp from the top left of the board; it may reach into the bar. */
/** The field at the top of the strip that shows what the user looks for; the strip has the found emoji below it. */
/** Everything the screen draws; sizes are in vp, left and right are free space beside the keys. */
const REPEAT_MILLISECONDS = 55;
/** Slower than letters, because an emoji is harder to write again. */
const DELETE_MILLISECONDS = 90;
/** How often the keyboard looks whether a search has ended. */
const SEARCH_MILLISECONDS = 4;
const ONE_HAND_SPACE = 0.2;
const BOX_ROW_HEIGHT = 44;
const BOX_GAP = 3;
/** Pages and boxes may cover this much of the screen. */
const TALLEST_BOARD = 0.58;
const BOX_LAYERS          = ['clips', 'characters'];
/** The layers with places that belong to no key. */
const GAP_LAYERS          = [...BOX_LAYERS, 'emoji'];
/** The height that the pages take when the screen has room. */
const PANEL_HEIGHTS                                 = { settings: 460, words: 460, phrases: 460, statistics: 460, languages: 460, themes: 460, start: 360 };
/** Pages whose settings change the keys; they stand above the keys on a screen with room for them. */
const PREVIEW_LAYERS          = ['settings', 'languages', 'themes', 'start'];
const TALLEST_PAGE = 360;
/** Has two rows. */
const TALLEST_START_PAGE = 230;
const SHORTEST_PAGE = 180;
const LOWEST_PREVIEW_ROW = 28;
const SEARCH_FIELD_HEIGHT = 40;
const FOUND_HEIGHT = 46;
const MOST_FOUND = 8;
const EMPTY         = { columns: 1, rows: 1, keys: [] };
const ACTION_WIDTH = 52;
const ACTION_KEY      = { kind: 'action', label: 'action', x: 0, y: 0, w: 1 };
const MARKS = ['.', ',', '?', '!', ':', ';', '-', '…'];
const POP_UP_HEIGHT = 44;
const POP_UP_WIDTH = 44;
const MOST_BAR_SHORTCUTS = 6;
/** The layers that write into the text field, in the order of swipes to the right on shift. */
const TYPING_LAYERS          = ['letters', 'symbols', 'moreSymbols'];
/** The keys that change what the other keys write. */
const TURNS_KEYS            = ['layer', 'page'];
const NEEDS_KEY                    = ['press', 'tap', 'swipe', 'hold'];
const ENDS_PRESS                    = ['swipe', 'twoFingers', 'release'];
/** The gestures that mean the key aimed at; the others mean the key under the finger. */
const TOUCHES                    = ['press', 'tap'];
/** What another finger does with these comes after the mark of the held full stop key. */
const EDITS_TEXT            = ['letter', 'digit', 'extra', 'period', 'space', 'back'];
/** The gestures that vibrate when they take effect; every touch vibrates when it goes down. */
const FELT                    = ['press', 'swipe', 'twoFingers', 'hold', 'raise'];
const CLICKS                                  = { letter: 'letter', digit: 'letter', period: 'letter', back: 'delete' };
/** The rows of the settings that open another panel. */
const PANELS                                 = {
  [OPEN_THEMES]: 'themes', [OPEN_WORDS]: 'words', [OPEN_STATISTICS]: 'statistics', [OPEN_CLIPS]: 'clips', [OPEN_PHRASES]: 'phrases', [OPEN_LANGUAGES]: 'languages', [BACK_TO_SETTINGS]: 'settings',
  [BACK_TO_EMOJI]: 'emoji', [DONE]: 'letters',
};
const PASTE = 'Paste';
const DONE_BOX                                   = { kind: 'setting', label: 'Done' };
/** The actions that work while a new shortcut waits for its key. */
const KEEPS_TEXT               = ['emoji', 'symbols', 'language', 'clipboard', 'dictionary', 'settings', 'hide'];
const THEME_HINTS                                         = { color: 'nextColour', photo: 'nextPhoto' };
/** What the bar offers without a word; none of these has a key of its own. */
const TOOLS               = ['emoji', 'undo', 'clipboard', 'settings'];
const SHOWN_OPTIONS = 3;
const NO_OPTIONS          = { words: [], index: 0 };
/** After these a file is asked for again when the user chooses its language or the keyboard starts anew. */
const MOST_FAILURES = 3;
const FLASH_MILLISECONDS = 1500;
const CORRECTION_MILLISECONDS = 900;
/** The width of a letter at the smallest size that is easy to read. */
const NAME_LETTER_WIDTH = 7;
/** Something the bar offers in the place of the options, with what a tap does. */
const SHOWN_OFFERS = 3;
/** How often a sentence is sent before the bar offers to pin it. */
const SENT_BEFORE_ASKING = 3;
const PHRASE_LABEL_LENGTH = 16;
const QUESTION_LABEL_LENGTH = 22;
function labelsOf(offers         )           {
  return offers.map(({ label }) => label);
}
/** The options that fit in the bar, moved so that the chosen one is among them. */
function shown({ words, index }         )          {
  const start = Math.max(0, index - SHOWN_OPTIONS + 1);
  return { words: words.slice(start, start + SHOWN_OPTIONS), index: index - start };
}
/** Connects touches to session actions, sends the edits to the host and reports what to draw. */
class Controller {
                   session         ;
                   host      ;
                   schedule          ;
                   draw                      ;
                   gestures               ;
                   texts       ;
          settings          ;
          screen         = { width: 360, height: 780, halfFolded: false };
  /** The first reported screen is drawn even when it equals the assumed one. */
          hasScreen = false;
          shape            ;
          isSystemDark = false;
          layer        = 'letters';
          layout        ;
          pressed             = null;
          options          = NO_OPTIONS;
  /** The finished word whose options are in the bar, or null while the word is not written yet. */
          drawnWord                = null;
  /** The finger that moves towards a swipe. */
          lean              = null;
  /** The word that the last swipe up or down chose; the next one goes on from every key. */
          cycled                = null;
  /** Next words and phrases; they take the place of the options. */
          offers          = [];
  /** A sentence that the bar offers to pin. */
          asked                = null;
          notice = '';
          isPeeking = false;
          page              = null;
  /** The chosen tab of the pages that have tabs. */
          tabs                                                        = { settings: 0 };
          emoji                                  = null;
  /** The other letter of the held key, written when the finger lifts. */
          heldLetter                = null;
  /** The chosen mark while the full stop key is held. */
          mark                = null;
          isShortcutHeld = false;
  /** The words that the current sweep deleted after its first one. */
          swept = 0;
  /** The text that waits for the key of its new shortcut. */
          assigning                = null;
  /** A word for the dictionary that is written in the bar and never in the text. */
          spelling                                            = null;
  /** What the user looks for among the emoji, and the emoji that fit. */
          search                                           = null;
  /** The files with words that are on their way. */
                   fetching = new Set        ();
  /** How often a file did not arrive since the keyboard started, and why it did not the last time. */
                   failures = new Map                                                 ();
          cancelFlash = ()       => {};
  /** Says for a short time what the last correction replaced and by what. */
          correctionName                                          = null;
          cancelRepeat = ()       => {};
          cancelRank = ()       => {};
                   faceSettings = kept((
    theme           , scheme                    , hue        , keyLayout                       , action            , shortcuts                       ,
    icons                   ,
  )               => ({ theme, scheme, hue, keyLayout, action, shortcuts, icons }));
                   palette = kept((settings              , isSystemDark         , hasBoxes         )          => {
    const look = paletteFor(settings, isSystemDark);
    return hasBoxes ? { ...look, gap: Math.max(BOX_GAP, look.gap) } : look;
  });
                   sheet = kept(sheetOf);
                   barColors = kept(barColors);
                   scene = kept((
    texts       , settings              , isSystemDark         , language          , hasLetters         , showsShortcuts         ,
    isUpper         , isLocked         , isCorrecting         , emojiGroup        , isPrivate         ,
  )        => ({ texts, settings, isSystemDark, language, hasLetters, showsShortcuts, isUpper, isLocked, isCorrecting, emojiGroup, isPrivate }));
                   faces = kept(facesOf);
                   layouts                              = {
    letters: () => letterLayout(this.session.currentLanguage(), this.shape),
    symbols: () => symbolLayout(this.session.currentLanguage(), this.shape),
    moreSymbols: () => moreSymbolLayout(this.shape),
    emoji: () => emojiLayout(letterLayout(this.session.currentLanguage(), this.shape), EMOJI_ICONS.length),
    settings: () => this.keysUnderPage(),
    themes: () => this.keysUnderPage(),
    clips: () => this.clipBoxes(),
    characters: () => this.characterBoxes(),
    words: () => EMPTY,
    phrases: () => EMPTY,
    statistics: () => EMPTY,
    languages: () => this.keysUnderPage(),
    start: () => this.keysUnderPage(),
  };
                   pages                                     = {
    settings: () => this.settingsPage(),
    themes: () => themesPage(this.settings, this.tabs.themes ?? 0, this.isSystemDark, this.texts),
    statistics: () => statisticsPage(this.settings, this.session.learnedWords().length, this.host.now(), this.texts),
    words: () => wordsPage(this.session.learnedWords(), this.texts),
    phrases: () => phrasesPage(this.settings.phrases, this.texts),
    languages: () => languagesPage(this.settings, this.texts),
    start: () => this.startPage(),
  };
                   notices                                       = {
    themes: () => this.themeNotice(this.settings.theme),
    clips: () => this.texts.notices.clips,
  };
                   taps                                                 = {
    letter: (key, at) => this.tapLetter(key, at),
    back: () => this.host.edit(this.session.backspace()),
    shift: () => this.session.tapShift(),
    page: () => this.turnSymbols(),
    space: () => this.pressSpace(),
    layer: () => this.show(this.showsLetters() ? 'symbols' : 'letters'),
    action: () => this.actions[this.settings.action](),
    clip: (key) => this.host.edit(this.session.insert(key.label)),
    character: (key) => this.pickCharacters(this.layout.keys.indexOf(key)),
    paste: () => this.host.paste(),
    setting: () => this.leave(),
    digit: (key) => this.host.edit(this.session.typeSymbol(key.label)),
    period: () => this.host.edit(this.session.typeSymbol('.')),
    extra: (key) => this.tapExtra(key.label),
    emojiGroup: (key) => this.jumpTo(Number(key.label)),
    search: () => this.startSearch(),
  };
  /** The rows of pages that start something. */
                   starts                                      = {
    [NEW_SHORTCUT]: () => this.startShortcut(),
    [ADD_WORD]: () => this.startSpelling(),
    [OPEN_APP]: () => this.host.openApp?.(),
    [PIN_TEXT]: () => this.pinText(),
  };
                   actions                                 = {
    agent: () => { this.notice = this.texts.notices.agent; },
    enter: () => this.enter(),
    emoji: () => this.show('emoji'),
    symbols: () => this.show(this.showsLetters() ? 'symbols' : 'letters'),
    undo: () => this.undo(),
    language: () => this.changeLanguage(),
    clipboard: () => this.show('clips'),
    dictionary: () => this.show('words'),
    settings: () => this.show('settings'),
    hide: () => this.host.hide(),
  };
                   swipes                                                                     = {
    letter: (key, direction) => this.swipeKeys(key, direction),
    space: (key, direction) => this.swipeKeys(key, direction),
    extra: (key, direction) => this.swipeKeys(key, direction),
    back: (_key, direction) => this.swipeBack(direction),
    shift: (_key, direction) => this.swipeShift(direction),
    page: (_key, direction) => this.swipeShift(direction),
    layer: (_key, direction) => this.swipeLayer(direction),
    action: (_key, direction) => { if (direction === 'up') this.show('clips'); },
  };
                   holds                                       = {
    shift: () => this.toggleCorrection(),
    page: () => this.toggleCorrection(),
    back: () => {
      if (this.emoji !== null) this.repeatDelete();
      else this.isPeeking = this.showsLetters();
    },
    space: () => { this.notice = this.texts.notices.talk; },
    layer: () => this.show('settings'),
    action: () => this.show('settings'),
    period: () => { this.mark = 0; },
  };
  constructor(session         , host      , texts       , settings          , schedule          , draw                      ) {
    this.session = session;
    this.host = host;
    this.texts = texts;
    this.settings = withChosenLanguage(settings);
    this.schedule = schedule;
    this.draw = draw;
    session.setLanguage(this.settings.language);
    session.knowPairs(this.settings.ownPairs);
    session.knowUses(this.settings.ownUses);
    this.shape = panelShape(settings, this.screen);
    this.layout = letterLayout(session.currentLanguage(), this.shape);
    const canRaise = (at       )          => this.showsLetters() && this.keyUnder(at).kind === 'letter';
    this.gestures = new GestureReader(schedule, canRaise, (gesture) => this.onGesture(gesture));
  }
  /** Phones often report the same screen again during a touch, which must go on. */
  setScreen(screen        )       {
    if (this.hasScreen && isSameScreen(screen, this.screen)) return;
    this.hasScreen = true;
    this.dropTouches();
    this.screen = screen;
    this.rebuild();
    this.refresh();
  }
  setSystemDark(isDark         )       {
    if (isDark === this.isSystemDark) return;
    this.isSystemDark = isDark;
    if (this.layer === 'themes') this.show(this.layer);
    this.refresh();
  }
  /** Shows the keys that fit a new text field. */
  open(layer       )       {
    this.dropTouches();
    this.assigning = null;
    this.spelling = null;
    this.search = null;
    this.notice = '';
    this.correctionName = null;
    // A message that was sent just before still counts, but the question belongs to its field.
    this.countSent();
    this.asked = null;
    this.drawOptions(NO_OPTIONS);
    if (layer === 'themes') this.tabs.themes = groupOf(this.settings.theme);
    if (this.session.hasNewWords()) this.session.reload();
    this.show(layer === 'letters' && this.asksLanguage() ? 'start' : layer);
    if (this.pageHeight() > 0) this.drawOptions(this.session.options());
    this.needWords(this.session.currentLanguage());
    this.refresh();
  }
  down(id        , x        , y        , time        )       {
    this.gestures.down(id, { x, y }, time);
  }
  move(id        , x        , y        )       {
    this.gestures.move(id, { x, y });
  }
  up(id        )       {
    this.gestures.up(id);
  }
  cancel()       {
    this.dropTouches();
  }
  /** A tap on a page: an option of a setting, or 0 for a row without options. */
  choose(row        , option        )       {
    this.feedback('other');
    const word = wordOf(row);
    const phrase = phraseOf(row);
    const panel = PANELS[row];
    const first = startLanguageOf(row);
    const start = this.starts[row];
    const theme = themeOf(row);
    if (word !== undefined) {
      this.session.forget(word);
      this.show('words');
    } else if (row === CHOOSE_TAB) {
      this.tabs[this.layer] = option;
      this.show(this.layer);
    } else if (theme !== undefined) this.tapTheme(theme);
    else if (phrase !== undefined) this.changeSettings({ ...this.settings, phrases: this.settings.phrases.filter((other) => other !== phrase) });
    else if (panel !== undefined) this.open(panel);
    else if (first !== undefined) this.startIn(first);
    else if (start !== undefined) start();
    else this.changeSettings(changed(this.settings, row, option) ?? this.settings);
    this.refresh();
  }
  /** A tap in the emoji panel. */
  pickEmoji(emoji        )       {
    this.feedback('letter');
    this.count('emoji');
    // The open panel keeps its order, so that the next tap hits what it aims at.
    if (!this.session.isPrivate()) this.settings = withRecentEmoji(this.settings, emoji);
    this.host.edit(this.session.insert(toned(emoji, this.settings.skinTone)));
  }
  /** The user scrolled the grid of emoji, which now starts in this group. */
  scrolledTo(group        )       {
    if (this.emoji === null || this.emoji.group === group) return;
    this.emoji = { ...this.emoji, group };
    this.refresh();
  }
          jumpTo(group        )       {
    const isEmpty = group === 0 && this.emoji?.recent.length === 0;
    if (this.emoji !== null && !isEmpty) this.emoji = { ...this.emoji, group, jumps: this.emoji.jumps + 1 };
  }
  photoChosen(path        )       {
    this.changeSettings({ ...this.withTheme('photo'), photo: path });
    this.refresh();
  }
  /** Inserts a text from the clipboard; keep is false for fields whose content must not be stored. */
  pasted(text        , keep         )       {
    this.host.edit(this.session.insert(text));
    if (keep) this.changeSettings(withClip(this.settings, text));
    this.refresh();
  }
  /** The files are stored; the language in use may have been waiting for them. */
  wordsArrived(names          )       {
    names.forEach((name) => this.fetching.delete(name));
    this.session.reload();
    this.tell('wordsReady');
  }
  wordsFailed(names          , reason              )       {
    for (const name of names) {
      this.fetching.delete(name);
      const last = this.failures.get(name);
      this.failures.set(name, { count: last === undefined ? 1 : last.count + 1, reason });
    }
    this.tell(reason);
  }
          asksLanguage()          {
    return !this.settings.hasChosenLanguage && this.phoneLanguage() !== 'en' && !this.session.isPrivate();
  }
          phoneLanguage()           {
    return this.host.phoneLanguage ?? 'en';
  }
          startPage()       {
    const language = this.phoneLanguage();
    const missing = this.session.missingFiles(language);
    return startPage(language, missing.length > 0 ? megabytes(downloadsOf(missing)) : '', this.texts);
  }
          startIn(language          )       {
    this.changeSettings(startedIn(this.settings, language));
    this.askAgain(language);
    this.show('letters');
  }
  /** The user chose the language, perhaps after allowing access or finding a network. */
          askAgain(language          )       {
    this.session.missingFiles(language).forEach((name) => this.failures.delete(name));
    this.needWords(language);
  }
  /** Fetches the words of a language once; until they arrive its keys work without correction. */
          needWords(language          )       {
    const names = this.session.missingFiles(language).filter((name) => !this.fetching.has(name) && this.canRetry(name));
    if (names.length === 0) return;
    names.forEach((name) => this.fetching.add(name));
    this.notice = this.fetchingNotice(language);
    this.host.fetchWords(downloadsOf(names));
  }
          canRetry(name        )          {
    const last = this.failures.get(name);
    return last === undefined || last.count < MOST_FAILURES;
  }
          fetchingNotice(language          )         {
    return filled(this.texts.notices.fetching, LANGUAGES[language].name);
  }
  /** What happens with the words that the language in use lacks. */
          missingNotice()         {
    const language = this.session.currentLanguage();
    const missing = this.session.missingFiles(language);
    if (missing.some((name) => this.fetching.has(name))) return this.fetchingNotice(language);
    const failure = missing.map((name) => this.failures.get(name)).find((found) => found !== undefined);
    return failure === undefined ? '' : this.texts.notices[failure.reason];
  }
  /** What a bar for suggestions says while the keyboard cannot correct and has no choice of words to show. */
          idleNotice({ words }         )         {
    if (this.settings.bar !== 'suggestions' || this.search !== null || !this.showsLetters()) return '';
    const isIdle = words.length === 0 || (words.length === 1 && this.session.finished() !== null);
    return isIdle && this.session.lacksWords() ? this.missingNotice() : '';
  }
  tell(name            )       {
    this.say(this.texts.notices[name]);
  }
  say(notice        )       {
    this.correctionName = null;
    this.notice = notice;
    this.refresh();
  }
  wordFinished({ corrected, touches }        )       {
    if (this.settings.learnsTouch) {
      const meant = touches.flatMap(({ letter, touched }) => this.meantTouch(letter, touched));
      this.settings = { ...this.settings, touch: withTouches(this.settings.touch, meant) };
    }
    this.count('words');
    if (!this.session.isPrivate()) this.settings = { ...this.settings, days: withWord(this.settings.days, this.host.now()) };
    if (corrected) this.count('corrected');
  }
          meantTouch(letter        , touched       )               {
    const gap = ({ x, y }       )         => (x - touched.x) ** 2 + (y - touched.y) ** 2;
    const centers = this.layout.keys.filter((key) => key.kind === 'letter' && key.label === letter).map(centerOf);
    const [center] = centers.sort((a, b) => gap(a) - gap(b));
    return center === undefined ? [] : [{ letter, touched, center }];
  }
  /** Counts nothing in private fields, because the number of letters says how long a password is. */
          count(name              )       {
    if (this.session.isPrivate()) return;
    const counts = { ...this.settings.counts, [name]: this.settings.counts[name] + 1 };
    this.settings = { ...this.settings, counts };
  }
  /** Stops everything that waits; the session is closed after this. */
  close()       {
    this.dropTouches();
    this.cancelRepeat();
    this.cancelRank();
    this.cancelFlash();
  }
  /** Stores the statistics; the shell calls this when the keyboard closes. */
  save()       {
    this.session.countUses();
    this.settings = { ...this.settings, days: recentDays(this.settings.days, this.host.now()), ownPairs: this.session.ownPairs(), ownUses: this.keptUses(this.settings) };
    this.host.save(this.settings);
  }
  refresh()       {
    const free = this.screen.width * ONE_HAND_SPACE;
    const { theme, scheme, hue, keyLayout, action, shortcuts, icons } = this.settings;
    const settings = this.faceSettings(theme, scheme, hue, keyLayout, action, shortcuts, icons);
    const palette = this.palette(settings, this.isSystemDark, BOX_LAYERS.includes(this.layer));
    const scene = this.scene(
      this.texts, settings, this.isSystemDark, this.session.currentLanguage(), this.showsLetters(), this.isPeeking || this.assigning !== null,
      this.looksUpper(), this.session.isLocked(), this.session.isCorrecting(), this.markedGroup(), this.session.isPrivate(),
    );
    const options = this.barOptions();
    this.draw({
      palette,
      sheet: this.sheet(palette),
      photo: this.settings.photo,
      layout: this.layout,
      faces: this.faces(this.layout, palette, scene),
      pressed: this.pressed === ACTION_KEY ? null : this.pressed,
      options,
      notice: this.shownNotice(options),
      bar: placesOf(this.barOf(options), this.barColors(palette)),
      popUp: this.popUp(),
      left: this.settings.hand === 'right' ? free : 0,
      right: this.settings.hand === 'left' ? free : 0,
      stripHeight: this.search === null ? this.stripHeight() : SEARCH_FIELD_HEIGHT + FOUND_HEIGHT,
      boardHeight: this.boardHeight(),
      bandRow: this.bandRow(),
      lift: liftHeight(this.settings, this.screen, this.boardHeight()),
      action: this.hasActionInBar() ? { face: actionFace(palette, scene), width: ACTION_WIDTH, isPressed: this.pressed === ACTION_KEY } : null,
      page: this.page,
      pageHeight: this.pageHeight(),
      emoji: this.shownEmoji(),
      search: this.search === null ? null : { text: this.search.text, height: SEARCH_FIELD_HEIGHT },
      labels: this.texts.labels,
    });
    this.cancelRank();
    this.cancelRank = this.schedule(() => this.rank(), 0);
  }
          settingsPage()       {
    const page = settingsPage(this.settings, this.session.learnedWords().length, this.host.now(), this.texts, this.host.openApp !== undefined);
    return settingsTab(page, this.tabs.settings, this.texts);
  }
          stripHeight()         {
    return stripHeight(this.settings, this.screen);
  }
          barOf(options         )      {
    return {
      lean: this.lean, notice: this.shownNotice(options), options, isWritten: this.drawnWord !== null || !this.session.isWriting(),
      hasArrows: this.showsSwipes(), isSearch: this.search !== null, lesson: this.lesson(), tools: this.tools(), isPrivate: this.session.isPrivate(),
    };
  }
  /** True while the bar has nothing to say about a word. */
          isIdle()          {
    return this.showsSwipes() && this.layer === 'letters' && !this.session.isPrivate();
  }
          lesson()         {
    return this.isIdle() && this.settings.corrects && !this.settings.hasSwiped ? this.texts.lesson : '';
  }
          tools()         {
    if (!this.isIdle()) return [];
    const { settings: { action }, keys } = this.texts;
    // The clipboard opens with its Paste button, whose name is short enough for a quarter of the bar in every language.
    const labelOf = (name            )         => (name === 'clipboard' ? keys.pasteButton : action.options[ACTION_NAMES.indexOf(name)]);
    return TOOLS.map((name) => ({ label: labelOf(name), icon: actionIcon(name, this.settings.icons) }));
  }
          shownNotice(options         )         {
    if (this.emoji !== null) return this.texts.labels.emojiGroups[this.emoji.group];
    return this.request() ?? (this.notice || this.idleNotice(options));
  }
  /** What the bar asks for or spells; it wins over messages, because nothing else shows it. */
          request()                {
    const { notices } = this.texts;
    if (this.spelling !== null) return this.spelling.word.length > 0 ? filled(notices.newWord, this.spelling.word) : notices.spell;
    if (this.assigning !== null) return this.assigning.length > 0 ? filled(notices.tapKey, this.assigning) : notices.tapToRemove;
    return null;
  }
  /** Passwords show no pop-ups, because people nearby can read them. */
          popUp()               {
    const key = this.pressed;
    if (key?.kind !== 'letter' || !this.showsLetters() || !this.settings.popUps || this.session.isPrivate()) return null;
    const unit = this.keysWidth() / this.layout.columns;
    const width = Math.max(POP_UP_WIDTH, key.w * unit);
    const middle = this.keysLeft() + (key.x + key.w / 2) * unit;
    const above = key.y * (this.boardHeight() / this.layout.rows) - POP_UP_HEIGHT;
    return {
      label: this.looksUpper() ? shifted(this.heldLetter ?? key.label, this.session.currentLanguage()) : this.heldLetter ?? key.label,
      left: Math.min(this.screen.width - width, Math.max(0, middle - width / 2)),
      top: Math.max(-this.stripHeight(), above),
      width,
      height: POP_UP_HEIGHT,
    };
  }
          bandRow()         {
    if (!this.settings.highlightsRow || this.emoji !== null) return -1;
    return this.layout.keys.some(({ kind }) => kind === 'digit' || kind === 'extra') ? 2 : 1;
  }
  /** True while the words of the bar are those that a swipe writes. */
          showsSwipes()          {
    return this.search === null && this.mark === null && this.showsWords() && !this.showsOffers();
  }
          barOptions()          {
    if (this.search !== null) return { words: this.search.found.map((emoji) => toned(emoji, this.settings.skinTone)), index: -1 };
    if (this.mark !== null) return { words: MARKS, index: this.mark };
    if (this.showsShortcutBar()) return { words: this.barShortcuts().map(([, shortcut]) => shortcutLabel(shortcut, this.texts)), index: -1 };
    if (this.showsOffers()) return { words: labelsOf(this.offers), index: -1 };
    return this.showsWords() ? this.named(shown(this.options)) : NO_OPTIONS;
  }
  /** The name of a correction goes first. */
          showsOffers()          {
    return this.offers.length > 0 && this.correctionName === null && this.showsWords();
  }
          showsWords()          {
    return this.settings.bar === 'suggestions' && this.writesText();
  }
  /** The name of a correction stands in the place of its word, so that a tap can still choose the others. */
          named({ words, index }         )          {
    const name = this.correctionName;
    if (name === null || this.session.finished() !== name.choice) return { words, index };
    return { words: words.map((word, i) => (i === index ? name.text : word)), index };
  }
          showsShortcutBar()          {
    return this.settings.bar === 'shortcuts' && this.writesText() && this.mark === null;
  }
  /** Undo and the user's texts first, because the edit actions are easy to remember. */
          barShortcuts()                       {
    const all = Object.entries(this.settings.shortcuts);
    const rank = ([, { kind }]                    )         => ['undo', 'text', 'action'].indexOf(kind);
    return all.sort((a, b) => rank(a) - rank(b)).slice(0, MOST_BAR_SHORTCUTS);
  }
  /** A tap on the bar: writes the suggestion or uses the shortcut that is drawn there, after the keys touched before. */
  tapBar(index        )       {
    if (this.spelling !== null || this.assigning !== null || this.mark !== null || this.emoji !== null) return;
    const use = this.barOptions().words.length > 0 ? this.drawnInBar(index) : this.toolAt(index);
    this.gestures.completeOpen();
    this.writeHeldLetter();
    use();
    this.refresh();
  }
          toolAt(index        )             {
    const isShown = this.isIdle() && this.lesson() === '' && this.shownNotice(NO_OPTIONS) === '';
    const tool = isShown ? TOOLS[index] : undefined;
    return () => { if (tool !== undefined) this.actions[tool](); };
  }
          drawnInBar(index        )             {
    if (this.search !== null) {
      const emoji = this.search.found[index];
      return () => { if (emoji !== undefined) this.pickEmoji(emoji); };
    }
    if (this.showsShortcutBar()) {
      const shortcut = this.barShortcuts()[index]?.[1];
      return () => this.useShortcut(shortcut);
    }
    const offer = this.offers[index];
    return this.showsOffers() ? () => offer?.use() : this.drawnOption(index);
  }
          drawnOption(index        )             {
    const { drawnWord } = this;
    const drawn = shown(this.options);
    const word = drawn.words[index];
    if (word === undefined) return () => {};
    if (drawnWord === null || index !== drawn.index) return () => this.pickWord(word);
    return () => { if (this.session.finished() === drawnWord) this.teachWord(); };
  }
  /** The words can have changed since they were drawn. */
          pickWord(word        )       {
    const index = this.session.options().words.indexOf(word);
    if (index >= 0 && !this.session.isWritten(index)) this.writeWord(() => this.session.pick(index));
  }
  /** Ranks after the key is drawn, so the correction is ready before the swipe that uses it; the keys never wait for it. */
          rank()       {
    this.session.prepare();
    if (!this.session.isPrepared()) {
      this.cancelRank = this.schedule(() => this.rank(), SEARCH_MILLISECONDS);
      return;
    }
    this.countSent();
    const [options, offers] = [this.session.options(), this.findOffers()];
    const isSame = options.index === this.options.index && options.words.join(' ') === this.options.words.join(' ')
      && labelsOf(offers).join('\n') === labelsOf(this.offers).join('\n');
    this.drawOptions(options);
    this.offers = offers;
    if (!isSame) this.refresh();
  }
  /** Counts a sentence that was sent, and asks once whether to pin it. */
          countSent()       {
    const sent = this.session.takeSent();
    const { pinsPhrases, phrases } = this.settings;
    if (sent === null || !pinsPhrases || !canCount(sent) || hasPhrase(phrases, sent)) return;
    const hash = hashOf(sent.toLowerCase());
    const sentences = withPair(this.settings.sentences, hash);
    this.settings = { ...this.settings, sentences };
    if (timesOf(sentences, hash) >= SENT_BEFORE_ASKING && !hasMost(sentences, hash)) this.asked = sent;
  }
  /** What the bar offers now, the most useful first. */
          findOffers()          {
    const next = this.session.nextWords().map((word)        => ({ label: word, use: () => this.writeWord(() => this.session.writeNext(word)) }));
    const text = this.settings.pinsPhrases ? this.session.wholeText() : null;
    if (text !== '') this.asked = null;
    if (text === null) return next;
    if (text === '') return this.asked === null ? [...this.pinned(), ...next].slice(0, SHOWN_OFFERS) : this.question(this.asked);
    const stops = this.settings.phrases.map((phrase) => stopsOf(phrase, text)).find(([first]) => first !== undefined);
    return stops === undefined ? next : stops.map((stop) => this.phraseOffer(stop.label, stop.text, text));
  }
          pinned()          {
    return this.settings.phrases.map((phrase) => this.phraseOffer(shorten(phrase, PHRASE_LABEL_LENGTH), phrase, ''));
  }
          phraseOffer(label        , phrase        , beginning        )        {
    return { label, use: () => this.host.edit(this.session.writePhrase(phrase, beginning)) };
  }
          question(sentence        )          {
    const { ask, refuse } = this.texts.phrases;
    // A question that is drawn is not asked again.
    if (this.showsWords()) this.settings = { ...this.settings, sentences: withMost(this.settings.sentences, hashOf(sentence.toLowerCase())) };
    return [
      { label: filled(ask, shorten(sentence, QUESTION_LABEL_LENGTH)), use: () => this.pin(sentence) },
      { label: refuse, use: () => { this.asked = null; } },
    ];
  }
          pin(phrase        )       {
    this.asked = null;
    this.changeSettings({ ...this.settings, phrases: withPhrase(this.settings.phrases, phrase) });
    this.flash(filled(this.texts.notices.pinned, shorten(phrase, QUESTION_LABEL_LENGTH)), FLASH_MILLISECONDS);
  }
  /** Pins the text before the cursor. */
          pinText()       {
    const text = this.session.wholeText();
    this.show('letters');
    if (text !== null && isPhrase(text.trim())) this.pin(text.trim());
    else this.flash(this.texts.notices.writePhrase, FLASH_MILLISECONDS);
  }
          drawOptions(options         )       {
    this.options = options;
    this.offers = [];
    this.drawnWord = this.session.finished();
  }
          hasActionInBar()          {
    return !this.settings.bottomRow && this.settings.barAction && this.search === null && this.writesText();
  }
  /** True while the keys write into the text field, also below a page. */
          writesText()          {
    return TYPING_LAYERS.includes(this.layer) || this.pageHeight() > 0;
  }
          showsLetters()          {
    return this.layer === 'letters' || this.pageHeight() > 0;
  }
          keysUnderPage()         {
    return this.pageHeight() > 0 ? letterLayout(this.session.currentLanguage(), this.shape) : EMPTY;
  }
  /** The height of the page above the keys, or 0 when it covers them. */
          pageHeight()         {
    const preview = this.preview();
    return preview === null ? 0 : preview.page;
  }
  /** Shares the panel between a page of settings and the keys, whose rows get lower where the screen is short; null without room for both. */
          preview()                                        {
    if (!PREVIEW_LAYERS.includes(this.layer)) return null;
    const letters = this.lettersHeight();
    const around = this.stripHeight() + liftHeight(this.settings, this.screen, letters) + NAVIGATION_SPACE;
    const room = Math.floor(this.screen.height * TALLEST_PANEL - around);
    const rows = letterRows(this.shape);
    const [lowest, highest] = [rows * LOWEST_PREVIEW_ROW, room - SHORTEST_PAGE];
    if (highest < lowest) return null;
    // Every key height shrinks by the same factor, so that a change of it shows.
    const tallest = rows * tallestRow(this.settings, this.screen);
    const keys = Math.max(Math.min(lowest, letters), letters * Math.min(1, highest / tallest));
    return { page: Math.min(this.layer === 'start' ? TALLEST_START_PAGE : TALLEST_PAGE, Math.max(SHORTEST_PAGE, Math.floor(room - keys))), keys };
  }
          boardHeight()         {
    const preview = this.preview();
    if (preview !== null) return preview.keys;
    const wanted = PANEL_HEIGHTS[this.layer];
    if (wanted !== undefined) {
      return Math.max(this.lettersHeight(), Math.min(wanted, this.screen.height * TALLEST_BOARD - this.stripHeight()));
    }
    if (BOX_LAYERS.includes(this.layer)) {
      const room = this.screen.height * TALLEST_BOARD - this.stripHeight();
      return Math.max(this.lettersHeight(), Math.min(this.layout.rows * BOX_ROW_HEIGHT, room));
    }
    return this.lettersHeight();
  }
          rebuild()       {
    this.shape = panelShape(this.settings, this.screen);
    this.session.setLanguage(this.settings.language);
    this.session.setShape(this.shape);
    this.session.setHabits(this.settings);
    this.gestures.setFeel(feelOf(this.settings));
    this.show(this.layer);
  }
          show(layer       )       {
    this.layer = layer;
    // A panel over the keys leaves none to choose.
    if (!TYPING_LAYERS.includes(layer)) this.assigning = null;
    this.layout = this.layouts[layer]();
    this.page = this.pages[layer]?.() ?? null;
    if (layer !== 'emoji') this.emoji = null;
    else this.emoji ??= this.emojiPanel();
    const notice = this.notices[layer]?.();
    if (notice !== undefined) this.notice = notice;
    // A page moves or covers the keys under fingers that are still down.
    if (this.page !== null) this.dropTouches();
  }
  /** A panel is at least as high as the letters, so that opening a short one does not move the keyboard. */
          panelOf(columns        , boxes                                    )         {
    const layout = gridLayout(columns, boxes);
    return { ...layout, rows: Math.max(layout.rows, Math.floor(this.lettersHeight() / BOX_ROW_HEIGHT)) };
  }
          lettersHeight()         {
    return letterRows(this.shape) * this.shape.rowHeight;
  }
          clipBoxes()         {
    const clips = this.settings.clips.map((label) => ({ kind: 'clip'         , label }));
    return this.panelOf(this.isWide() ? 3 : 2, [{ kind: 'paste', label: PASTE }, ...clips, DONE_BOX]);
  }
  /** Everything that the typed pinyin can mean, in the order of the bar. */
          characterBoxes()         {
    const words = this.session.options().words.map((label) => ({ kind: 'character'         , label }));
    return this.panelOf(this.isWide() ? 9 : 5, [...words, DONE_BOX]);
  }
  /** Stays open while pinyin is left. */
          pickCharacters(index        )       {
    this.host.edit(this.session.pick(index));
    this.show(this.session.hasUnconverted() ? 'characters' : 'letters');
  }
          emojiPanel()                           {
    const { emojis, skinTone } = this.settings;
    return { recent: emojis, skinTone, group: emojis.length > 0 ? 0 : 1, jumps: 0 };
  }
          markedGroup()         {
    return this.emoji === null ? -1 : this.emoji.group;
  }
          shownEmoji()                    {
    return this.emoji === null ? null : { ...this.emoji, grid: this.emojiGrid() };
  }
  /** From the first row down to the keys of the groups, and beside backspace. */
          emojiGrid()       {
    const { columns, rows, keys } = this.layout;
    const [back, groups] = (['back', 'emojiGroup']         ).map((wanted) => keys.find(({ kind }) => kind === wanted)       );
    return { left: this.keysLeft(), width: (back.x / columns) * this.keysWidth(), height: (groups.y / rows) * this.boardHeight() };
  }
          isWide()          {
    return this.screen.width >= WIDE;
  }
  /** Nothing about words is stored while they are not learned. */
          keptUses({ learnsWords }          )            {
    return learnsWords ? this.session.ownUses() : [];
  }
          changeSettings(settings          )       {
    const added = chosenLanguages(settings.letters).filter((language) => this.settings.letters[language] === undefined);
    const ownPairs = settings.suggestsNext ? this.session.ownPairs() : [];
    this.settings = { ...withChosenLanguage(settings), ownPairs, ownUses: this.keptUses(settings) };
    this.host.save(this.settings);
    this.rebuild();
    added.forEach((language) => this.askAgain(language));
  }
          keysWidth()         {
    return this.settings.hand === 'both' ? this.screen.width : this.screen.width * (1 - ONE_HAND_SPACE);
  }
          keysLeft()         {
    return this.settings.hand === 'right' ? this.screen.width * ONE_HAND_SPACE : 0;
  }
          unitPoint(point       )        {
    const x = ((point.x - this.keysLeft()) / this.keysWidth()) * this.layout.columns;
    return { x, y: (point.y / this.boardHeight()) * this.layout.rows };
  }
  /** Above the keys is only the action button. */
          isOnAction(point       )          {
    return point.y < 0 && this.hasActionInBar() && point.x >= this.screen.width - ACTION_WIDTH;
  }
          keyUnder(point       )      {
    if (this.isOnAction(point)) return ACTION_KEY;
    return keyAt(this.layout, this.unitPoint(point));
  }
  /** Where a touch was meant, once the keyboard knows this person's aim. */
          meant(at       )        {
    if (!this.showsLetters() || !this.settings.learnsTouch) return at;
    return meantPoint(this.settings.touch, at, (point) => keyAt(this.layout, point).label);
  }
  /** The key for a touch, with likely letters and the person's aim taken into account. */
          touchedKey(point       )      {
    if (this.isOnAction(point)) return ACTION_KEY;
    const at = this.meant(this.unitPoint(point));
    const isTyping = this.showsLetters() && this.assigning === null && !this.isComposing() && this.settings.touchZones && !this.session.isPrivate();
    return isTyping ? aimedKey(this.layout, at, this.session.nextLetters(), this.session.isFinished()) : keyAt(this.layout, at);
  }
  /** True for a point in the empty part of a panel. */
          isBesideBoxes(point       )          {
    const { x, y } = this.unitPoint(point);
    if (!GAP_LAYERS.includes(this.layer) || x < 0 || x > this.layout.columns) return false;
    return !this.layout.keys.some((key) => x >= key.x && x <= key.x + key.w && y >= key.y && y <= key.y + 1);
  }
  /** False while a page covers the keys. */
          takesTouches()          {
    return this.layout !== EMPTY;
  }
          onGesture(gesture         )       {
    this.lean = null;
    if (gesture.type === 'lean') this.leanTo(gesture.at, gesture.direction, gesture.share);
    else this.follow(gesture);
  }
          follow(gesture                                    )       {
    if (!this.takesTouches()) {
      this.dropHeld();
      this.pressed = null;
      this.release();
      this.refresh();
      return;
    }
    if (NEEDS_KEY.includes(gesture.type) && this.isBesideBoxes(gesture.at)) return;
    const key = TOUCHES.includes(gesture.type) ? this.touchedKey(gesture.at) : this.keyUnder(gesture.at);
    if (gesture.type === 'drag') {
      if (!this.isComposing() && this.assigning === null) this.drag(key, gesture.steps);
      return;
    }
    if (ENDS_PRESS.includes(gesture.type)) this.pressed = null;
    this.feel(gesture, key);
    this.answer(gesture, key);
    this.refresh();
  }
  /** The bar shows where a finger moves over a key that writes words. */
          leanTo(at       , direction           , share        )       {
    const isWriting = this.takesTouches() && this.showsWords() && !this.isComposing() && this.assigning === null;
    const key = isWriting ? this.keyUnder(at) : ACTION_KEY;
    if (share > 0 && SWEPT.includes(key.kind)) this.lean = { direction, share, label: this.effectOf(key, direction) };
    this.refresh();
  }
  /** What a swipe does when no word of the bar says it. */
          effectOf(key     , direction           )         {
    if (direction === 'left') {
      const word = this.session.lastRun();
      return word === '' ? '' : `${this.texts.labels.remove}: ${word}`;
    }
    const shortcut = direction === 'down' ? this.downShortcut(key) : undefined;
    return shortcut === undefined ? '' : shortcutLabel(shortcut, this.texts);
  }
  /** What a gesture does depends on where the letters go now. */
          answer(gesture         , key     )       {
    if (gesture.type === 'tap' && this.isInFreeSpace(key, gesture.at)) this.changeSettings({ ...this.settings, hand: 'both' });
    else if (this.isComposing()) this.spell(gesture, key);
    else if (this.assigning !== null) this.chooseKey(gesture, key, this.assigning);
    else this.react(gesture, key);
  }
          feel({ type }         , key     )       {
    if (FELT.includes(type)) this.feedback(type === 'press' ? CLICKS[key.kind] ?? 'other' : null);
  }
          feedback(sound              )       {
    const { vibration } = this.settings;
    if (vibration !== 'off') this.host.vibrate(vibration);
    if (this.settings.sound && sound !== null) this.host.click(sound);
  }
          react(gesture         , key     )       {
    switch (gesture.type) {
      case 'press':
        this.press(key);
        return;
      case 'tap':
        this.taps[key.kind](key, this.unitPoint(gesture.at));
        return;
      case 'swipe':
        this.swipe(key, gesture.direction);
        return;
      case 'sweep':
        this.sweep(key, gesture.steps);
        return;
      case 'twoFingers':
        this.swipeTwoFingers(gesture.direction);
        return;
      case 'hold':
        this.hold(key);
        return;
      case 'raise':
        this.repeatLetter(key);
        return;
      default:
        this.release();
    }
  }
  /** The next letter gets the new shortcut; until then nothing changes the text. */
          chooseKey(gesture         , key     , text        )       {
    switch (gesture.type) {
      case 'press':
        this.press(key);
        return;
      case 'tap':
        this.chooseKeyByTap(key, gesture.at, text);
        return;
      case 'twoFingers':
        this.swipeTwoFingers(gesture.direction);
        return;
      case 'hold':
        if (key.kind === 'layer' || key.kind === 'action') this.show('settings');
        return;
      default:
        this.release();
    }
  }
  /** Symbols get no shortcuts, because swipes on them mean other things. */
          chooseKeyByTap(key     , at       , text        )       {
    if (key.kind === 'letter' && this.showsLetters()) this.assign(key.label, text);
    if (key.kind === 'back') this.assigning = null;
    if (TURNS_KEYS.includes(key.kind) || (key.kind === 'action' && KEEPS_TEXT.includes(this.settings.action))) this.taps[key.kind](key, at);
  }
  /** Letters go into the bar and not into the text: a word for the dictionary or what to look for. */
          isComposing()          {
    return this.spelling !== null || this.search !== null;
  }
  /** Writes in the bar. */
          spell(gesture         , key     )       {
    switch (gesture.type) {
      case 'press':
        this.press(key);
        return;
      case 'tap':
        if (this.search === null) this.spellKey(key);
        else this.searchKey(key, this.search.text);
        return;
      case 'swipe':
        if (this.search === null) this.spellSwipe(key, gesture.direction);
        else this.searchSwipe(key, gesture.direction, this.search.text);
        return;
      case 'hold':
        if (key.kind === 'letter') this.heldLetter = this.otherLetter(key.label);
        return;
      default:
        this.release();
    }
  }
          spellSwipe(key     , direction           )       {
    if (key.kind === 'shift' || key.kind === 'page') this.swipe(key, direction);
    else if (key.kind === 'letter' || key.kind === 'space') this.endSpelling(direction !== 'left');
  }
          spellBack(word        )       {
    if (word.length === 0) this.endSpelling(false);
    else this.setSpelling([...word].slice(0, -1).join(''));
  }
          spellKey(key     )       {
    if (this.spelling === null) return;
    const { word, isUpper } = this.spelling;
    switch (key.kind) {
      case 'letter':
        this.spellLetter(key.label);
        return;
      case 'extra':
        this.spellLetter(key.label);
        this.show('letters');
        return;
      case 'shift':
        this.spelling = { word, isUpper: !isUpper };
        return;
      case 'back':
        this.spellBack(word);
        return;
      case 'space':
        this.endSpelling(true);
        return;
      default:
        if (TURNS_KEYS.includes(key.kind)) this.taps[key.kind](key, centerOf(key));
    }
  }
          spellLetter(letter        )       {
    if (this.spelling === null) return;
    const word = this.spelling.word + (this.spelling.isUpper ? shifted(letter, this.session.currentLanguage()) : letter);
    if (isWord(word)) this.setSpelling(word);
  }
          setSpelling(word        )       {
    this.spelling = { word, isUpper: false };
  }
          startSpelling()       {
    this.show('letters');
    this.setSpelling('');
  }
          endSpelling(isAdded         )       {
    if (this.spelling === null) return;
    const { word } = this.spelling;
    this.spelling = null;
    this.notice = '';
    if (isAdded && word.length > 0) this.session.add(word);
    this.show('words');
  }
          startSearch()       {
    this.show('letters');
    this.notice = '';
    this.lookFor('');
  }
          lookFor(text        )       {
    this.search = { text, found: findEmoji(text, this.settings.emojis, MOST_FOUND) };
  }
          searchKey(key     , text        )       {
    switch (key.kind) {
      case 'letter':
      case 'digit':
        this.lookFor(text + key.label);
        return;
      case 'space':
        this.lookFor(`${text} `);
        return;
      case 'back':
        if (text.length === 0) this.open('emoji');
        else this.lookFor(text.slice(0, -1));
        return;
      case 'layer':
        this.open('emoji');
    }
  }
  /** The swipes mean the same as in a text: a space, away with the word, or the next language. */
          searchSwipe(key     , direction           , text        )       {
    if (key.kind === 'shift' && direction === 'up') this.changeLanguage();
    if (key.kind !== 'letter' && key.kind !== 'space') return;
    if (direction === 'right') this.lookFor(`${text} `);
    if (direction === 'left' && text.length === 0) this.open('emoji');
    else if (direction === 'left') this.lookFor(text.trimEnd().split(' ').slice(0, -1).map((word) => `${word} `).join(''));
  }
          looksUpper()          {
    if (this.search !== null) return false;
    return this.spelling === null ? this.session.looksUpper() : this.spelling.isUpper;
  }
  /** Shows a notice for a short time. */
          flash(notice        , milliseconds        )       {
    this.notice = notice;
    this.correctionName = null;
    this.cancelFlash();
    this.cancelFlash = this.schedule(() => {
      if (this.notice === notice) this.say('');
    }, milliseconds);
  }
          hold(key     )       {
    const shortcut = this.showsLetters() ? this.settings.shortcuts[key.label] : undefined;
    this.isShortcutHeld = this.settings.holdsShortcut && shortcut !== undefined;
    if (this.isShortcutHeld) this.useShortcut(shortcut);
    else this.holds[key.kind]?.();
    if (key.kind === 'letter' && !this.isShortcutHeld) this.heldLetter = this.otherLetter(key.label);
  }
  /** There is no capital ß at the start of a word. */
          otherLetter(letter        )                {
    if (!this.showsLetters()) return null;
    const other = LANGUAGES[this.session.currentLanguage()].heldLetters[letter] ?? null;
    return other === 'ß' && this.looksUpper() ? null : other;
  }
  /** A swipe to the left that goes on deletes further words; going back brings them back. */
          sweep(key     , steps        )       {
    if (!this.writesText() || !SWEPT.includes(key.kind)) return;
    const before = this.swept;
    if (steps > 0) this.sweepOn(steps);
    else this.sweepBack(-steps);
    if (this.swept !== before) this.feedback(null);
  }
          sweepOn(steps        )       {
    for (let i = 0; i < steps && this.session.hasText(); i++) {
      this.deleteWord();
      this.swept++;
    }
  }
          sweepBack(steps        )       {
    for (let i = Math.min(steps, this.swept); i > 0; i--) {
      this.host.edit(this.session.undo());
      this.swept--;
    }
  }
          deleteWord()       {
    this.count('deletedWords');
    this.host.edit(this.session.deleteWord());
  }
          drag(key     , steps        )       {
    if (this.mark !== null) {
      this.mark = Math.min(MARKS.length - 1, Math.max(0, this.mark + steps));
      this.refresh();
    } else if ((key.kind === 'letter' || key.kind === 'space') && !this.isShortcutHeld) {
      this.heldLetter = null;
      this.host.moveCursor(steps);
      this.session.loseContext();
      this.refresh();
    }
  }
  /** Ends all touches without writing what they hold. */
          dropTouches()       {
    this.dropHeld();
    this.gestures.cancel();
  }
  /** The end of a touch writes the chosen mark and the held letter, unless they are dropped before. */
          dropHeld()       {
    this.mark = null;
    this.heldLetter = null;
  }
  /** Ends whatever a held key had started. */
          release()       {
    this.writeMark();
    this.writeHeldLetter();
    this.isShortcutHeld = false;
    this.isPeeking = false;
    this.cancelRepeat();
  }
          writeMark()       {
    const { mark } = this;
    this.mark = null;
    if (mark !== null) this.host.edit(this.session.typeSymbol(MARKS[mark]));
  }
          writeHeldLetter()       {
    const letter = this.heldLetter;
    this.heldLetter = null;
    if (letter === null) return;
    if (this.search !== null) this.lookFor(this.search.text + letter);
    else if (this.spelling === null) this.writeLetter(letter);
    else this.spellLetter(letter);
  }
          press(key     )       {
    if (EDITS_TEXT.includes(key.kind)) this.writeMark();
    this.writeHeldLetter();
    this.swept = 0;
    this.pressed = key;
    this.correctionName = null;
    if (this.writesText()) this.notice = '';
  }
  /** True for a point beside keys that were moved to one side. */
          isInFreeSpace(key     , point       )          {
    const { x } = this.unitPoint(point);
    return key !== ACTION_KEY && (x < 0 || x > this.layout.columns);
  }
  /** A new theme brings its own key layout. */
          withTheme(theme           )           {
    return { ...this.settings, theme, keyLayout: theme === this.settings.theme ? this.settings.keyLayout : 'theme' };
  }
  /** Picks a theme; a second tap changes the colour or the photo of the themes that have one. */
          tapTheme(theme           )       {
    const isAgain = theme === this.settings.theme;
    if (theme === 'photo' && (isAgain || this.settings.photo.length === 0)) {
      this.host.choosePhoto();
      return;
    }
    const hue = theme === 'color' && isAgain ? (this.settings.hue + HUE_STEP) % 360 : this.settings.hue;
    this.changeSettings({ ...this.withTheme(theme), hue });
    const hint = THEME_HINTS[theme];
    this.notice = hint === undefined ? this.themeNotice(theme) : `${this.themeNotice(theme)}. ${this.texts.notices[hint]}`;
  }
          themeNotice(theme           )         {
    return filled(this.texts.notices.theme, themeTitle(theme, this.texts));
  }
          writeLetter(letter        )       {
    this.count('letters');
    this.host.edit(this.session.type(letter, null));
  }
          tapLetter(key     , at       )       {
    if (!this.showsLetters()) {
      this.host.edit(this.session.typeSymbol(key.label));
      return;
    }
    this.count('letters');
    this.host.edit(this.session.type(key.label, this.meant(at), at));
  }
  /** Writes a letter that has no key and returns to the letters; private fields may need more symbols. */
          tapExtra(letter        )       {
    this.count('letters');
    this.host.edit(this.session.type(letter, null));
    if (!this.session.isPrivate()) this.show('letters');
  }
  /** Done in a panel of boxes. */
          leave()       {
    this.notice = '';
    this.show('letters');
  }
          startShortcut()       {
    this.assigning = this.session.lastRun();
    this.show('letters');
  }
          assign(label        , text        )       {
    const shortcuts = { ...this.settings.shortcuts };
    if (text.length > 0) shortcuts[label] = { kind: 'text', text };
    else delete shortcuts[label];
    this.assigning = null;
    this.changeSettings({ ...this.settings, shortcuts });
    this.notice = text.length > 0 ? this.texts.shortcutSet(label, text) : filled(this.texts.notices.noShortcut, label);
  }
          swipe(key     , direction           )       {
    if (this.writesText()) this.swipes[key.kind]?.(key, direction);
    else this.swipePanel(key, direction);
  }
          swipePanel(key     , direction           )       {
    if (key.kind === 'back') this.swipeBack(direction);
    if (key.kind === 'clip' && direction === 'left') {
      this.changeSettings({ ...this.settings, clips: this.settings.clips.filter((clip) => clip !== key.label) });
    }
  }
          swipeKeys(key     , direction           )       {
    switch (direction) {
      case 'right':
        this.swipeOn();
        return;
      case 'left':
        this.deleteWord();
        return;
      case 'up':
        this.swipeBackToWord();
        this.cycled = this.session.finished();
        return;
      case 'down':
        this.swipeDown(key);
    }
  }
          swipeOn()       {
    const isCorrecting = this.session.isWriting();
    this.writeWord(() => this.session.swipeRight());
    this.cycled = null;
    if (isCorrecting) this.settings = { ...this.settings, hasSwiped: true };
  }
          pressSpace()       {
    const isWriting = this.session.isWriting();
    this.writeWord(() => this.session.swipeRight());
    const written = this.session.finished();
    if (isWriting && written !== null && chosenWord(written) !== written.typed) this.settings = { ...this.settings, hasSwiped: true };
  }
          isCycling()          {
    return this.cycled !== null && this.cycled === this.session.finished();
  }
          swipeDown(key     )       {
    if (this.session.hasUnconverted()) {
      this.show('characters');
      return;
    }
    const shortcut = this.downShortcut(key);
    this.useShortcut(shortcut);
    if (shortcut === undefined) this.cycled = this.session.finished();
  }
  /** The shortcut of a swipe down, unless the user goes through the suggestions of a word. */
          downShortcut({ label }     )                       {
    return this.showsLetters() && !this.isCycling() ? this.settings.shortcuts[label] : undefined;
  }
          writeWord(run            )       {
    const before = this.session.finished();
    this.host.edit(run());
    this.nameRevision(before);
  }
  /** Says in the bar which word was replaced and by what. */
          nameRevision(before               )       {
    const choice = this.session.finished();
    if (choice === null || choice === before) return;
    const word = chosenWord(choice);
    // A word that was finished as typed needs no name; one that got its own letters back does.
    if (word === choice.typed && before?.words !== choice.words) return;
    const name = word === choice.typed ? filled(this.texts.notices.backTo, word) : `${choice.typed} → ${word}`;
    this.drawOptions(this.session.options());
    if (this.settings.bar === 'suggestions' && name.length * NAME_LETTER_WIDTH <= this.barPlaceWidth()) this.nameInBar(choice, name);
    else this.flash(name, CORRECTION_MILLISECONDS);
  }
  /** The width of one word in the bar. */
          barPlaceWidth()         {
    const bar = this.screen.width - (this.hasActionInBar() ? ACTION_WIDTH : 0);
    return bar / Math.max(1, shown(this.options).words.length);
  }
          nameInBar(choice        , text        )       {
    this.notice = '';
    this.correctionName = { choice, text };
    this.cancelFlash();
    this.cancelFlash = this.schedule(() => {
      this.correctionName = null;
      this.refresh();
    }, CORRECTION_MILLISECONDS);
  }
  /** Goes back one suggestion; on the own word, where none is left, it adds that word to the dictionary. */
          swipeBackToWord()       {
    const before = this.session.finished();
    this.writeWord(() => this.session.cycle(-1));
    if (before !== null && this.session.finished() === before) this.tellChange(this.session.addWritten());
  }
          teachWord()       {
    this.tellChange(this.session.teach());
  }
          tellChange(change                         )       {
    if (change !== null) this.flash(filled(change.isAdded ? this.texts.notices.added : this.texts.notices.forgot, change.word), FLASH_MILLISECONDS);
  }
          useShortcut(shortcut                      )       {
    if (shortcut !== undefined) this.count('shortcuts');
    switch (shortcut?.kind) {
      case 'text':
        this.host.edit(this.session.insert(shortcut.text));
        return;
      case 'undo':
        this.host.edit(this.session.undo());
        return;
      case 'action':
        this.host.act(shortcut.action);
        if (shortcut.action !== 'copy') this.session.loseContext();
        return;
      default:
        this.writeWord(() => this.session.cycle(1));
    }
  }
          undo()       {
    this.writeMark();
    this.host.edit(this.session.undo());
  }
          enter()       {
    this.writeMark();
    this.host.edit(this.session.finishWord());
    this.host.enter();
    this.session.newLine();
  }
          changeLanguage()       {
    this.writeMark();
    const chosen = chosenLanguages(this.settings.letters);
    const next = chosen.indexOf(this.settings.language) + 1;
    this.changeSettings({ ...this.settings, language: chosen[next % chosen.length] });
    if (!this.showsLetters()) this.show('letters');
    this.askAgain(this.session.currentLanguage());
  }
          swipeLayer(direction           )       {
    if (direction === 'up') this.show('clips');
    if (!this.settings.bottomRow && (direction === 'left' || direction === 'right')) this.turnLayer(direction);
    else if (direction === 'right') this.show(this.showsLetters() ? 'symbols' : 'letters');
  }
  /** Goes through the letters and both pages of symbols. */
          turnLayer(direction                  )       {
    const at = this.showsLetters() ? 0 : TYPING_LAYERS.indexOf(this.layer);
    const step = direction === 'right' ? 1 : TYPING_LAYERS.length - 1;
    this.show(TYPING_LAYERS[(at + step) % TYPING_LAYERS.length]);
  }
          turnSymbols()       {
    this.show(this.layer === 'symbols' ? 'moreSymbols' : 'symbols');
  }
          swipeBack(direction           )       {
    switch (direction) {
      case 'up':
        this.enter();
        return;
      case 'down':
        this.host.hide();
        return;
      case 'left':
        this.show(this.emoji === null ? 'emoji' : 'letters');
        return;
      default:
        return;
    }
  }
          swipeShift(direction           )       {
    switch (direction) {
      case 'up':
        this.changeLanguage();
        return;
      case 'down':
        this.host.switchKeyboard();
        return;
      default:
        this.turnLayer(direction);
    }
  }
  /** Where no word can be corrected, holding shift would change only the other fields and languages. */
          toggleCorrection()       {
    if (this.session.isPrivate() || LANGUAGES[this.session.currentLanguage()].dictionary === null) return;
    this.changeSettings({ ...this.settings, corrects: !this.settings.corrects });
    this.notice = this.correctionNotice();
  }
          correctionNotice()         {
    const problem = this.session.lacksWords() ? this.missingNotice() : '';
    if (problem.length > 0) return problem;
    return this.settings.corrects ? this.texts.notices.correctionOn : this.texts.notices.correctionOff;
  }
          repeatLetter(key     )       {
    this.host.edit(this.session.type(key.label, null));
    this.cancelRepeat();
    this.cancelRepeat = this.schedule(() => this.repeatLetter(key), REPEAT_MILLISECONDS);
  }
  /** The hold is felt already, so only the later deletions are felt here. */
          repeatDelete()       {
    this.host.edit(this.session.backspace());
    this.cancelRepeat();
    this.cancelRepeat = this.schedule(() => {
      this.feedback('delete');
      this.repeatDelete();
    }, DELETE_MILLISECONDS);
  }
  /** Sideways moves the keys for one hand; down hides the bottom row and up brings it back. */
          swipeTwoFingers(direction           )       {
    if (direction === 'left' || direction === 'right') this.changeHand(direction);
    else this.changeSettings({ ...this.settings, bottomRow: direction === 'up' });
  }
  /** Moves the keys to the swiped side; from the other side they first return to the full width. */
          changeHand(direction                  )       {
    const opposite = direction === 'left' ? 'right' : 'left';
    this.changeSettings({ ...this.settings, hand: this.settings.hand === opposite ? 'both' : direction });
  }
}
return { Controller };
})();
const part28 = (() => {
const DE        = {
  start: { title: 'Deine Sprache', hint: 'In welcher Sprache möchtest du schreiben? Weitere findest du in den Einstellungen: 123 halten.' },
  settingsTitle: 'Einstellungen',
  statisticsTitle: 'Statistik',
  lesson: 'Ungenau tippen, nach rechts wischen',
  offOn: ['aus', 'an'],
  settings: {
    icons: { title: 'Symbole', hint: 'Die Bilder auf Umschalttaste, Löschtaste und Agent-Taste.', options: ['runde Linie', 'zweifarbig', 'Pfeile'] },
    keyLayout: { title: 'Tastenform', hint: '„Vom Design“ nimmt die Form, die zum Design gehört.', options: ['vom Design', 'flach', 'eckig', 'weich', 'rund', 'Pille'] },
    scheme: { title: 'Hell oder dunkel', hint: 'Automatisch folgt deinem Telefon.', options: ['automatisch', 'hell', 'dunkel'] },
    size: { title: 'Tastenhöhe', hint: 'Macht auch die ganze Tastatur niedriger oder höher.', options: ['winzig', 'klein', 'normal', 'groß', 'riesig'] },
    lift: { title: 'Position der Tastatur', hint: 'Rückt die Tasten vom unteren Bildschirmrand weg.', options: ['unten', 'mittig', 'oben'] },
    hand: { title: 'Einhändig', hint: 'Schiebt die Tasten zu einer Seite, zum Tippen mit einem Daumen.', options: ['links', 'beide', 'rechts'] },
    highlightsRow: { title: 'Mittlere Reihe dunkler', hint: 'Zeigt, wo die mittlere Reihe ist.', options: [] },
    popUps: { title: 'Buchstabe über dem Finger', hint: 'Zeigt den berührten Buchstaben vergrößert.', options: [] },
    bottomRow: {
      title: 'Untere Reihe', options: ['sichtbar', 'nur Aktionstaste', 'ausgeblendet'],
      hint: '123, Leertaste und Aktionstaste. Ohne sie wischst du für ein Leerzeichen nach rechts. Für Zahlen wischst du auf der Umschalttaste nach rechts. Halte dort ABC für diese Einstellungen.',
    },
    action: {
      title: 'Aktionstaste', hint: 'Was die Taste rechts neben der Leertaste tut. Agent tut noch nichts.',
      options: ['Agent', 'Enter', 'Emojis', 'Symbole', 'Rückgängig', 'Sprache', 'Zwischenablage', 'Wörterbuch', 'Einstellungen', 'Ausblenden'],
    },
    numberRow: { title: 'Zahlenreihe', hint: 'Zeigt 1 bis 0 über den Buchstaben.', options: [] },
    periodKey: { title: 'Punkt-Taste', hint: 'Setzt einen Punkt neben die Leertaste.', options: [] },
    bar: { title: 'Zeile über den Tasten', hint: 'Zeigt Wortvorschläge, deine Kürzel oder nichts.', options: ['Wörter', 'Kürzel', 'aus'] },
    split: { title: 'Geteilte Tastatur', hint: 'Zwei Hälften für zwei Daumen. Automatisch teilt nur auf breiten Bildschirmen.', options: ['automatisch', 'an', 'aus'] },
    sound: { title: 'Ton', hint: 'Ein Klick bei jeder Taste.', options: [] },
    vibration: { title: 'Vibration', hint: 'Ein kurzes Tippen bei jeder Taste und jedem Wischen.', options: ['aus', 'leicht', 'mittel', 'stark'] },
    swipeReach: { title: 'Wischlänge', hint: 'Wie weit sich ein Finger bewegt, bis es als Wischen zählt.', options: ['normal', 'lang', 'sehr lang'] },
    holdTime: { title: 'Haltedauer', hint: 'Wie lange ein Finger liegt, bis es als Halten zählt. Mit „lang“ dauert es auch länger, bis Wischen nach links weitere Wörter löscht.', options: ['kurz', 'normal', 'lang'] },
    deleteSpeed: { title: 'Löschtempo', hint: 'Wie schnell Wörter verschwinden, solange ein Wischen nach links liegen bleibt. Normal und schnell werden schneller, langsam bleibt gleich.', options: ['langsam', 'normal', 'schnell'] },
    holdsShortcut: { title: 'Halten für Kürzel', hint: 'Einen Buchstaben halten schreibt sein Kürzel, wie Wischen nach unten.', options: [] },
    corrects: { title: 'Autokorrektur', hint: 'Korrigiert ein Wort, wenn du es beendest. Wische nach oben für dein eigenes Wort und nach unten für den nächsten Vorschlag. Lösche bis zu einem Wort zurück, um seine Vorschläge wieder zu sehen. Wische auf deinem Wort noch einmal nach oben oder tippe es in der Leiste an, um es ins Wörterbuch aufzunehmen.', options: [] },
    capitalizes: { title: 'Automatisch groß', hint: 'Am Satzanfang.', options: [] },
    learnsWords: { title: 'Wörter lernen', hint: 'Nimmt ein Wort ins Wörterbuch auf, wenn du es zweimal behalten hast.', options: [] },
    readsPrevious: { title: 'Wort davor beachten', hint: 'Verbessert genauer, weil das vorige Wort mitzählt.', options: [] },
    touchZones: { title: 'Wahrscheinliche Buchstaben größer', hint: 'Buchstaben, die wohl als Nächstes kommen, sind leichter zu treffen. Du siehst keinen Unterschied.', options: [] },
    learnsTouch: { title: 'Mein Tippen lernen', hint: 'Rückt jede Taste dorthin, wo dein Finger wirklich landet. Umschalten vergisst das Gelernte.', options: [] },
    suggestsNext: { title: 'Nächste Wörter', hint: 'Schlägt Wörter vor, die folgen könnten; tippe eins an, um es zu schreiben. Lernt nur auf diesem Telefon, welche Wörter du oft nacheinander schreibst. Ausschalten vergisst sie.', options: [] },
    pinsPhrases: { title: 'Angeheftete Sätze', hint: 'Behält Sätze, die du oft schreibst. Sie stehen in einem leeren Feld über den Tasten und wenn du einen davon beginnst. Fragt nach dreimaligem Senden, ob ein Satz angeheftet werden soll, und zählt dafür ohne den Text.', options: [] },
    phrases: { title: 'Deine Sätze', hint: 'Einen Satz anheften oder entfernen.', options: [] },
    skinTone: { title: 'Hautton', hint: 'Für alle Personen und Hände.', options: [] },
    theme: { title: 'Design', hint: 'Farben und Hintergrund der Tasten.', options: [] },
    languages: { title: 'Sprachen', hint: 'Schalte Sprachen ein und wähle ihre Buchstabenordnung. Auf der Umschalttaste nach oben wischen wechselt die Sprache.', options: [] },
    shortcut: { title: 'Neues Kürzel', hint: 'Legt deinen zuletzt geschriebenen Text auf einen Buchstaben. Wische dort nach unten, um ihn zu schreiben.', options: [] },
    words: { title: 'Wörterbuch', hint: 'Deine eigenen Wörter. Sie werden nie verändert.', options: [] },
    clips: { title: 'Zwischenablage', hint: 'Texte, die du mit dieser Tastatur eingefügt hast.', options: [] },
    feedback: { title: 'Feedback', hint: 'Ideen und Probleme sendest du in der Flicky-App.', options: [] },
  },
  sections: { look: 'Aussehen', keys: 'Tasten', touch: 'Berührung', typing: 'Schreiben', emoji: 'Emojis', own: 'Deine Wörter und Texte', experimental: 'Experimentell' },
  statistics: {
    week: 'Wörter in den letzten 7 Tagen', today: 'Heute', allWords: 'Alle Wörter', corrected: 'Verbessert', all: 'Ganze Statistik', lastWeek: 'Letzte 7 Tage',
    best: 'Bester der letzten 30 Tage', start: 'Seit Beginn', words: 'Wörter', letters: 'Buchstaben', deleted: 'Gelöschte Wörter', shortcuts: 'Kürzel',
    emoji: 'Emojis', learned: 'Gelernte Wörter', aim: 'Treffpunkt', left: 'links', right: 'rechts', high: 'oben', low: 'unten',
    onlyNumbers: 'Gezählt werden nur Zahlen, nie Text',
  },
  weekdays: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
  nextLanguage: 'Auf der Umschalttaste nach oben: nächste Sprache',
  tapToForget: 'Tippe auf ein Wort, um es zu vergessen',
  noWords: 'Noch keine eigenen Wörter',
  addWord: 'Wort hinzufügen',
  phrases: {
    ask: '„{}“ anheften', refuse: 'Nein', add: 'Geschriebenes anheften',
    addHint: 'Schreibe den Satz zuerst in ein Textfeld.', tapToRemove: 'Tippe auf einen Satz, um ihn zu entfernen', none: 'Noch keine Sätze',
  },
  myColour: 'Meine Farbe',
  myPhoto: 'Mein Foto',
  themeGroups: { Neutral: 'Neutral', Accent: 'Akzent', Tints: 'Pastell', Deep: 'Dunkel', Gradients: 'Verläufe', Classic: 'Klassisch' },
  shortcutSet: (key, text) => `Auf ${key} nach unten wischen für „${text}“`,
  notices: {
    pinned: 'Angeheftet: {}', writePhrase: 'Schreibe zuerst mindestens zwei Wörter',
    theme: 'Design: {}', nextColour: 'Noch mal tippen: nächste Farbe', nextPhoto: 'Noch mal tippen: anderes Foto', clips: 'Tippen fügt ein, links wischen entfernt',
    talk: 'Spracheingabe ist noch nicht verbunden', agent: 'Der Agent ist noch nicht verbunden', spell: 'Neues Wort: rechts wischen fügt hinzu, links bricht ab',
    newWord: 'Neues Wort: {}', tapKey: 'Tippe auf eine Taste für „{}“', tapToRemove: 'Tippe auf eine Taste, um ihr Kürzel zu entfernen', noShortcut: '{} hat kein Kürzel',
    backTo: 'Wieder {}', added: 'Im Wörterbuch: {}', forgot: 'Aus dem Wörterbuch entfernt: {}',
    correctionOn: 'Korrektur ist an', correctionOff: 'Korrektur ist aus', noPhoto: 'Fotos gibt es auf dem iPhone noch nicht',
    needsAccess: 'Erlaube Vollzugriff für die Zwischenablage', cannotSelect: 'iOS lässt Tastaturen keinen Text auswählen',
    selectFirst: 'Wähle zuerst Text aus', emptyClipboard: 'Die Zwischenablage hat keinen Text', pasteDenied: 'Das System hat Einfügen nicht erlaubt',
    pasteFailed: 'Einfügen hat nicht geklappt', pasteTooLate: 'Nicht eingefügt: Das Textfeld hat gewechselt', photoFailed: 'Foto wählen hat nicht geklappt',
    fetching: 'Moment, wir laden {}', wordsReady: 'Die Wörter sind da',
    wordsNeedAccess: 'Keine Korrektur: Vollzugriff erlauben', wordsOffline: 'Keine Korrektur: kein Netz',
    wordsNotFound: 'Keine Korrektur: Wörter nicht auf Server', wordsMissing: 'Keine Korrektur: Download gescheitert', wordsDamaged: 'Keine Korrektur: Download beschädigt',
  },
  keys: { all: 'alles', cut: 'schn.', copy: 'kopie', paste: 'einf.', undo: 'zurück', done: 'Fertig', pasteButton: 'Einfügen' },
  labels: {
    done: 'Fertig', search: 'Emojis suchen (englisch)', backToEmoji: 'Zurück zu allen Emojis', remove: 'Löschen', forget: 'Dieses Wort vergessen',
    needsAccess: 'Ton und Vibration brauchen Vollzugriff: Einstellungen, Apps, Flicky, Tastaturen.',
    emojiGroups: ['Zuletzt benutzt', 'Smileys & Personen', 'Tiere & Natur', 'Essen & Trinken', 'Aktivitäten', 'Reisen & Orte', 'Objekte', 'Symbole', 'Flaggen'],
  },
};
return { DE };
})();
const part29 = (() => {
const EN        = {
  start: { title: 'Your language', hint: 'Which language do you want to type in? You can turn on more in the settings: hold 123.' },
  settingsTitle: 'Settings',
  statisticsTitle: 'Statistics',
  lesson: 'Type roughly, swipe right',
  offOn: ['off', 'on'],
  settings: {
    icons: { title: 'Icons', hint: 'The pictures on shift, backspace and the agent button.', options: ['rounded line', 'two-tone', 'arrows'] },
    keyLayout: { title: 'Key layout', hint: 'The shape of the keys. From theme uses the shape that belongs to the theme.', options: ['from theme', 'flat', 'square', 'soft', 'round', 'pill'] },
    scheme: { title: 'Light or dark', hint: 'Automatic follows your phone.', options: ['automatic', 'light', 'dark'] },
    size: { title: 'Key height', hint: 'Also makes the whole keyboard lower or higher.', options: ['tiny', 'small', 'normal', 'large', 'huge'] },
    lift: { title: 'Keyboard position', hint: 'Lifts the keys away from the bottom edge of the screen.', options: ['low', 'middle', 'high'] },
    hand: { title: 'One hand', hint: 'Moves the keys to one side for typing with one thumb.', options: ['left', 'both', 'right'] },
    highlightsRow: { title: 'Darker middle row', hint: 'Shows where the middle row is.', options: [] },
    popUps: { title: 'Letter above the finger', hint: 'Shows the touched letter enlarged.', options: [] },
    bottomRow: {
      title: 'Bottom row', options: ['shown', 'action button only', 'hidden'],
      hint: '123, space bar and action button. Without it, swipe right for a space. Swipe right on shift for numbers, and hold ABC there for these settings.',
    },
    action: {
      title: 'Action button', hint: 'What the button right of the space bar does. Agent does nothing yet.',
      options: ['Agent', 'Enter', 'Emoji', 'Symbols', 'Undo', 'Language', 'Clipboard', 'Dictionary', 'Settings', 'Hide'],
    },
    numberRow: { title: 'Number row', hint: 'Adds 1 to 0 above the letters.', options: [] },
    periodKey: { title: 'Full stop key', hint: 'Adds a full stop beside the space bar.', options: [] },
    bar: { title: 'Line above the keys', hint: 'Shows suggested words, your shortcuts or nothing.', options: ['words', 'shortcuts', 'off'] },
    split: { title: 'Split keyboard', hint: 'Two halves for two thumbs. Automatic splits on wide screens only.', options: ['automatic', 'on', 'off'] },
    sound: { title: 'Sound', hint: 'A click for every key.', options: [] },
    vibration: { title: 'Vibration', hint: 'A short tap for every key and swipe.', options: ['off', 'light', 'medium', 'strong'] },
    swipeReach: { title: 'Swipe length', hint: 'How far a finger moves until it counts as a swipe.', options: ['normal', 'long', 'very long'] },
    holdTime: { title: 'Hold time', hint: 'How long a finger rests until it counts as held. Longer also waits longer before a swipe left deletes more words.', options: ['short', 'normal', 'long'] },
    deleteSpeed: { title: 'Delete speed', hint: 'How fast words go while a swipe left stays down. Normal and fast speed up; slow keeps one pace.', options: ['slow', 'normal', 'fast'] },
    holdsShortcut: { title: 'Hold for shortcut', hint: 'Holding a letter writes its shortcut, like a swipe down.', options: [] },
    corrects: { title: 'Autocorrect', hint: 'Repairs a word when you finish it. Swipe up for your own word and down for the next suggestion. Delete back to a word to see its suggestions again. Swipe up again on your own word, or tap it in the bar, to add it to the dictionary.', options: [] },
    capitalizes: { title: 'Automatic capitals', hint: 'At the start of a sentence.', options: [] },
    learnsWords: { title: 'Learn words', hint: 'Adds a word to your dictionary once you kept it twice.', options: [] },
    readsPrevious: { title: 'Use the word before', hint: 'Corrects better by looking at the previous word.', options: [] },
    touchZones: { title: 'Larger likely letters', hint: 'Letters that probably come next are easier to hit. You see no difference.', options: [] },
    learnsTouch: { title: 'Learn my touch', hint: 'Moves each key to where your finger really lands. A change forgets what was learned.', options: [] },
    suggestsNext: { title: 'Next words', hint: 'Offers words that may come next; tap one to write it. Learns which words you often write one after the other, only on this phone. Turning it off forgets them.', options: [] },
    pinsPhrases: { title: 'Pinned phrases', hint: 'Keeps phrases that you write often. They show above the keys in an empty field and when you begin to write one. Asks to pin a sentence that you sent three times, which it counts without its text.', options: [] },
    phrases: { title: 'Your phrases', hint: 'Pin a phrase or remove one.', options: [] },
    skinTone: { title: 'Skin tone', hint: 'For all people and hands.', options: [] },
    theme: { title: 'Theme', hint: 'Colours and background of the keys.', options: [] },
    languages: { title: 'Languages', hint: 'Turn languages on and choose their letter order. Swipe up on shift for the next one.', options: [] },
    shortcut: { title: 'New shortcut', hint: 'Puts the text you wrote last on a letter. Swipe down on that letter to write it.', options: [] },
    words: { title: 'Dictionary', hint: 'Your own words. They are never corrected.', options: [] },
    clips: { title: 'Clipboard', hint: 'Texts you pasted with this keyboard.', options: [] },
    feedback: { title: 'Feedback', hint: 'Send ideas and problems from the Flicky app.', options: [] },
  },
  sections: { look: 'Look', keys: 'Keys', touch: 'Touch', typing: 'Typing', emoji: 'Emoji', own: 'Your words and texts', experimental: 'Experimental' },
  statistics: {
    week: 'Words in the last 7 days', today: 'Today', allWords: 'All words', corrected: 'Corrected', all: 'All statistics', lastWeek: 'Last 7 days',
    best: 'Best of the last 30 days', start: 'Since the start', words: 'Words', letters: 'Letters', deleted: 'Deleted words', shortcuts: 'Shortcuts',
    emoji: 'Emoji', learned: 'Learned words', aim: 'Aim', left: 'left', right: 'right', high: 'high', low: 'low',
    onlyNumbers: 'Only numbers are counted, never text',
  },
  weekdays: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
  nextLanguage: 'Swipe up on shift for the next language',
  tapToForget: 'Tap a word to forget it',
  noWords: 'No words of your own yet',
  addWord: 'Add a word',
  phrases: {
    ask: 'Pin “{}”', refuse: 'No', add: 'Pin what you wrote',
    addHint: 'Write the phrase in a text field first.', tapToRemove: 'Tap a phrase to remove it', none: 'No phrases yet',
  },
  myColour: 'My colour',
  myPhoto: 'My photo',
  themeGroups: { Neutral: 'Neutral', Accent: 'Accent', Tints: 'Tints', Deep: 'Deep', Gradients: 'Gradients', Classic: 'Classic' },
  shortcutSet: (key, text) => `Swipe down on ${key} for “${text}”`,
  notices: {
    pinned: 'Pinned: {}', writePhrase: 'Write at least two words first',
    theme: 'Theme: {}', nextColour: 'Tap again for the next colour', nextPhoto: 'Tap again for another photo', clips: 'Tap to insert, swipe left to remove',
    talk: 'Voice typing is not connected yet', agent: 'The agent is not connected yet', spell: 'New word: swipe right to add it, left to stop',
    newWord: 'New word: {}', tapKey: 'Tap a key for “{}”', tapToRemove: 'Tap a key to remove its shortcut', noShortcut: '{} has no shortcut',
    backTo: 'Back to {}', added: 'Added to dictionary: {}', forgot: 'Forgot from dictionary: {}',
    correctionOn: 'Correction is on', correctionOff: 'Correction is off', noPhoto: 'A photo is not available on iPhone yet',
    needsAccess: 'Allow Full Access in Settings to use the clipboard', cannotSelect: 'iOS does not let keyboards select text',
    selectFirst: 'Select text first', emptyClipboard: 'The clipboard has no text', pasteDenied: 'The system did not allow pasting',
    pasteFailed: 'Pasting did not work', pasteTooLate: 'Not pasted: the text field changed', photoFailed: 'Choosing a photo did not work',
    fetching: 'Hang on while we download {}', wordsReady: 'The words are ready',
    wordsNeedAccess: 'No autocorrect: allow Full Access', wordsOffline: 'No autocorrect: no connection',
    wordsNotFound: 'No autocorrect: words not on the server', wordsMissing: 'No autocorrect: the download failed', wordsDamaged: 'No autocorrect: the download was damaged',
  },
  keys: { all: 'all', cut: 'cut', copy: 'copy', paste: 'paste', undo: 'undo', done: 'Done', pasteButton: 'Paste' },
  labels: {
    done: 'Done', search: 'Search emoji', backToEmoji: 'Back to all emoji', remove: 'Delete', forget: 'Forget this word',
    needsAccess: 'Sound and vibration need Allow Full Access: Settings, Apps, Flicky, Keyboards.',
    emojiGroups: ['Recently used', 'Smileys & People', 'Animals & Nature', 'Food & Drink', 'Activity', 'Travel & Places', 'Objects', 'Symbols', 'Flags'],
  },
};
return { EN };
})();
const part30 = (() => {
const ES        = {
  start: { title: 'Tu idioma', hint: '¿En qué idioma quieres escribir? Hay más en los ajustes: mantén pulsado 123.' },
  settingsTitle: 'Ajustes',
  statisticsTitle: 'Estadísticas',
  lesson: 'Escribe sin apuntar, desliza a la derecha',
  offOn: ['no', 'sí'],
  settings: {
    icons: { title: 'Iconos', hint: 'Las imágenes de mayúsculas, borrar y el botón del agente.', options: ['línea redonda', 'dos tonos', 'flechas'] },
    keyLayout: { title: 'Forma de las teclas', hint: '«Del tema» usa la forma propia del tema.', options: ['del tema', 'plana', 'cuadrada', 'suave', 'redonda', 'píldora'] },
    scheme: { title: 'Claro u oscuro', hint: 'Automático sigue a tu teléfono.', options: ['automático', 'claro', 'oscuro'] },
    size: { title: 'Altura de las teclas', hint: 'También hace más bajo o más alto todo el teclado.', options: ['mínima', 'pequeña', 'normal', 'grande', 'enorme'] },
    lift: { title: 'Posición del teclado', hint: 'Aleja las teclas del borde inferior de la pantalla.', options: ['baja', 'media', 'alta'] },
    hand: { title: 'Una mano', hint: 'Lleva las teclas a un lado para escribir con un solo pulgar.', options: ['izquierda', 'ambas', 'derecha'] },
    highlightsRow: { title: 'Fila central más oscura', hint: 'Muestra dónde está la fila central.', options: [] },
    popUps: { title: 'Letra sobre el dedo', hint: 'Muestra ampliada la letra que tocas.', options: [] },
    bottomRow: {
      title: 'Fila inferior', options: ['visible', 'solo botón de acción', 'oculta'],
      hint: '123, barra espaciadora y botón de acción. Sin ella, desliza a la derecha para un espacio. Desliza a la derecha en Mayús para los números y mantén ABC para estos ajustes.',
    },
    action: {
      title: 'Botón de acción', hint: 'Lo que hace el botón a la derecha de la barra espaciadora. Agente aún no hace nada.',
      options: ['Agente', 'Intro', 'Emojis', 'Símbolos', 'Deshacer', 'Idioma', 'Portapapeles', 'Diccionario', 'Ajustes', 'Ocultar'],
    },
    numberRow: { title: 'Fila de números', hint: 'Añade del 1 al 0 encima de las letras.', options: [] },
    periodKey: { title: 'Tecla de punto', hint: 'Añade un punto junto a la barra espaciadora.', options: [] },
    bar: { title: 'Línea sobre las teclas', hint: 'Muestra palabras sugeridas, tus atajos o nada.', options: ['palabras', 'atajos', 'nada'] },
    split: { title: 'Teclado dividido', hint: 'Dos mitades para dos pulgares. Automático solo divide en pantallas anchas.', options: ['automático', 'sí', 'no'] },
    sound: { title: 'Sonido', hint: 'Un clic con cada tecla.', options: [] },
    vibration: { title: 'Vibración', hint: 'Un toque breve con cada tecla y cada deslizamiento.', options: ['no', 'suave', 'media', 'fuerte'] },
    swipeReach: { title: 'Longitud del deslizamiento', hint: 'Cuánto se mueve el dedo hasta que cuenta como deslizamiento.', options: ['normal', 'larga', 'muy larga'] },
    holdTime: { title: 'Tiempo de pulsación', hint: 'Cuánto se queda el dedo hasta que cuenta como mantener. Con «largo» también tarda más en borrar otras palabras al deslizar a la izquierda.', options: ['corto', 'normal', 'largo'] },
    deleteSpeed: { title: 'Velocidad de borrado', hint: 'Lo rápido que desaparecen las palabras mientras el dedo sigue puesto tras deslizar a la izquierda. Normal y rápida aceleran, lenta mantiene el ritmo.', options: ['lenta', 'normal', 'rápida'] },
    holdsShortcut: { title: 'Mantener para el atajo', hint: 'Mantener una letra escribe su atajo, igual que deslizar hacia abajo.', options: [] },
    corrects: { title: 'Autocorrección', hint: 'Corrige una palabra al terminarla. Desliza hacia arriba para recuperar tu palabra y hacia abajo para la siguiente sugerencia. Borra hasta llegar a una palabra para volver a ver sus sugerencias. Desliza otra vez hacia arriba sobre tu palabra, o tócala en la barra, para añadirla al diccionario.', options: [] },
    capitalizes: { title: 'Mayúsculas automáticas', hint: 'Al principio de una frase.', options: [] },
    learnsWords: { title: 'Aprender palabras', hint: 'Añade una palabra al diccionario cuando la has mantenido dos veces.', options: [] },
    readsPrevious: { title: 'Usar la palabra anterior', hint: 'Corrige mejor al mirar la palabra anterior.', options: [] },
    touchZones: { title: 'Letras probables más grandes', hint: 'Las letras que seguramente siguen son más fáciles de tocar. No ves ninguna diferencia.', options: [] },
    learnsTouch: { title: 'Aprender mi toque', hint: 'Mueve cada tecla a donde cae de verdad tu dedo. Al cambiar este ajuste se olvida lo aprendido.', options: [] },
    suggestsNext: { title: 'Palabras siguientes', hint: 'Propone palabras que pueden seguir; toca una para escribirla. Aprende solo en este teléfono qué palabras escribes a menudo seguidas. Al desactivarlo, las olvida.', options: [] },
    pinsPhrases: { title: 'Frases fijadas', hint: 'Guarda las frases que escribes a menudo. Aparecen sobre las teclas en un campo vacío y cuando empiezas una. Pregunta si fijar una frase enviada tres veces, que cuenta sin su texto.', options: [] },
    phrases: { title: 'Tus frases', hint: 'Fija una frase o quita una.', options: [] },
    skinTone: { title: 'Tono de piel', hint: 'Para todas las personas y manos.', options: [] },
    theme: { title: 'Tema', hint: 'Colores y fondo de las teclas.', options: [] },
    languages: { title: 'Idiomas', hint: 'Activa idiomas y elige el orden de sus letras. Desliza hacia arriba en Mayús para pasar al siguiente.', options: [] },
    shortcut: { title: 'Nuevo atajo', hint: 'Pone tu último texto en una letra. Desliza hacia abajo en esa letra para escribirlo.', options: [] },
    words: { title: 'Diccionario', hint: 'Tus propias palabras. Nunca se corrigen.', options: [] },
    clips: { title: 'Portapapeles', hint: 'Textos que has pegado con este teclado.', options: [] },
    feedback: { title: 'Comentarios', hint: 'Envía ideas y problemas desde la app Flicky.', options: [] },
  },
  sections: { look: 'Aspecto', keys: 'Teclas', touch: 'Toque', typing: 'Escritura', emoji: 'Emojis', own: 'Tus palabras y textos', experimental: 'En pruebas' },
  statistics: {
    week: 'Palabras en los últimos 7 días', today: 'Hoy', allWords: 'Todas las palabras', corrected: 'Corregidas', all: 'Todas las estadísticas', lastWeek: 'Últimos 7 días',
    best: 'Mejor de los últimos 30 días', start: 'Desde el principio', words: 'Palabras', letters: 'Letras', deleted: 'Palabras borradas', shortcuts: 'Atajos',
    emoji: 'Emojis', learned: 'Palabras aprendidas', aim: 'Puntería', left: 'a la izquierda', right: 'a la derecha', high: 'arriba', low: 'abajo',
    onlyNumbers: 'Solo se cuentan números, nunca el texto',
  },
  weekdays: ['do', 'lu', 'ma', 'mi', 'ju', 'vi', 'sá'],
  nextLanguage: 'Desliza hacia arriba en Mayús para el siguiente idioma',
  tapToForget: 'Toca una palabra para olvidarla',
  noWords: 'Aún no hay palabras tuyas',
  addWord: 'Añadir una palabra',
  phrases: {
    ask: 'Fijar «{}»', refuse: 'No', add: 'Fijar lo que escribiste',
    addHint: 'Escribe primero la frase en un campo de texto.', tapToRemove: 'Toca una frase para quitarla', none: 'Aún no hay frases',
  },
  myColour: 'Mi color',
  myPhoto: 'Mi foto',
  themeGroups: { Neutral: 'Neutros', Accent: 'Acento', Tints: 'Pastel', Deep: 'Oscuros', Gradients: 'Degradados', Classic: 'Clásicos' },
  shortcutSet: (key, text) => `Desliza hacia abajo en ${key} para «${text}»`,
  notices: {
    pinned: 'Fijada: {}', writePhrase: 'Escribe primero al menos dos palabras',
    theme: 'Tema: {}', nextColour: 'Toca otra vez para el siguiente color', nextPhoto: 'Toca otra vez para otra foto', clips: 'Toca para insertar, desliza a la izquierda para quitar',
    talk: 'El dictado aún no está conectado', agent: 'El agente aún no está conectado', spell: 'Palabra nueva: a la derecha para añadirla, a la izquierda para parar',
    newWord: 'Palabra nueva: {}', tapKey: 'Toca una tecla para «{}»', tapToRemove: 'Toca una tecla para quitar su atajo', noShortcut: '{} no tiene atajo',
    backTo: 'De nuevo {}', added: 'Añadida al diccionario: {}', forgot: 'Quitada del diccionario: {}',
    correctionOn: 'La corrección está activada', correctionOff: 'La corrección está desactivada', noPhoto: 'La foto aún no está disponible en iPhone',
    needsAccess: 'Permite el acceso total para usar el portapapeles', cannotSelect: 'iOS no deja que los teclados seleccionen texto',
    selectFirst: 'Primero selecciona texto', emptyClipboard: 'El portapapeles no tiene texto', pasteDenied: 'El sistema no permitió pegar',
    pasteFailed: 'No se pudo pegar', pasteTooLate: 'No se pegó: el campo de texto cambió', photoFailed: 'No se pudo elegir la foto',
    fetching: 'Espera, descargamos {}', wordsReady: 'Las palabras están listas',
    wordsNeedAccess: 'Sin corrección: permite el acceso total', wordsOffline: 'Sin corrección: sin conexión',
    wordsNotFound: 'Sin corrección: palabras no disponibles', wordsMissing: 'Sin corrección: falló la descarga', wordsDamaged: 'Sin corrección: descarga dañada',
  },
  keys: { all: 'todo', cut: 'cortar', copy: 'copiar', paste: 'pegar', undo: 'desh.', done: 'Listo', pasteButton: 'Pegar' },
  labels: {
    done: 'Listo', search: 'Buscar emojis (en inglés)', backToEmoji: 'Volver a todos los emojis', remove: 'Borrar', forget: 'Olvidar esta palabra',
    needsAccess: 'El sonido y la vibración necesitan acceso total: Ajustes, Apps, Flicky, Teclados.',
    emojiGroups: ['Usados recientemente', 'Caritas y personas', 'Animales y naturaleza', 'Comida y bebida', 'Actividades', 'Viajes y lugares', 'Objetos', 'Símbolos', 'Banderas'],
  },
};
return { ES };
})();
const part31 = (() => {
const FR        = {
  start: { title: 'Votre langue', hint: 'Dans quelle langue voulez-vous écrire ? D’autres sont dans les réglages : maintenez 123.' },
  settingsTitle: 'Réglages',
  statisticsTitle: 'Statistiques',
  lesson: 'Tapez à peu près, glissez à droite',
  offOn: ['non', 'oui'],
  settings: {
    icons: { title: 'Icônes', hint: 'Les images des touches majuscule, effacer et agent.', options: ['trait arrondi', 'deux tons', 'flèches'] },
    keyLayout: { title: 'Forme des touches', hint: '« Du thème » utilise la forme prévue par le thème.', options: ['du thème', 'plate', 'carrée', 'douce', 'ronde', 'pilule'] },
    scheme: { title: 'Clair ou sombre', hint: 'Automatique suit votre téléphone.', options: ['automatique', 'clair', 'sombre'] },
    size: { title: 'Hauteur des touches', hint: 'Rend aussi tout le clavier plus bas ou plus haut.', options: ['mini', 'petite', 'normale', 'grande', 'géante'] },
    lift: { title: 'Position du clavier', hint: 'Éloigne les touches du bas de l’écran.', options: ['basse', 'milieu', 'haute'] },
    hand: { title: 'Une main', hint: 'Décale les touches d’un côté pour écrire avec un seul pouce.', options: ['gauche', 'les deux', 'droite'] },
    highlightsRow: { title: 'Rangée du milieu plus foncée', hint: 'Montre où se trouve la rangée du milieu.', options: [] },
    popUps: { title: 'Lettre au-dessus du doigt', hint: 'Affiche la lettre touchée en grand.', options: [] },
    bottomRow: {
      title: 'Rangée du bas', options: ['visible', 'bouton d’action seul', 'masquée'],
      hint: '123, barre d’espace et bouton d’action. Sans elle, glissez à droite pour une espace. Glissez à droite sur Maj pour les chiffres, puis maintenez ABC pour ces réglages.',
    },
    action: {
      title: 'Bouton d’action', hint: 'Ce que fait le bouton à droite de la barre d’espace. Agent ne fait encore rien.',
      options: ['Agent', 'Entrée', 'Emoji', 'Symboles', 'Annuler', 'Langue', 'Presse-papiers', 'Dictionnaire', 'Réglages', 'Masquer'],
    },
    numberRow: { title: 'Rangée de chiffres', hint: 'Ajoute 1 à 0 au-dessus des lettres.', options: [] },
    periodKey: { title: 'Touche point', hint: 'Ajoute un point à côté de la barre d’espace.', options: [] },
    bar: { title: 'Ligne au-dessus des touches', hint: 'Affiche des mots proposés, vos raccourcis ou rien.', options: ['mots', 'raccourcis', 'rien'] },
    split: { title: 'Clavier divisé', hint: 'Deux moitiés pour deux pouces. Automatique ne divise que sur les écrans larges.', options: ['automatique', 'oui', 'non'] },
    sound: { title: 'Son', hint: 'Un clic à chaque touche.', options: [] },
    vibration: { title: 'Vibration', hint: 'Une brève impulsion à chaque touche et à chaque glissement.', options: ['non', 'légère', 'moyenne', 'forte'] },
    swipeReach: { title: 'Longueur du glissement', hint: 'La distance à partir de laquelle un geste compte comme un glissement.', options: ['normale', 'longue', 'très longue'] },
    holdTime: { title: 'Durée de maintien', hint: 'Le temps à partir duquel un appui compte comme maintenu. « Longue » retarde aussi la suppression d’autres mots en glissant à gauche.', options: ['courte', 'normale', 'longue'] },
    deleteSpeed: { title: 'Vitesse d’effacement', hint: 'La vitesse à laquelle les mots s’effacent tant que le doigt reste posé après un glissement à gauche. Normale et rapide accélèrent, lente garde le même rythme.', options: ['lente', 'normale', 'rapide'] },
    holdsShortcut: { title: 'Maintenir pour le raccourci', hint: 'Maintenir une lettre écrit son raccourci, comme glisser vers le bas.', options: [] },
    corrects: { title: 'Correction automatique', hint: 'Corrige un mot quand vous le terminez. Glissez vers le haut pour votre propre mot et vers le bas pour la suggestion suivante. Effacez jusqu’à un mot pour revoir ses suggestions. Glissez encore vers le haut sur votre mot, ou touchez-le dans la barre, pour l’ajouter au dictionnaire.', options: [] },
    capitalizes: { title: 'Majuscules automatiques', hint: 'Au début d’une phrase.', options: [] },
    learnsWords: { title: 'Apprendre des mots', hint: 'Ajoute un mot au dictionnaire quand vous l’avez gardé deux fois.', options: [] },
    readsPrevious: { title: 'Tenir compte du mot d’avant', hint: 'Corrige mieux en regardant le mot précédent.', options: [] },
    touchZones: { title: 'Lettres probables plus grandes', hint: 'Les lettres attendues sont plus faciles à toucher. Rien ne change à l’écran.', options: [] },
    learnsTouch: { title: 'Apprendre mon toucher', hint: 'Place chaque touche là où votre doigt se pose vraiment. Changer ce réglage efface ce qui a été appris.', options: [] },
    suggestsNext: { title: 'Mots suivants', hint: 'Propose des mots qui peuvent suivre ; touchez-en un pour l’écrire. Apprend, sur ce téléphone seulement, les mots que vous écrivez souvent à la suite. Désactiver les oublie.', options: [] },
    pinsPhrases: { title: 'Phrases épinglées', hint: 'Garde les phrases que vous écrivez souvent. Elles s’affichent au-dessus des touches dans un champ vide et quand vous en commencez une. Propose d’épingler une phrase envoyée trois fois, comptée sans son texte.', options: [] },
    phrases: { title: 'Vos phrases', hint: 'Épingler une phrase ou en retirer une.', options: [] },
    skinTone: { title: 'Couleur de peau', hint: 'Pour toutes les personnes et les mains.', options: [] },
    theme: { title: 'Thème', hint: 'Couleurs et fond des touches.', options: [] },
    languages: { title: 'Langues', hint: 'Activez des langues et choisissez l’ordre de leurs lettres. Glissez vers le haut sur Maj pour passer à la suivante.', options: [] },
    shortcut: { title: 'Nouveau raccourci', hint: 'Met votre dernier texte sur une lettre. Glissez vers le bas sur cette lettre pour l’écrire.', options: [] },
    words: { title: 'Dictionnaire', hint: 'Vos propres mots. Ils ne sont jamais corrigés.', options: [] },
    clips: { title: 'Presse-papiers', hint: 'Les textes collés avec ce clavier.', options: [] },
    feedback: { title: 'Vos avis', hint: 'Envoyez vos idées et problèmes depuis l’app Flicky.', options: [] },
  },
  sections: { look: 'Apparence', keys: 'Touches', touch: 'Toucher', typing: 'Saisie', emoji: 'Emoji', own: 'Vos mots et textes', experimental: 'Expérimental' },
  statistics: {
    week: 'Mots des 7 derniers jours', today: 'Aujourd’hui', allWords: 'Tous les mots', corrected: 'Corrigés', all: 'Toutes les statistiques', lastWeek: '7 derniers jours',
    best: 'Meilleur des 30 derniers jours', start: 'Depuis le début', words: 'Mots', letters: 'Lettres', deleted: 'Mots supprimés', shortcuts: 'Raccourcis',
    emoji: 'Emoji', learned: 'Mots appris', aim: 'Précision', left: 'à gauche', right: 'à droite', high: 'trop haut', low: 'trop bas',
    onlyNumbers: 'Seuls des nombres sont comptés, jamais le texte',
  },
  weekdays: ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'],
  nextLanguage: 'Glissez vers le haut sur Maj pour changer de langue',
  tapToForget: 'Touchez un mot pour l’oublier',
  noWords: 'Pas encore de mots à vous',
  addWord: 'Ajouter un mot',
  phrases: {
    ask: 'Épingler « {} »', refuse: 'Non', add: 'Épingler ce que vous avez écrit',
    addHint: 'Écrivez d’abord la phrase dans un champ de texte.', tapToRemove: 'Touchez une phrase pour la retirer', none: 'Pas encore de phrases',
  },
  myColour: 'Ma couleur',
  myPhoto: 'Ma photo',
  themeGroups: { Neutral: 'Neutre', Accent: 'Accent', Tints: 'Pastel', Deep: 'Profond', Gradients: 'Dégradés', Classic: 'Classique' },
  shortcutSet: (key, text) => `Glissez vers le bas sur ${key} pour « ${text} »`,
  notices: {
    pinned: 'Épinglé : {}', writePhrase: 'Écrivez d’abord au moins deux mots',
    theme: 'Thème : {}', nextColour: 'Touchez encore pour la couleur suivante', nextPhoto: 'Touchez encore pour une autre photo', clips: 'Toucher pour insérer, glisser à gauche pour retirer',
    talk: 'La dictée n’est pas encore connectée', agent: 'L’agent n’est pas encore connecté', spell: 'Nouveau mot : à droite pour l’ajouter, à gauche pour arrêter',
    newWord: 'Nouveau mot : {}', tapKey: 'Touchez une lettre pour « {} »', tapToRemove: 'Touchez une lettre pour retirer son raccourci', noShortcut: '{} n’a pas de raccourci',
    backTo: 'Retour à {}', added: 'Ajouté au dictionnaire : {}', forgot: 'Retiré du dictionnaire : {}',
    correctionOn: 'La correction est activée', correctionOff: 'La correction est désactivée', noPhoto: 'La photo n’existe pas encore sur iPhone',
    needsAccess: 'Autorisez l’accès complet pour le presse-papiers', cannotSelect: 'iOS ne laisse pas les claviers sélectionner du texte',
    selectFirst: 'Sélectionnez d’abord du texte', emptyClipboard: 'Le presse-papiers ne contient pas de texte', pasteDenied: 'Le système n’a pas autorisé le collage',
    pasteFailed: 'Le collage n’a pas marché', pasteTooLate: 'Texte non collé : le champ a changé', photoFailed: 'Le choix de la photo n’a pas marché',
    fetching: 'Un instant, on télécharge {}', wordsReady: 'Les mots sont prêts',
    wordsNeedAccess: 'Sans correction : autorisez l’accès complet', wordsOffline: 'Pas de correction : pas de connexion',
    wordsNotFound: 'Pas de correction : mots absents du serveur', wordsMissing: 'Pas de correction : échec du téléchargement', wordsDamaged: 'Pas de correction : fichier endommagé',
  },
  keys: { all: 'tout', cut: 'coup.', copy: 'cop.', paste: 'coll.', undo: 'annul.', done: 'OK', pasteButton: 'Coller' },
  labels: {
    done: 'OK', search: 'Chercher un emoji (en anglais)', backToEmoji: 'Retour à tous les emoji', remove: 'Supprimer', forget: 'Oublier ce mot',
    needsAccess: 'Le son et la vibration demandent l’accès complet : Réglages, Apps, Flicky, Claviers.',
    emojiGroups: ['Récents', 'Smileys et personnes', 'Animaux et nature', 'Nourriture et boissons', 'Activités', 'Voyages et lieux', 'Objets', 'Symboles', 'Drapeaux'],
  },
};
return { FR };
})();
const part32 = (() => {
const IT        = {
  start: { title: 'La tua lingua', hint: 'In quale lingua vuoi scrivere? Le altre sono nelle impostazioni: tieni premuto 123.' },
  settingsTitle: 'Impostazioni',
  statisticsTitle: 'Statistiche',
  lesson: 'Scrivi alla buona, scorri a destra',
  offOn: ['no', 'sì'],
  settings: {
    icons: { title: 'Icone', hint: 'Le immagini su maiuscole, cancella e pulsante agente.', options: ['linea tonda', 'due toni', 'frecce'] },
    keyLayout: { title: 'Forma dei tasti', hint: '«Dal tema» usa la forma prevista dal tema.', options: ['dal tema', 'piatta', 'quadrata', 'morbida', 'tonda', 'pillola'] },
    scheme: { title: 'Chiaro o scuro', hint: 'Automatico segue il telefono.', options: ['automatico', 'chiaro', 'scuro'] },
    size: { title: 'Altezza dei tasti', hint: 'Rende più bassa o più alta anche tutta la tastiera.', options: ['minima', 'piccola', 'normale', 'grande', 'enorme'] },
    lift: { title: 'Posizione della tastiera', hint: 'Allontana i tasti dal bordo inferiore dello schermo.', options: ['bassa', 'media', 'alta'] },
    hand: { title: 'Una mano', hint: 'Sposta i tasti da un lato per scrivere con un solo pollice.', options: ['sinistra', 'entrambe', 'destra'] },
    highlightsRow: { title: 'Fila centrale più scura', hint: 'Mostra dov’è la fila centrale.', options: [] },
    popUps: { title: 'Lettera sopra il dito', hint: 'Mostra ingrandita la lettera toccata.', options: [] },
    bottomRow: {
      title: 'Fila in basso', options: ['visibile', 'solo tasto azione', 'nascosta'],
      hint: '123, barra spaziatrice e tasto azione. Senza, scorri a destra per uno spazio. Scorri a destra su Maiusc per i numeri e tieni premuto ABC per queste impostazioni.',
    },
    action: {
      title: 'Tasto azione', hint: 'Che cosa fa il tasto a destra della barra spaziatrice. Agente non fa ancora nulla.',
      options: ['Agente', 'Invio', 'Emoji', 'Simboli', 'Annulla', 'Lingua', 'Appunti', 'Dizionario', 'Impostazioni', 'Nascondi'],
    },
    numberRow: { title: 'Fila dei numeri', hint: 'Aggiunge da 1 a 0 sopra le lettere.', options: [] },
    periodKey: { title: 'Tasto punto', hint: 'Aggiunge un punto accanto alla barra spaziatrice.', options: [] },
    bar: { title: 'Riga sopra i tasti', hint: 'Mostra parole suggerite, le tue scorciatoie o niente.', options: ['parole', 'scorciatoie', 'niente'] },
    split: { title: 'Tastiera divisa', hint: 'Due metà per due pollici. Automatico divide solo sugli schermi larghi.', options: ['automatico', 'sì', 'no'] },
    sound: { title: 'Suono', hint: 'Un clic a ogni tasto.', options: [] },
    vibration: { title: 'Vibrazione', hint: 'Un colpetto a ogni tasto e a ogni scorrimento.', options: ['no', 'leggera', 'media', 'forte'] },
    swipeReach: { title: 'Lunghezza dello scorrimento', hint: 'Quanto si muove il dito prima che conti come scorrimento.', options: ['normale', 'lunga', 'molto lunga'] },
    holdTime: { title: 'Durata della pressione', hint: 'Quanto resta fermo il dito prima che conti come pressione. Con «lunga» aspetta di più anche prima di cancellare altre parole scorrendo a sinistra.', options: ['breve', 'normale', 'lunga'] },
    deleteSpeed: { title: 'Velocità di cancellazione', hint: 'Quanto in fretta spariscono le parole mentre il dito resta giù dopo uno scorrimento a sinistra. Normale e veloce accelerano, lenta tiene lo stesso passo.', options: ['lenta', 'normale', 'veloce'] },
    holdsShortcut: { title: 'Tieni premuto per la scorciatoia', hint: 'Tenere premuta una lettera scrive la sua scorciatoia, come scorrere in basso.', options: [] },
    corrects: { title: 'Correzione automatica', hint: 'Corregge una parola quando la finisci. Scorri in alto per la tua parola e in basso per il suggerimento successivo. Cancella fino a una parola per rivedere i suoi suggerimenti. Scorri di nuovo in alto sulla tua parola, o toccala nella barra, per aggiungerla al dizionario.', options: [] },
    capitalizes: { title: 'Maiuscole automatiche', hint: 'All’inizio di una frase.', options: [] },
    learnsWords: { title: 'Impara parole', hint: 'Aggiunge una parola al dizionario quando l’hai tenuta due volte.', options: [] },
    readsPrevious: { title: 'Usa la parola prima', hint: 'Corregge meglio guardando la parola precedente.', options: [] },
    touchZones: { title: 'Lettere probabili più grandi', hint: 'Le lettere più attese sono più facili da toccare. Sullo schermo non cambia nulla.', options: [] },
    learnsTouch: { title: 'Impara il mio tocco', hint: 'Sposta ogni tasto dove arriva davvero il dito. Cambiare questa voce cancella quanto imparato.', options: [] },
    suggestsNext: { title: 'Parole successive', hint: 'Propone parole che possono seguire; toccane una per scriverla. Impara solo su questo telefono quali parole scrivi spesso di seguito. Se la disattivi, le dimentica.', options: [] },
    pinsPhrases: { title: 'Frasi fissate', hint: 'Conserva le frasi che scrivi spesso. Compaiono sopra i tasti in un campo vuoto e quando ne inizi una. Chiede di fissare una frase inviata tre volte, contata senza il suo testo.', options: [] },
    phrases: { title: 'Le tue frasi', hint: 'Fissa una frase o rimuovine una.', options: [] },
    skinTone: { title: 'Tono della pelle', hint: 'Per tutte le persone e le mani.', options: [] },
    theme: { title: 'Tema', hint: 'Colori e sfondo dei tasti.', options: [] },
    languages: { title: 'Lingue', hint: 'Attiva le lingue e scegli l’ordine delle lettere. Scorri in alto su Maiusc per la successiva.', options: [] },
    shortcut: { title: 'Nuova scorciatoia', hint: 'Mette il tuo ultimo testo su una lettera. Scorri in basso su quella lettera per scriverlo.', options: [] },
    words: { title: 'Dizionario', hint: 'Le tue parole. Non vengono mai corrette.', options: [] },
    clips: { title: 'Appunti', hint: 'I testi incollati con questa tastiera.', options: [] },
    feedback: { title: 'Feedback', hint: 'Invia idee e problemi dall’app Flicky.', options: [] },
  },
  sections: { look: 'Aspetto', keys: 'Tasti', touch: 'Tocco', typing: 'Scrittura', emoji: 'Emoji', own: 'Le tue parole e i tuoi testi', experimental: 'Sperimentale' },
  statistics: {
    week: 'Parole negli ultimi 7 giorni', today: 'Oggi', allWords: 'Tutte le parole', corrected: 'Corrette', all: 'Tutte le statistiche', lastWeek: 'Ultimi 7 giorni',
    best: 'Migliore degli ultimi 30 giorni', start: 'Dall’inizio', words: 'Parole', letters: 'Lettere', deleted: 'Parole cancellate', shortcuts: 'Scorciatoie',
    emoji: 'Emoji', learned: 'Parole imparate', aim: 'Mira', left: 'a sinistra', right: 'a destra', high: 'in alto', low: 'in basso',
    onlyNumbers: 'Si contano solo i numeri, mai il testo',
  },
  weekdays: ['do', 'lu', 'ma', 'me', 'gi', 've', 'sa'],
  nextLanguage: 'Scorri in alto su Maiusc per la lingua successiva',
  tapToForget: 'Tocca una parola per dimenticarla',
  noWords: 'Ancora nessuna parola tua',
  addWord: 'Aggiungi una parola',
  phrases: {
    ask: 'Fissa “{}”', refuse: 'No', add: 'Fissa ciò che hai scritto',
    addHint: 'Scrivi prima la frase in un campo di testo.', tapToRemove: 'Tocca una frase per rimuoverla', none: 'Ancora nessuna frase',
  },
  myColour: 'Il mio colore',
  myPhoto: 'La mia foto',
  themeGroups: { Neutral: 'Neutri', Accent: 'Accento', Tints: 'Pastello', Deep: 'Scuri', Gradients: 'Sfumature', Classic: 'Classici' },
  shortcutSet: (key, text) => `Scorri in basso su ${key} per «${text}»`,
  notices: {
    pinned: 'Fissata: {}', writePhrase: 'Scrivi prima almeno due parole',
    theme: 'Tema: {}', nextColour: 'Tocca ancora per il colore successivo', nextPhoto: 'Tocca ancora per un’altra foto', clips: 'Tocca per inserire, scorri a sinistra per togliere',
    talk: 'La dettatura non è ancora collegata', agent: 'L’agente non è ancora collegato', spell: 'Nuova parola: a destra per aggiungerla, a sinistra per smettere',
    newWord: 'Nuova parola: {}', tapKey: 'Tocca un tasto per «{}»', tapToRemove: 'Tocca un tasto per togliere la scorciatoia', noShortcut: '{} non ha scorciatoie',
    backTo: 'Di nuovo {}', added: 'Aggiunta al dizionario: {}', forgot: 'Tolta dal dizionario: {}',
    correctionOn: 'La correzione è attiva', correctionOff: 'La correzione è disattivata', noPhoto: 'La foto non è ancora disponibile su iPhone',
    needsAccess: 'Consenti l’accesso completo per usare gli appunti', cannotSelect: 'iOS non permette alle tastiere di selezionare testo',
    selectFirst: 'Prima seleziona del testo', emptyClipboard: 'Negli appunti non c’è testo', pasteDenied: 'Il sistema non ha permesso di incollare',
    pasteFailed: 'Incollare non è riuscito', pasteTooLate: 'Non incollato: il campo di testo è cambiato', photoFailed: 'La scelta della foto non è riuscita',
    fetching: 'Un attimo, scarichiamo {}', wordsReady: 'Le parole sono pronte',
    wordsNeedAccess: 'Niente correzione: dai l’accesso completo', wordsOffline: 'Niente correzione: nessuna rete',
    wordsNotFound: 'Niente correzione: parole non sul server', wordsMissing: 'Niente correzione: download non riuscito', wordsDamaged: 'Niente correzione: download danneggiato',
  },
  keys: { all: 'tutto', cut: 'taglia', copy: 'copia', paste: 'incol.', undo: 'annul.', done: 'Fine', pasteButton: 'Incolla' },
  labels: {
    done: 'Fine', search: 'Cerca emoji (in inglese)', backToEmoji: 'Torna a tutte le emoji', remove: 'Cancella', forget: 'Dimentica questa parola',
    needsAccess: 'Suono e vibrazione richiedono l’accesso completo: Impostazioni, App, Flicky, Tastiere.',
    emojiGroups: ['Usate di recente', 'Faccine e persone', 'Animali e natura', 'Cibo e bevande', 'Attività', 'Viaggi e luoghi', 'Oggetti', 'Simboli', 'Bandiere'],
  },
};
return { IT };
})();
const part33 = (() => {
const NL        = {
  start: { title: 'Je taal', hint: 'In welke taal wil je typen? Meer talen vind je in de instellingen: houd 123 vast.' },
  settingsTitle: 'Instellingen',
  statisticsTitle: 'Statistieken',
  lesson: 'Typ slordig, veeg naar rechts',
  offOn: ['uit', 'aan'],
  settings: {
    icons: { title: 'Pictogrammen', hint: 'De plaatjes op shift, backspace en de agentknop.', options: ['ronde lijn', 'twee tinten', 'pijlen'] },
    keyLayout: { title: 'Toetsvorm', hint: '‘Van thema’ gebruikt de vorm die bij het thema hoort.', options: ['van thema', 'vlak', 'hoekig', 'zacht', 'rond', 'pil'] },
    scheme: { title: 'Licht of donker', hint: 'Automatisch volgt je telefoon.', options: ['automatisch', 'licht', 'donker'] },
    size: { title: 'Toetshoogte', hint: 'Maakt ook het hele toetsenbord lager of hoger.', options: ['mini', 'klein', 'normaal', 'groot', 'enorm'] },
    lift: { title: 'Plaats van het toetsenbord', hint: 'Tilt de toetsen weg van de onderrand van het scherm.', options: ['laag', 'midden', 'hoog'] },
    hand: { title: 'Eén hand', hint: 'Schuift de toetsen naar één kant, voor typen met één duim.', options: ['links', 'beide', 'rechts'] },
    highlightsRow: { title: 'Middelste rij donkerder', hint: 'Laat zien waar de middelste rij is.', options: [] },
    popUps: { title: 'Letter boven de vinger', hint: 'Toont de aangeraakte letter vergroot.', options: [] },
    bottomRow: {
      title: 'Onderste rij', options: ['zichtbaar', 'alleen actieknop', 'verborgen'],
      hint: '123, spatiebalk en actieknop. Zonder deze rij veeg je naar rechts voor een spatie. Veeg op shift naar rechts voor cijfers en houd daar ABC vast voor deze instellingen.',
    },
    action: {
      title: 'Actieknop', hint: 'Wat de knop rechts van de spatiebalk doet. Agent doet nog niets.',
      options: ['Agent', 'Enter', 'Emoji', 'Symbolen', 'Ongedaan maken', 'Taal', 'Klembord', 'Woordenboek', 'Instellingen', 'Verbergen'],
    },
    numberRow: { title: 'Cijferrij', hint: 'Zet 1 tot 0 boven de letters.', options: [] },
    periodKey: { title: 'Punttoets', hint: 'Zet een punt naast de spatiebalk.', options: [] },
    bar: { title: 'Regel boven de toetsen', hint: 'Toont woordsuggesties, je snelteksten of niets.', options: ['woorden', 'snelteksten', 'uit'] },
    split: { title: 'Gesplitst toetsenbord', hint: 'Twee helften voor twee duimen. Automatisch splitst alleen op brede schermen.', options: ['automatisch', 'aan', 'uit'] },
    sound: { title: 'Geluid', hint: 'Een klik bij elke toets.', options: [] },
    vibration: { title: 'Trillen', hint: 'Een kort tikje bij elke toets en veeg.', options: ['uit', 'licht', 'middel', 'sterk'] },
    swipeReach: { title: 'Veeglengte', hint: 'Hoe ver een vinger beweegt voordat het als veeg telt.', options: ['normaal', 'lang', 'heel lang'] },
    holdTime: { title: 'Vasthoudtijd', hint: 'Hoe lang een vinger rust voordat het als vasthouden telt. Met ‘lang’ duurt het ook langer voordat een veeg naar links meer woorden wist.', options: ['kort', 'normaal', 'lang'] },
    deleteSpeed: { title: 'Wissnelheid', hint: 'Hoe snel woorden verdwijnen zolang een veeg naar links blijft liggen. Normaal en snel versnellen, langzaam houdt één tempo.', options: ['langzaam', 'normaal', 'snel'] },
    holdsShortcut: { title: 'Vasthouden voor sneltekst', hint: 'Een letter vasthouden schrijft de sneltekst, net als omlaag vegen.', options: [] },
    corrects: { title: 'Autocorrectie', hint: 'Verbetert een woord als je het afmaakt. Veeg omhoog voor je eigen woord en omlaag voor de volgende suggestie. Wis terug tot een woord om de suggesties ervan weer te zien. Veeg nog eens omhoog op je eigen woord, of tik het in de balk aan, om het aan het woordenboek toe te voegen.', options: [] },
    capitalizes: { title: 'Automatische hoofdletters', hint: 'Aan het begin van een zin.', options: [] },
    learnsWords: { title: 'Woorden leren', hint: 'Voegt een woord toe aan je woordenboek als je het twee keer hebt behouden.', options: [] },
    readsPrevious: { title: 'Vorig woord gebruiken', hint: 'Verbetert beter door naar het vorige woord te kijken.', options: [] },
    touchZones: { title: 'Waarschijnlijke letters groter', hint: 'Letters die waarschijnlijk volgen, raak je makkelijker. Je ziet geen verschil.', options: [] },
    learnsTouch: { title: 'Mijn aanraking leren', hint: 'Verplaatst elke toets naar waar je vinger echt landt. Omschakelen wist wat is geleerd.', options: [] },
    suggestsNext: { title: 'Volgende woorden', hint: 'Stelt woorden voor die kunnen volgen; tik er een aan om het te schrijven. Leert alleen op deze telefoon welke woorden je vaak na elkaar schrijft. Uitzetten vergeet ze.', options: [] },
    pinsPhrases: { title: 'Vastgezette zinnen', hint: 'Bewaart zinnen die je vaak schrijft. Ze staan boven de toetsen in een leeg veld en als je er een begint te schrijven. Vraagt na drie keer versturen of een zin vast moet, en telt daarvoor zonder de tekst.', options: [] },
    phrases: { title: 'Je zinnen', hint: 'Zet een zin vast of verwijder er een.', options: [] },
    skinTone: { title: 'Huidskleur', hint: 'Voor alle mensen en handen.', options: [] },
    theme: { title: 'Thema', hint: 'Kleuren en achtergrond van de toetsen.', options: [] },
    languages: { title: 'Talen', hint: 'Zet talen aan en kies hun lettervolgorde. Veeg op shift omhoog voor de volgende.', options: [] },
    shortcut: { title: 'Nieuwe sneltekst', hint: 'Zet je laatst geschreven tekst op een letter. Veeg op die letter omlaag om hem te schrijven.', options: [] },
    words: { title: 'Woordenboek', hint: 'Je eigen woorden. Ze worden nooit verbeterd.', options: [] },
    clips: { title: 'Klembord', hint: 'Teksten die je met dit toetsenbord hebt geplakt.', options: [] },
    feedback: { title: 'Feedback', hint: 'Ideeën en problemen stuur je vanuit de Flicky-app.', options: [] },
  },
  sections: { look: 'Uiterlijk', keys: 'Toetsen', touch: 'Aanraking', typing: 'Typen', emoji: 'Emoji', own: 'Je woorden en teksten', experimental: 'Experimenteel' },
  statistics: {
    week: 'Woorden in de laatste 7 dagen', today: 'Vandaag', allWords: 'Alle woorden', corrected: 'Verbeterd', all: 'Alle statistieken', lastWeek: 'Laatste 7 dagen',
    best: 'Beste van de laatste 30 dagen', start: 'Sinds het begin', words: 'Woorden', letters: 'Letters', deleted: 'Gewiste woorden', shortcuts: 'Snelteksten',
    emoji: 'Emoji', learned: 'Geleerde woorden', aim: 'Trefpunt', left: 'links', right: 'rechts', high: 'hoog', low: 'laag',
    onlyNumbers: 'Alleen aantallen worden geteld, nooit tekst',
  },
  weekdays: ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'],
  nextLanguage: 'Veeg op shift omhoog voor de volgende taal',
  tapToForget: 'Tik op een woord om het te vergeten',
  noWords: 'Nog geen eigen woorden',
  addWord: 'Woord toevoegen',
  phrases: {
    ask: '“{}” vastzetten', refuse: 'Nee', add: 'Zet vast wat je schreef',
    addHint: 'Schrijf de zin eerst in een tekstveld.', tapToRemove: 'Tik op een zin om die te verwijderen', none: 'Nog geen zinnen',
  },
  myColour: 'Mijn kleur',
  myPhoto: 'Mijn foto',
  themeGroups: { Neutral: 'Neutraal', Accent: 'Accent', Tints: 'Pastel', Deep: 'Donker', Gradients: 'Verloop', Classic: 'Klassiek' },
  shortcutSet: (key, text) => `Veeg op ${key} omlaag voor ‘${text}’`,
  notices: {
    pinned: 'Vastgezet: {}', writePhrase: 'Schrijf eerst minstens twee woorden',
    theme: 'Thema: {}', nextColour: 'Tik nog eens voor de volgende kleur', nextPhoto: 'Tik nog eens voor een andere foto', clips: 'Tik om in te voegen, veeg links om te wissen',
    talk: 'Spraak is nog niet verbonden', agent: 'De agent is nog niet verbonden', spell: 'Nieuw woord: veeg rechts om toe te voegen, links om te stoppen',
    newWord: 'Nieuw woord: {}', tapKey: 'Tik op een toets voor ‘{}’', tapToRemove: 'Tik op een toets om de sneltekst te wissen', noShortcut: '{} heeft geen sneltekst',
    backTo: 'Terug naar {}', added: 'Toegevoegd aan woordenboek: {}', forgot: 'Uit woordenboek verwijderd: {}',
    correctionOn: 'Correctie staat aan', correctionOff: 'Correctie staat uit', noPhoto: 'Een foto kan nog niet op iPhone',
    needsAccess: 'Sta volledige toegang toe voor het klembord', cannotSelect: 'iOS laat toetsenborden geen tekst selecteren',
    selectFirst: 'Selecteer eerst tekst', emptyClipboard: 'Het klembord bevat geen tekst', pasteDenied: 'Het systeem stond plakken niet toe',
    pasteFailed: 'Plakken is niet gelukt', pasteTooLate: 'Niet geplakt: het tekstveld is veranderd', photoFailed: 'Foto kiezen is niet gelukt',
    fetching: 'Even geduld, we downloaden {}', wordsReady: 'De woorden zijn klaar',
    wordsNeedAccess: 'Geen correctie: sta volledige toegang toe', wordsOffline: 'Geen correctie: geen verbinding',
    wordsNotFound: 'Geen correctie: woorden niet op de server', wordsMissing: 'Geen correctie: download mislukt', wordsDamaged: 'Geen correctie: download beschadigd',
  },
  keys: { all: 'alles', cut: 'knip', copy: 'kopie', paste: 'plak', undo: 'terug', done: 'Klaar', pasteButton: 'Plakken' },
  labels: {
    done: 'Klaar', search: 'Zoek emoji (Engels)', backToEmoji: 'Terug naar alle emoji', remove: 'Wissen', forget: 'Dit woord vergeten',
    needsAccess: 'Geluid en trillen hebben volledige toegang nodig: Instellingen, Apps, Flicky, Toetsenborden.',
    emojiGroups: ['Laatst gebruikt', 'Smileys en mensen', 'Dieren en natuur', 'Eten en drinken', 'Activiteiten', 'Reizen en plaatsen', 'Objecten', 'Symbolen', 'Vlaggen'],
  },
};
return { NL };
})();
const part34 = (() => {
const PT        = {
  start: { title: 'Seu idioma', hint: 'Em que idioma você quer digitar? Há mais nos ajustes: segure 123.' },
  settingsTitle: 'Ajustes',
  statisticsTitle: 'Estatísticas',
  lesson: 'Digite sem mirar, deslize para a direita',
  offOn: ['não', 'sim'],
  settings: {
    icons: { title: 'Ícones', hint: 'As imagens nas teclas de maiúsculas, apagar e agente.', options: ['linha arredondada', 'dois tons', 'setas'] },
    keyLayout: { title: 'Formato das teclas', hint: '“Do tema” usa o formato próprio do tema.', options: ['do tema', 'plano', 'quadrado', 'suave', 'redondo', 'pílula'] },
    scheme: { title: 'Claro ou escuro', hint: 'Automático segue o seu celular.', options: ['automático', 'claro', 'escuro'] },
    size: { title: 'Altura das teclas', hint: 'Também deixa o teclado inteiro mais baixo ou mais alto.', options: ['mínima', 'pequena', 'normal', 'grande', 'enorme'] },
    lift: { title: 'Posição do teclado', hint: 'Afasta as teclas da borda inferior da tela.', options: ['baixa', 'média', 'alta'] },
    hand: { title: 'Uma mão', hint: 'Leva as teclas para um lado, para digitar com um só polegar.', options: ['esquerda', 'ambas', 'direita'] },
    highlightsRow: { title: 'Linha do meio mais escura', hint: 'Mostra onde fica a linha do meio.', options: [] },
    popUps: { title: 'Letra acima do dedo', hint: 'Mostra ampliada a letra tocada.', options: [] },
    bottomRow: {
      title: 'Linha de baixo', options: ['visível', 'só botão de ação', 'oculta'],
      hint: '123, barra de espaço e botão de ação. Sem ela, deslize para a direita para um espaço. Deslize para a direita no Shift para os números e segure ABC para estes ajustes.',
    },
    action: {
      title: 'Botão de ação', hint: 'O que faz o botão à direita da barra de espaço. Agente ainda não faz nada.',
      options: ['Agente', 'Enter', 'Emojis', 'Símbolos', 'Desfazer', 'Idioma', 'Área de transferência', 'Dicionário', 'Ajustes', 'Ocultar'],
    },
    numberRow: { title: 'Linha de números', hint: 'Coloca de 1 a 0 acima das letras.', options: [] },
    periodKey: { title: 'Tecla de ponto', hint: 'Coloca um ponto ao lado da barra de espaço.', options: [] },
    bar: { title: 'Faixa acima das teclas', hint: 'Mostra palavras sugeridas, seus atalhos ou nada.', options: ['palavras', 'atalhos', 'nada'] },
    split: { title: 'Teclado dividido', hint: 'Duas metades para dois polegares. Automático só divide em telas largas.', options: ['automático', 'sim', 'não'] },
    sound: { title: 'Som', hint: 'Um clique a cada tecla.', options: [] },
    vibration: { title: 'Vibração', hint: 'Um toque curto a cada tecla e a cada deslize.', options: ['não', 'leve', 'média', 'forte'] },
    swipeReach: { title: 'Comprimento do deslize', hint: 'Quanto o dedo se move até contar como deslize.', options: ['normal', 'longo', 'muito longo'] },
    holdTime: { title: 'Tempo de toque longo', hint: 'Quanto o dedo fica parado até contar como toque longo. Com “longo”, também demora mais para apagar outras palavras ao deslizar para a esquerda.', options: ['curto', 'normal', 'longo'] },
    deleteSpeed: { title: 'Velocidade ao apagar', hint: 'A rapidez com que as palavras somem enquanto o dedo fica parado depois de deslizar para a esquerda. Normal e rápida aceleram, lenta mantém o ritmo.', options: ['lenta', 'normal', 'rápida'] },
    holdsShortcut: { title: 'Segurar para o atalho', hint: 'Segurar uma letra escreve o atalho dela, como deslizar para baixo.', options: [] },
    corrects: { title: 'Correção automática', hint: 'Corrige uma palavra quando você a termina. Deslize para cima para voltar à sua palavra e para baixo para a próxima sugestão. Apague até chegar a uma palavra para ver as sugestões dela de novo. Deslize de novo para cima na sua palavra, ou toque nela na barra, para adicioná-la ao dicionário.', options: [] },
    capitalizes: { title: 'Maiúsculas automáticas', hint: 'No começo de uma frase.', options: [] },
    learnsWords: { title: 'Aprender palavras', hint: 'Adiciona uma palavra ao dicionário quando você a manteve duas vezes.', options: [] },
    readsPrevious: { title: 'Usar a palavra anterior', hint: 'Corrige melhor ao olhar a palavra anterior.', options: [] },
    touchZones: { title: 'Letras prováveis maiores', hint: 'As letras que devem vir em seguida são mais fáceis de acertar. Você não vê diferença.', options: [] },
    learnsTouch: { title: 'Aprender meu toque', hint: 'Move cada tecla para onde o seu dedo realmente cai. Mudar este ajuste apaga o que foi aprendido.', options: [] },
    suggestsNext: { title: 'Próximas palavras', hint: 'Sugere palavras que podem vir a seguir; toque em uma para escrevê-la. Aprende só neste telefone quais palavras você costuma escrever em sequência. Ao desativar, elas são esquecidas.', options: [] },
    pinsPhrases: { title: 'Frases fixadas', hint: 'Guarda frases que você escreve muito. Elas aparecem acima das teclas em um campo vazio e quando você começa uma. Pergunta se deve fixar uma frase enviada três vezes, contada sem o texto.', options: [] },
    phrases: { title: 'Suas frases', hint: 'Fixe uma frase ou remova uma.', options: [] },
    skinTone: { title: 'Tom de pele', hint: 'Para todas as pessoas e mãos.', options: [] },
    theme: { title: 'Tema', hint: 'Cores e fundo das teclas.', options: [] },
    languages: { title: 'Idiomas', hint: 'Ative idiomas e escolha a ordem das letras. Deslize para cima no Shift para passar ao próximo.', options: [] },
    shortcut: { title: 'Novo atalho', hint: 'Coloca seu último texto em uma letra. Deslize para baixo nessa letra para escrevê-lo.', options: [] },
    words: { title: 'Dicionário', hint: 'Suas próprias palavras. Elas nunca são corrigidas.', options: [] },
    clips: { title: 'Área de transferência', hint: 'Textos que você colou com este teclado.', options: [] },
    feedback: { title: 'Feedback', hint: 'Envie ideias e problemas pelo app Flicky.', options: [] },
  },
  sections: { look: 'Aparência', keys: 'Teclas', touch: 'Toque', typing: 'Digitação', emoji: 'Emojis', own: 'Suas palavras e textos', experimental: 'Em testes' },
  statistics: {
    week: 'Palavras nos últimos 7 dias', today: 'Hoje', allWords: 'Todas as palavras', corrected: 'Corrigidas', all: 'Todas as estatísticas', lastWeek: 'Últimos 7 dias',
    best: 'Melhor dos últimos 30 dias', start: 'Desde o início', words: 'Palavras', letters: 'Letras', deleted: 'Palavras apagadas', shortcuts: 'Atalhos',
    emoji: 'Emojis', learned: 'Palavras aprendidas', aim: 'Mira', left: 'à esquerda', right: 'à direita', high: 'acima', low: 'abaixo',
    onlyNumbers: 'Só números são contados, nunca o texto',
  },
  weekdays: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
  nextLanguage: 'Deslize para cima no Shift para o próximo idioma',
  tapToForget: 'Toque em uma palavra para esquecê-la',
  noWords: 'Ainda não há palavras suas',
  addWord: 'Adicionar uma palavra',
  phrases: {
    ask: 'Fixar “{}”', refuse: 'Não', add: 'Fixar o que você escreveu',
    addHint: 'Escreva primeiro a frase em um campo de texto.', tapToRemove: 'Toque em uma frase para removê-la', none: 'Ainda não há frases',
  },
  myColour: 'Minha cor',
  myPhoto: 'Minha foto',
  themeGroups: { Neutral: 'Neutros', Accent: 'Destaque', Tints: 'Pastel', Deep: 'Escuros', Gradients: 'Degradês', Classic: 'Clássicos' },
  shortcutSet: (key, text) => `Deslize para baixo em ${key} para “${text}”`,
  notices: {
    pinned: 'Fixada: {}', writePhrase: 'Escreva primeiro pelo menos duas palavras',
    theme: 'Tema: {}', nextColour: 'Toque de novo para a próxima cor', nextPhoto: 'Toque de novo para outra foto', clips: 'Toque para inserir, deslize à esquerda para remover',
    talk: 'O ditado ainda não está conectado', agent: 'O agente ainda não está conectado', spell: 'Palavra nova: à direita para adicionar, à esquerda para parar',
    newWord: 'Palavra nova: {}', tapKey: 'Toque em uma tecla para “{}”', tapToRemove: 'Toque em uma tecla para remover o atalho', noShortcut: '{} não tem atalho',
    backTo: 'De volta a {}', added: 'Adicionada ao dicionário: {}', forgot: 'Removida do dicionário: {}',
    correctionOn: 'A correção está ativada', correctionOff: 'A correção está desativada', noPhoto: 'A foto ainda não está disponível no iPhone',
    needsAccess: 'Permita o acesso total para usar a área de transferência', cannotSelect: 'O iOS não deixa teclados selecionarem texto',
    selectFirst: 'Primeiro selecione um texto', emptyClipboard: 'A área de transferência não tem texto', pasteDenied: 'O sistema não permitiu colar',
    pasteFailed: 'Não foi possível colar', pasteTooLate: 'Não colado: o campo de texto mudou', photoFailed: 'Não foi possível escolher a foto',
    fetching: 'Um momento, baixando {}', wordsReady: 'As palavras estão prontas',
    wordsNeedAccess: 'Sem correção: permita o acesso total', wordsOffline: 'Sem correção: sem conexão',
    wordsNotFound: 'Sem correção: palavras fora do servidor', wordsMissing: 'Sem correção: falha no download', wordsDamaged: 'Sem correção: download danificado',
  },
  keys: { all: 'tudo', cut: 'cortar', copy: 'copiar', paste: 'colar', undo: 'desf.', done: 'OK', pasteButton: 'Colar' },
  labels: {
    done: 'OK', search: 'Buscar emojis (em inglês)', backToEmoji: 'Voltar a todos os emojis', remove: 'Apagar', forget: 'Esquecer esta palavra',
    needsAccess: 'Som e vibração precisam de acesso total: Ajustes, Apps, Flicky, Teclados.',
    emojiGroups: ['Usados recentemente', 'Carinhas e pessoas', 'Animais e natureza', 'Comida e bebida', 'Atividades', 'Viagens e lugares', 'Objetos', 'Símbolos', 'Bandeiras'],
  },
};
return { PT };
})();
const part35 = (() => {
const { DE } = part28;
const { EN } = part29;
const { ES } = part30;
const { FR } = part31;
const { IT } = part32;
const { NL } = part33;
const { PT } = part34;
/** The languages of the settings and the notices; the keyboard types in more. */
const TEXTS                                   = { en: EN, de: DE, nl: NL, fr: FR, it: IT, es: ES, pt: PT };
const INTERFACE_LANGUAGES = Object.keys(TEXTS)                       ;
/** The language of the phone, such as "pt-BR" or "de_CH", or English when the keyboard does not have it. */
function interfaceLanguage(locale        )                    {
  const [code] = locale.toLowerCase().split(/[-_]/);
  return INTERFACE_LANGUAGES.find((language) => language === code) ?? 'en';
}
function textsFor(locale        )        {
  return TEXTS[interfaceLanguage(locale)];
}
return { INTERFACE_LANGUAGES, interfaceLanguage, textsFor };
})();
const part36 = (() => {
const { Controller } = part27;
const { EMOJI_GROUPS } = part6;
const { lastGrapheme } = part3;
const { storedName } = part14;
const { phoneLanguage } = part1;
const { CONTEXT_LENGTH, PLAIN_FIELD, Session, TEXT_FIELD } = part24;
const { parseSettings, toned } = part11;
const { textsFor } = part35;
/** What the app offers; every value that crosses is text, a number, a boolean or a file. */
/** What the app calls. */
/** iOS may give only the current line or sentence before the cursor; known is what this keyboard wrote before it. */
function wholeContext(known        , given        )         {
  const isPart = given.length > 0 ? known.endsWith(given) : known.endsWith('\n');
  return isPart ? known : given;
}
/** Gives the session the text that the app reports and returns all the text that is known now. */
function report(session         , known        , given        , givesAllText         , hasOther          )         {
  const isEmpty = given === '' && hasOther === false;
  const text = givesAllText || isEmpty ? given : wholeContext(known, given);
  // iOS shows the text before a line only when the cursor gets there.
  if (!givesAllText) session.reveal(text);
  session.sync(text, hasOther);
  return text;
}
/** How many characters an edit may delete; certain counts those at the end of known that iOS showed. */
function allowedOf({ insert }      , known        , certain        )         {
  if (insert.length > 0 || certain > 0) return certain;
  // iOS may give no text on a blank line; one character is then the line break before it. An emoji waits until iOS shows it.
  return lastGrapheme(known).length > 1 ? 0 : 1;
}
/** The parts of a view that take the longest to read and that most touches leave alone. */
const STEADY = ['palette', 'layout', 'faces']         ;
/** Writes views as JSON without the steady parts that the app already has. */
function drawer()                         {
  let sent                = {};
  return (view) => {
    const known = STEADY.filter((part) => sent[part] === view[part]);
    sent = view;
    const pressed = view.pressed === null ? -1 : view.layout.keys.indexOf(view.pressed);
    return JSON.stringify({ ...view, pressed, ...Object.fromEntries(known.map((part) => [part, undefined])) });
  };
}
function groupsOf({ emoji, labels }      )         {
  const { recent, skinTone } = emoji ?? { recent: [], skinTone: 0 };
  const groups = [{ emojis: recent }, ...EMOJI_GROUPS];
  return JSON.stringify(groups.map(({ emojis }, at) => ({ name: labels.emojiGroups[at], emojis, shown: emojis.map((one) => toned(one, skinTone)) })));
}
/** The settings show whether a tap opens the app, so the host has openApp only where the phone does. */
function appOpener(phone       )                        {
  return phone.openApp === undefined ? {} : { openApp: () => phone.openApp?.() };
}
/** locale is the language of the texts, and phoneLocale the first one of the phone, for which there may be no texts. */
function start(phone       , settings        , learned        , locale        , phoneLocale        )           {
  let known = '';
  /** The end of known that iOS showed or that was written since; the cursor may have left the rest. */
  let certain = 0;
  let isTextField = true;
  let shown      ;
  const drawable = drawer();
  const apply = ({ deleteBefore, insert }      )       => {
    known = (known.slice(0, Math.max(0, known.length - deleteBefore)) + insert).slice(-2 * CONTEXT_LENGTH);
    certain = Math.max(0, certain - deleteBefore) + insert.length;
    if (deleteBefore > 0 || insert.length > 0) phone.edit(deleteBefore, insert);
  };
  const write = (edit      )       => {
    const allowed = allowedOf(edit, known, certain);
    if (edit.deleteBefore <= allowed) {
      apply(edit);
      return;
    }
    if (edit.insert.length === 0) {
      apply({ deleteBefore: allowed, insert: '' });
      session.shorten(allowed);
    }
    session.sync(known);
  };
  const host       = {
    edit: write,
    act: (action) => phone.act(action),
    moveCursor: (steps) => { known = ''; certain = 0; phone.moveCursor(steps); },
    enter: () => { known += '\n'; certain++; phone.enter(); },
    hide: () => phone.hide(),
    switchKeyboard: () => phone.switchKeyboard(),
    save: (saved) => phone.keep('settings', JSON.stringify(saved)),
    now: () => new Date(),
    choosePhoto: () => {
      if (phone.choosePhoto === undefined) controller.tell('noPhoto');
      else phone.choosePhoto();
    },
    ...appOpener(phone),
    paste: () => phone.paste(),
    fetchWords: (downloads) => phone.fetchWords(JSON.stringify(downloads)),
    phoneLanguage: phoneLanguage(phoneLocale),
    vibrate: (strength) => phone.vibrate(strength),
    click: (sound) => phone.click(sound),
  };
  const library          = {
    has: (name) => phone.has(storedName(name)),
    dictionary: (language) => phone.read(storedName(`${language}.dict`)),
    pairs: (language) => phone.read(storedName(`${language}.pairs`)),
    characters: (language) => phone.read(storedName(`${language}.words`)),
  };
  const session          = new Session(phone, library, learned.length === 0 ? [] : JSON.parse(learned)            , {
    learned: (words) => phone.keep('learned', JSON.stringify(words)),
    committed: (commit) => controller.wordFinished(commit),
  });
  const schedule = (callback            , milliseconds        )               => {
    const timer = phone.startTimer(callback, milliseconds);
    return () => phone.stopTimer(timer);
  };
  const controller             = new Controller(session, host, textsFor(locale), parseSettings(settings), schedule, (view) => {
    shown = view;
    phone.draw(drawable(view));
  });
  return {
    enterField: (isText, capitalizes, layer) => {
      known = '';
      certain = 0;
      isTextField = isText;
      session.start('', isText ? { ...TEXT_FIELD, capitalize: capitalizes } : PLAIN_FIELD);
      controller.open(layer);
    },
    sync: (text, hasOther) => {
      known = report(session, known, text, phone.givesAllText === true, hasOther);
      certain = text.length;
      controller.refresh();
    },
    loseText: () => {
      known = '';
      certain = 0;
      session.loseContext();
      controller.refresh();
    },
    setScreen: (width, height, isDark, isHalfFolded) => {
      const screen         = { width, height, halfFolded: isHalfFolded === true };
      controller.setSystemDark(isDark);
      controller.setScreen(screen);
    },
    down: (id, x, y, time) => controller.down(id, x, y, time),
    move: (id, x, y) => controller.move(id, x, y),
    up: (id) => controller.up(id),
    cancel: () => controller.cancel(),
    tapBar: (index) => controller.tapBar(index),
    choose: (row, option) => controller.choose(row, option),
    emojiGroups: () => groupsOf(shown),
    pickEmoji: (emoji) => controller.pickEmoji(emoji),
    scrolledTo: (group) => controller.scrolledTo(group),
    pasted: (text, isSecret) => controller.pasted(text, isTextField && isSecret !== true),
    photoChosen: (path) => controller.photoChosen(path),
    wordsArrived: (names) => controller.wordsArrived(names.split(' ')),
    wordsFailed: (names, reason) => controller.wordsFailed(names.split(' '), reason),
    tell: (notice) => controller.tell(notice),
    stop: () => {
      controller.cancel();
      controller.save();
    },
    close: () => {
      controller.close();
      session.close();
    },
  };
}
return { wholeContext, start };
})();
const part37 = (() => {
const { start: startKeyboard } = part36;
/** What the C++ part of the Android app puts into the script. */
const timers = new Map                    ();
let lastTimer = 0;
let keyboard                  = null;
const phone        = {
  givesAllText: true,
  open: (dictionary, keys) => app.open(dictionary, keys),
  attach: (number, table, file) => app.attach(number, table, file),
  close: (number) => app.close(number),
  ask: (number, question, text) => app.ask(number, question, text),
  read: (name) => app.read(name),
  has: (name) => app.send('has', name) === 'true',
  fetchWords: (downloads) => { app.send('fetchWords', downloads); },
  edit: (deleteBefore, insert) => { app.send('edit', deleteBefore, insert); },
  act: (action) => { app.send('act', action); },
  moveCursor: (steps) => { app.send('moveCursor', steps); },
  enter: () => { app.send('enter'); },
  hide: () => { app.send('hide'); },
  switchKeyboard: () => { app.send('switchKeyboard'); },
  paste: () => { app.send('paste'); },
  vibrate: (strength) => { app.send('vibrate', strength); },
  click: (sound) => { app.send('click', sound); },
  keep: (key, value) => { app.send('keep', key, value); },
  draw: (view) => { app.send('draw', view); },
  choosePhoto: () => { app.send('choosePhoto'); },
  openApp: () => { app.send('openApp'); },
  startTimer: (callback, milliseconds) => {
    lastTimer++;
    timers.set(lastTimer, callback);
    app.send('startTimer', lastTimer, milliseconds);
    return lastTimer;
  },
  stopTimer: (timer) => { if (timers.delete(timer)) app.send('stopTimer', timer); },
};
/** locale is the first language of the phone, such as "pt-BR". */
function start(settings        , learned        , locale        )       {
  keyboard = startKeyboard(phone, settings, learned, locale, locale);
}
/** Calls a function of the keyboard; values is a JSON list. */
function call(name                , values        )                     {
  if (keyboard === null) throw new Error('the keyboard has not started');
  const run = keyboard[name]                                                ;
  return run(...JSON.parse(values)             );
}
function fire(timer        )       {
  const callback = timers.get(timer);
  timers.delete(timer);
  callback?.();
}
return { start, call, fire };
})();
return part37;
})();
