import { EN } from '../entry/src/main/ets/engine/texts/en';
import { defaultSettings } from '../entry/src/main/ets/engine/settings';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Language, Library } from '../entry/src/main/ets/engine/languages';
import type { Key, Shape } from '../entry/src/main/ets/engine/layout';
import { centerOf, letterLayout } from '../entry/src/main/ets/engine/layout';
import { buildLexicon } from '../scripts/lexicon';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { CONTEXT_LENGTH, PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Edit, FieldRules, Memory } from '../entry/src/main/ets/engine/session';
import { buildPairs } from '../scripts/pairs';
import { SENTENCE_START } from '../entry/src/main/ets/engine/wordbook';
import type { NativeEngine } from '../entry/src/main/ets/engine/wordbook';
import { libraryOf } from './library';
import { native } from './native';
import { ENGLISH, GERMAN } from './words';
import { shapeOf } from './shape';

function sessionWith(learned: string[], memory: Memory): Session {
  return new Session(native, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), learned, memory);
}

/** The word that the next swipe would write, or the one that the last swipe wrote. */
function bestOf(session: Session): string {
  const { words, index } = session.options();
  return words[index];
}

/** A text field that applies the edits a session returns. */
class Field {
  text = '';
  readonly learned: string[][] = [];
  readonly commits: boolean[] = [];
  readonly session: Session;

  constructor(language: Language) {
    this.session = sessionWith([], {
      learned: (words) => { this.learned.push(words); },
      committed: ({ corrected }) => { this.commits.push(corrected); },
    });
    this.session.setLanguage(language);
    this.session.start('', TEXT_FIELD);
  }

  apply(edit: Edit): this {
    this.text = this.text.slice(0, this.text.length - edit.deleteBefore) + edit.insert;
    return this;
  }

  type(letters: string): this {
    for (const letter of letters) {
      const { keys } = letterLayout(this.session.currentLanguage(), shapeOf(0, false));
      const key = keys.find((k) => k.label === letter);
      // A held key gives a letter without a key, such as ü.
      this.apply(this.session.type(letter, key === undefined ? null : centerOf(key)));
    }
    return this;
  }

  words(...words: string[]): this {
    for (const word of words) this.type(word).apply(this.session.swipeRight());
    return this;
  }
}

test('typing sloppy words with right swipes gives a clean sentence', () => {
  const field = new Field('en').words('hwllo', 'teh', 'quick', 'dog');
  assert.equal(field.text, 'Hello the quick dog ');
  field.apply(field.session.swipeRight());
  assert.equal(field.text, 'Hello the quick dog. ');
  assert.equal(field.words('i').text, 'Hello the quick dog. I ');
});

test('German nouns, umlauts and compounds are written correctly', () => {
  const field = new Field('de').words('das', 'haus', 'ist', 'schon', 'und', 'grosser');
  assert.equal(field.text, 'Das Haus ist schön und größer ');
  assert.equal(new Field('de').words('die', 'haustur', 'haustür', 'arbeitszeit').text.split(' ')[2], 'Haustür');
  assert.equal(new Field('de').words('die', 'arbeitszeit').text, 'Die Arbeitszeit ');
});

test('cycling walks through the alternatives and back to the typed text', () => {
  const field = new Field('en').words('the', 'ther');
  const { words, index } = field.session.options();
  assert.deepEqual([words[0], words.includes('there')], ['ther', true]);
  for (let i = index + 1; i < words.length; i++) assert.equal(field.apply(field.session.cycle(1)).text, `The ${words[i]} `);
  for (let i = words.length - 2; i >= 0; i--) assert.equal(field.apply(field.session.cycle(-1)).text, `The ${words[i]} `);
  const other = new Field('en').words('the', 'ther');
  const before = other.text;
  other.apply(other.session.cycle(1)).apply(other.session.cycle(-1));
  assert.equal(other.text, before);
});

test('cycling after punctuation changes the punctuation', () => {
  const field = new Field('en').words('hello').apply({ deleteBefore: 0, insert: '' });
  field.apply(field.session.swipeRight());
  assert.equal(field.text, 'Hello. ');
  assert.equal(field.apply(field.session.cycle(1)).text, 'Hello, ');
  assert.equal(field.apply(field.session.swipeRight()).text, 'Hello? ');
});

test('a left swipe deletes a word with its spaces, or a run of punctuation', () => {
  const field = new Field('en').words('hello', 'world');
  field.apply(field.session.swipeRight());
  assert.equal(field.apply(field.session.deleteWord()).text, 'Hello world');
  assert.equal(field.apply(field.session.deleteWord()).text, 'Hello ');
  assert.equal(field.apply(field.session.deleteWord()).text, '');
  assert.deepEqual(field.session.deleteWord(), { deleteBefore: 1, insert: '', removed: '' });
});

test('backspace removes one character and a whole emoji', () => {
  const field = new Field('en').type('he');
  assert.equal(field.apply(field.session.backspace()).text, 'H');
  field.text = 'ok 😀';
  field.session.start(field.text, TEXT_FIELD);
  assert.equal(field.apply(field.session.backspace()).text, 'ok ');
});

test('a word finished after moving the cursor back is still corrected', () => {
  const field = new Field('en');
  field.text = 'Say hwll';
  field.session.start(field.text, TEXT_FIELD);
  assert.equal(field.words('o').text, 'Say hello ');
});

test('learned words are kept as typed and reported for storage', () => {
  const field = new Field('en').words('the').type('zorgblat');
  field.apply(field.session.cycle(-1));
  field.session.teach();
  assert.equal(field.text, 'The zorgblat ');
  assert.deepEqual(field.learned, [['zorgblat']]);
  assert.equal(field.words('zorgblst').text, 'The zorgblat zorgblat ');
});

test('an unknown word typed twice is learned', () => {
  const field = new Field('en').words('the', 'zorgblat', 'the');
  assert.deepEqual(field.learned, []);
  field.words('zorgblat', 'the');
  assert.deepEqual(field.learned, [['zorgblat']]);
});

test('password fields get no correction, capitals or learning', () => {
  const field = new Field('en');
  field.session.start('', PLAIN_FIELD);
  assert.equal(field.words('teh', 'zorgblat', 'zorgblat', 'x').text, 'teh zorgblat zorgblat x ');
  field.type('zorg').apply(field.session.cycle(-1));
  assert.equal(field.session.teach(), null);
  assert.deepEqual(field.learned, []);
});

test('correction can be switched off', () => {
  const field = new Field('en');
  field.session.setHabits({ corrects: false, capitalizes: true, learnsWords: true, readsPrevious: true, suggestsNext: false });
  assert.equal(field.words('teh').text, 'Teh ');
});

test('shift capitalises one letter, twice locks capitals', () => {
  const field = new Field('en').words('the');
  field.session.tapShift();
  assert.equal(field.type('lo').text, 'The Lo');
  field.session.tapShift();
  field.session.tapShift();
  assert.equal(field.type('ab').text, 'The LoAB');
  field.session.tapShift();
  assert.equal(field.type('c').text, 'The LoABc');
  const lower = new Field('en');
  lower.session.tapShift();
  assert.equal(lower.type('ab').text, 'ab');
});

test('correction keeps the capitals the user typed', () => {
  const field = new Field('en').words('the');
  field.session.tapShift();
  field.session.tapShift();
  assert.equal(field.words('hwllo').text, 'The HELLO ');
});

test('punctuation typed after a word takes the place of its space', () => {
  const field = new Field('en').words('hello');
  assert.equal(field.apply(field.session.typeSymbol('!')).text, 'Hello!');
  assert.equal(field.apply(field.session.typeSymbol('1')).text, 'Hello!1');
});

test('words with digits stay as typed', () => {
  const field = new Field('en').words('the').type('h');
  field.apply(field.session.typeSymbol('2'));
  assert.equal(field.words('o').text, 'The h2o ');
});

test('finishing a word before Enter corrects it without a space', () => {
  const field = new Field('en').type('hwllo');
  assert.equal(field.apply(field.session.finishWord()).text, 'Hello');
});

test('options show the correction before it is applied', () => {
  const field = new Field('en').type('hwllo');
  assert.deepEqual(field.session.options(), { words: ['Hwllo', 'Hello', 'Help'], index: 1 });
  field.apply(field.session.swipeRight()).apply(field.session.cycle(1));
  assert.deepEqual(field.session.options(), { words: ['Hwllo', 'Hello', 'Help'], index: 2 });
});

test('a word learned at the start of a sentence is stored without the automatic capital', () => {
  const field = new Field('en').type('zorgblat');
  assert.equal(field.apply(field.session.cycle(-1)).text, 'Zorgblat ');
  field.session.teach();
  assert.deepEqual(field.learned, [['zorgblat']]);
  const named = new Field('en').words('the');
  named.session.tapShift();
  named.type('kai').apply(named.session.cycle(-1));
  named.session.teach();
  assert.deepEqual(named.learned, [['Kai']]);
});

test('a word in capitals at the start of a sentence is learned in capitals', () => {
  for (const [first, shifts, rest, wanted] of [['k', 2, 'pmgx', 'KPMGX'], ['i', 1, 'zorg', 'iZorg'], ['q', 0, '', 'q']] as const) {
    const field = new Field('en').type(first);
    for (let i = 0; i < shifts; i++) field.session.tapShift();
    field.type(rest).apply(field.session.cycle(-1));
    assert.equal(field.session.teach()?.word, wanted);
  }
});

test('a sync with the expected text keeps the alternatives; other text starts again', () => {
  const field = new Field('en').words('hwllo');
  field.session.sync('Hello ');
  assert.equal(field.apply(field.session.cycle(1)).text, 'Help ');
  field.text = 'Moved wrol';
  field.session.sync(field.text);
  assert.deepEqual(field.session.cycle(1).insert.slice(-1), ' ');
  field.session.sync('');
  assert.deepEqual(field.session.options().words, []);
  field.session.sync('by hel');
  assert.equal(field.session.options().words.includes('help'), true);
});

test('text revealed by deleting is picked up by the next sync', () => {
  const field = new Field('en').type('a');
  field.text = 'one tehA';
  field.apply(field.session.backspace());
  field.session.sync(field.text);
  assert.equal(field.apply(field.session.swipeRight()).text, 'one the ');
});

test('a rare word that equals a common one without its apostrophe becomes the common one', () => {
  const field = new Field('en').words('they', 'wont');
  assert.equal(field.text, "They won't ");
  assert.equal(field.apply(field.session.cycle(-1)).text, 'They wont ');
});

test('a valid word is never replaced by a more common neighbour', () => {
  assert.equal(new Field('en').words('they', 'held', 'fox', 'on').text, 'They held fox on ');
});

function continued(text: string): Field {
  const field = new Field('en');
  field.text = text;
  field.session.start(text, TEXT_FIELD);
  return field;
}

test('a left swipe removes exactly one unit of text', () => {
  const cases: [string, string][] = [
    ['one two', 'one '], ['one two  ', 'one '], ["I don't", 'I '], ['so (yes).)', 'so (yes'], ['cost 5€', 'cost 5'],
    ['a 1990', 'a '], ['x’s', ''], ['   ', ''], ['end?!', 'end'],
  ];
  for (const [before, after] of cases) {
    const field = continued(before);
    assert.equal(field.apply(field.session.deleteWord()).text, after, before);
  }
});

test('capitals start sentences only', () => {
  const cases: [string, string][] = [
    ['', 'A'], ['Hi. ', 'A'], ['Hi? ', 'A'], ['Hi! ', 'A'], ['Hi, ', 'a'], ['line\n', 'A'], ['3.', 'a'], ['Hi ', 'a'], ['  ', 'A'],
  ];
  for (const [before, letter] of cases) assert.equal(continued(before).type('a').text, before + letter, before);
});

test('a right swipe without a word before it adds a plain space', () => {
  for (const before of ['', '  ', '(']) {
    const field = continued(before);
    assert.equal(field.apply(field.session.swipeRight()).text, `${before} `);
  }
});

test('a right swipe after a line end or two spaces adds a plain space and keeps the text before it', () => {
  for (const before of ['Hello. \n ', 'Hello\n ', 'Hello.  ', 'Hello  ', 'Hello.\n\n']) {
    const field = continued(before);
    assert.equal(field.apply(field.session.swipeRight()).text, `${before} `);
  }
});

test('a right swipe after typed punctuation moves on to the next mark', () => {
  const field = continued('Well; ');
  assert.equal(field.apply(field.session.swipeRight()).text, 'Well. ');
  const mark = continued('. ');
  assert.equal(mark.apply(mark.session.swipeRight()).text, ', ');
});

test('words with digits at either end stay as typed', () => {
  for (const word of ['teh0', 'teh9', '0teh', '9teh']) {
    const field = continued(`the ${word}`);
    assert.equal(field.apply(field.session.swipeRight()).text, `the ${word} `);
  }
});

test('choosing a known alternative teaches nothing', () => {
  const field = new Field('en').words('the');
  for (let i = 0; i < 3; i++) {
    field.type('ther').apply(field.session.swipeRight()).apply(field.session.cycle(1));
    field.type('a').apply(field.session.swipeRight());
  }
  assert.deepEqual(field.learned, []);
});

test('rejecting a correction twice teaches the word', () => {
  const field = new Field('en').words('the');
  for (let i = 0; i < 2; i++) {
    field.type('hwllo').apply(field.session.swipeRight()).apply(field.session.cycle(-1));
    assert.equal(field.text.endsWith('hwllo '), true);
    field.type('a').apply(field.session.swipeRight());
  }
  assert.deepEqual(field.learned, [['hwllo']]);
  assert.equal(field.words('hwllo').text.endsWith('hwllo '), true);
});

test('undo takes back the last 50 edits', () => {
  const field = new Field('en').type('a'.repeat(60));
  for (let i = 0; i < 60; i++) field.apply(field.session.undo());
  assert.equal(field.text.length, 10);
});

test('stored learned words are known from the start', () => {
  const session = sessionWith(['Kaiju'], { learned: () => {}, committed: () => {} });
  session.start('the kaiju', TEXT_FIELD);
  assert.deepEqual(session.swipeRight(), { deleteBefore: 5, insert: 'Kaiju ', removed: 'kaiju' });
  session.setLanguage('de');
  session.start('das kaijj', TEXT_FIELD);
  assert.deepEqual(session.swipeRight(), { deleteBefore: 5, insert: 'Kaiju ', removed: 'kaijj' });
});

test('actions on an empty field do nothing harmful', () => {
  const field = new Field('en');
  assert.deepEqual(field.session.cycle(1), { deleteBefore: 0, insert: '' });
  assert.deepEqual(field.session.cycle(-1), { deleteBefore: 0, insert: '' });
  assert.deepEqual(field.session.finishWord(), { deleteBefore: 0, insert: '' });
  assert.deepEqual(field.session.options(), { words: [], index: 0 });
});

test('a closing mark keeps its place unless a corrected word ends in a space', () => {
  const marked = continued('one. ');
  assert.equal(marked.apply(marked.session.typeSymbol('!')).text, 'one. !');
  const open = continued('one ');
  assert.equal(open.apply(open.session.typeSymbol('(')).text, 'one (');
});

test('emoji and shortcut texts are inserted unchanged and never learned', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.insert('🎉'));
  assert.equal(field.text, 'Hello 🎉');
  assert.equal(field.apply(field.session.backspace()).text, 'Hello ');
  assert.deepEqual(field.learned, []);
});

test('text that was inserted stays as it is when a space or Enter follows', () => {
  for (const text of ['me@acme.de', 'Yunaik', 'teh', 'Best teh. ']) {
    const field = new Field('en').words('hello');
    field.apply(field.session.insert(text)).session.sync(field.text);
    assert.deepEqual([field.session.options().words, field.session.finishWord().insert, field.session.cycle(-1).insert], [[], '', '']);
    assert.equal(field.apply(field.session.swipeRight()).text, `Hello ${text} `);
    assert.equal(field.apply(field.session.undo()).apply(field.session.swipeRight()).text, `Hello ${text} `);
  }
});

test('inserted text that the user writes on is corrected, and a mark can follow it', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.insert('te')).type('h');
  assert.equal(field.apply(field.session.swipeRight()).text, 'Hello the ');
  field.apply(field.session.insert('teh')).apply(field.session.swipeRight());
  assert.equal(field.apply(field.session.swipeRight()).text, 'Hello the teh. ');
  field.apply(field.session.insert('tehx')).apply(field.session.backspace());
  assert.equal(field.apply(field.session.swipeRight()).text, 'Hello the teh. the ');
});

test('inserted text stays also when what followed it was deleted again', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.insert('teh'));
  for (const add of [() => field.type('x'), () => field.apply(field.session.swipeRight()), () => field.apply(field.session.typeSymbol('.'))]) {
    add().apply(field.session.backspace());
    assert.equal(field.apply(field.session.swipeRight()).text, 'Hello teh ');
    field.apply(field.session.undo());
  }
  field.apply(field.session.swipeRight()).session.backspace();
  field.session.shorten(1);
  assert.deepEqual(field.session.options().words, []);
});

test('inserted text that undo brings back stays as it is', () => {
  const field = new Field('en');
  field.apply(field.session.insert('teh')).apply(field.session.deleteWord()).apply(field.session.undo());
  assert.equal(field.apply(field.session.swipeRight()).text, 'teh ');
});

test('inserted text that the app cut and the user wrote on is corrected', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.insert('tex')).session.deleteWord();
  field.session.shorten(1);
  field.text = 'Hello te';
  assert.equal(field.type('h').apply(field.session.swipeRight()).text, 'Hello the ');
});

test('inserted text that was cut and written on is corrected', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.insert('tex')).apply(field.session.backspace()).type('h');
  assert.equal(field.apply(field.session.swipeRight()).text, 'Hello the ');
});

test('the same text in another field is not inserted text', () => {
  const field = new Field('en');
  field.apply(field.session.insert('teh')).session.start('teh', TEXT_FIELD);
  assert.equal(field.apply(field.session.swipeRight()).text, 'the ');
});

test('inserted text that the app deleted only in part is a word again', () => {
  const inserted = (deleted: number, left: string): Field => {
    const field = new Field('en').words('hello');
    field.apply(field.session.insert('tehx')).session.deleteWord();
    field.session.shorten(deleted);
    field.text = left;
    field.session.sync(left);
    return field.apply(field.session.swipeRight());
  };
  assert.equal(inserted(0, 'Hello tehx').text, 'Hello tehx ');
  assert.equal(inserted(1, 'Hello teh').text, 'Hello the ');
});

test('each finished word reports whether it was corrected', () => {
  assert.deepEqual(new Field('en').words('hwllo', 'the', 'dog').commits, [true, false, false]);
});

test('a word that is picked or kept as typed is reported once, however often it changes later', () => {
  const field = new Field('en').type('hwllo');
  field.apply(field.session.pick(field.session.options().words.indexOf('Hello')));
  assert.deepEqual(field.commits, [true]);
  field.apply(field.session.cycle(1)).apply(field.session.pick(0)).apply(field.session.swipeRight());
  assert.deepEqual(field.commits, [true]);
  field.type('hwllo').apply(field.session.cycle(-1));
  assert.deepEqual(field.commits, [true, false]);
});

test('the last run of text is offered for a shortcut', () => {
  assert.equal(continued('write to me@example.org ').session.lastRun(), 'me@example.org');
  assert.equal(continued('one\ntwo').session.lastRun(), 'two');
  assert.equal(continued('').session.lastRun(), '');
});

test('the known text never starts with half an emoji', () => {
  const text = `a${'😀'.repeat(130)}b`;
  const opened = continued(text);
  const synced = new Field('en');
  synced.session.sync(text);
  const typed = continued(text.slice(0, -1)).type('b');
  for (const { session } of [opened, synced, typed]) assert.equal(session.lastRun(), `${'😀'.repeat(127)}b`);
});

test('a text that loses half an emoji at its start is not taken for the whole text', () => {
  const text = `a${'😀'.repeat(130)}b`;
  const field = new Field('en');
  field.session.sync(text);
  field.text = text;
  field.apply(field.session.backspace()).session.sync(field.text);
  assert.equal(field.apply(field.session.undo()).text, text);
});

test('changing the board shape keeps the unfinished word correctable', () => {
  const field = new Field('en').type('hwll');
  field.session.setShape(shapeOf(16, true));
  assert.equal(field.apply(field.session.type('o', null)).text, 'Hwllo');
  assert.equal(field.apply(field.session.swipeRight()).text, 'Hello ');
});

test('a missing space between two common words is added', () => {
  assert.equal(new Field('en').words('they', 'areyou', 'thedog').text, 'They are you the dog ');
});

test('ss becomes ß only where that spelling is clearly more common', () => {
  assert.equal(new Field('de').words('die', 'strasse', 'masse').text, 'Die Straße Masse ');
});

/** A field for passwords, addresses or numbers. */
function plainField(): Field {
  const field = new Field('en');
  field.session.start('', PLAIN_FIELD);
  return field;
}

test('a plain field shows no suggestions and gives no text to shortcuts', () => {
  const field = plainField().type('secret');
  assert.deepEqual(field.session.options().words, []);
  assert.equal(field.session.lastRun(), '');
  assert.equal(field.session.isPrivate(), true);
});

test('a plain field keeps exactly what was typed', () => {
  const field = plainField().type('teh').apply(plainField().session.insert(''));
  field.apply(field.session.swipeRight()).apply(field.session.typeSymbol('.'));
  assert.equal(field.text, 'teh .');
  field.apply(field.session.swipeRight()).apply(field.session.swipeRight());
  assert.equal(field.text, 'teh .  ');
  field.apply(field.session.cycle(1)).apply(field.session.cycle(-1)).apply(field.session.finishWord());
  assert.equal(field.text, 'teh .  ');
  assert.deepEqual([field.learned, field.commits], [[], []]);
});

test('words with digits are never learned', () => {
  const field = new Field('en');
  for (let i = 0; i < 4; i++) {
    field.type('b');
    field.apply(field.session.typeSymbol('4')).apply(field.session.typeSymbol('7')).apply(field.session.swipeRight());
  }
  field.type('b').apply(field.session.typeSymbol('9')).apply(field.session.cycle(-1));
  assert.equal(field.session.teach(), null);
  assert.deepEqual(field.learned, []);
});

test('backspace and the word delete remove whole emoji', () => {
  const field = new Field('en');
  field.apply(field.session.insert('👨‍👩‍👧👍🏽')).apply(field.session.backspace());
  assert.equal(field.text, '👨‍👩‍👧');
  field.apply(field.session.deleteWord());
  assert.equal(field.text, '');
});

test('deleting a word does not count as keeping it', () => {
  const field = new Field('en');
  for (let i = 0; i < 4; i++) {
    field.words('zorgblat').apply(field.session.deleteWord());
    assert.equal(field.text, '');
  }
  assert.deepEqual(field.learned, []);
});

test('a new line starts a sentence, and unknown text does not', () => {
  const field = new Field('en').words('hello');
  field.session.newLine();
  assert.equal(field.session.isUpper(), true);
  field.words('hello');
  field.session.loseContext();
  assert.equal(field.session.isUpper(), false);
  field.session.sync('Hello. ');
  assert.equal(field.session.isUpper(), true);
});

test('undo takes back edits one by one, and nothing after a change by the app', () => {
  const field = new Field('en').words('hwllo', 'teh');
  assert.equal(field.text, 'Hello the ');
  for (const text of ['Hello teh', 'Hello te', 'Hello t', 'Hello ', 'Hwllo']) assert.equal(field.apply(field.session.undo()).text, text);
  field.session.sync('Something else ');
  assert.deepEqual(field.session.undo(), { deleteBefore: 0, insert: '' });
});

for (const sync of [
  (session: Session, text: string): void => session.sync(text),
  (session: Session, text: string): void => {
    session.reveal(text);
    session.sync(text);
  },
]) test('undo brings back deleted words that were longer than the known text, with their suggestions', () => {
  const run = Array.from({ length: 150 }, (_, i) => i).join('x').slice(0, 300 - 'Hello '.length);
  const field = continued(`${run}. `);
  field.words('hwllo').session.sync(field.text.slice(-CONTEXT_LENGTH));
  field.apply(field.session.deleteWord()).apply(field.session.deleteWord()).apply(field.session.deleteWord());
  assert.equal(field.session.hasText(), false);
  sync(field.session, field.text.slice(-CONTEXT_LENGTH));
  for (let i = 0; i < 3; i++) field.apply(field.session.undo());
  assert.equal(field.text, `${run}. Hello `);
  assert.equal(field.apply(field.session.cycle(1)).text, `${run}. Help `);
});

test('undo writes nothing after a deletion that left a letter or that went past the known text', () => {
  for (const [known, deletions, shown] of [['ab', 1, 'Other a'], ['b', 2, 'Other']] as const) {
    const field = new Field('en');
    field.session.sync(known);
    for (let i = 0; i < deletions; i++) field.session.backspace();
    field.session.reveal(shown);
    field.session.sync(shown);
    assert.deepEqual([field.session.undo(), field.session.undo()], [{ deleteBefore: 0, insert: '' }, { deleteBefore: 0, insert: '' }]);
  }
});

test('text that came into view later, or that was not deleted, is a change by the app', () => {
  for (const shown of [['', 'Other '], ['Hello '], ['Hel']]) {
    const field = new Field('en').words('hwllo');
    field.apply(field.session.deleteWord());
    for (const text of shown) {
      field.session.reveal(text);
      field.session.sync(text);
    }
    assert.deepEqual(field.session.undo(), { deleteBefore: 0, insert: '' });
  }
});

test('a tapped suggestion replaces the word, and another tap replaces that', () => {
  const field = new Field('en').type('hwllo');
  assert.equal(field.apply(field.session.pick(0)).text, 'Hwllo ');
  assert.equal(field.apply(field.session.pick(1)).text, 'Hello ');
  assert.equal(field.apply(field.session.pick(9)).text, 'Hello ');
});

test('capitals and word learning can be off', () => {
  const field = new Field('en');
  field.session.setHabits({ corrects: true, capitalizes: false, learnsWords: false, readsPrevious: true, suggestsNext: false });
  for (let i = 0; i < 4; i++) field.type('zorgblat').apply(field.session.swipeRight());
  assert.equal(field.text, 'zorgblat zorgblat zorgblat zorgblat ');
  assert.deepEqual(field.learned, []);
});

test('a closed session has released every dictionary', () => {
  let [opened, closed] = [0, 0];
  const counting = {
    ...native,
    open: (dictionary: ArrayBuffer, keys: string) => { opened++; return native.open(dictionary, keys); },
    close: (book: number) => { closed++; native.close(book); },
  };
  const session = new Session(counting, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), [], { learned: () => {}, committed: () => {} });
  session.setShape(shapeOf(12, true));
  session.setLanguage('de');
  session.close();
  assert.equal(opened, 2);
  assert.equal(closed, opened);
});

test('only the language in use is loaded, and changing it releases the last one', () => {
  const loaded: string[] = [];
  let open = 0;
  const counting = {
    ...native,
    open: (dictionary: ArrayBuffer, keys: string) => { open++; return native.open(dictionary, keys); },
    close: (book: number) => { open--; native.close(book); },
  };
  const library: Library = { has: () => true, dictionary: (language) => { loaded.push(language); return buildLexicon(ENGLISH, 'en'); }, pairs: () => null, characters: () => new ArrayBuffer(0) };
  const session = new Session(counting, library, [], { learned: () => {}, committed: () => {} });
  assert.deepEqual(loaded, ['en']);
  const before = open;
  session.setLanguage('de');
  session.setLanguage('de');
  assert.deepEqual(loaded, ['en', 'de']);
  assert.equal(open, before);
});

test('keys that move give the same touch another meaning without opening the dictionary again', () => {
  let opened = 0;
  const counting = { ...native, open: (dictionary: ArrayBuffer, keys: string) => { opened++; return native.open(dictionary, keys); } };
  const dictionary = buildLexicon([{ word: 'so', freq: 100 }, { word: 'do', freq: 100 }], 'en');
  const session = new Session(counting, libraryOf({ en: dictionary, de: dictionary }, {}), [], { learned: () => {}, committed: () => {} });
  const best = (shape: Shape): string => {
    session.setShape(shape);
    session.start('x ', TEXT_FIELD);
    const { x, y } = centerOf(letterLayout('en', shape).keys.find(({ label }) => label === 'a') as Key);
    session.type('a', { x, y });
    session.type('o', null);
    const { words, index } = session.options();
    return words[index];
  };
  const whole = shapeOf(0, false);
  assert.equal(best(whole), 'so');
  assert.equal(best({ ...whole, letters: { en: 'dvorak', de: 'qwertz' } }), 'ao');
  assert.equal(best({ ...whole, numberRow: true }), 'so');
  assert.equal(opened, 1);
});

test('a space is expected after common words, never in private fields', () => {
  const dictionary = buildLexicon([{ word: 'often', freq: 100 }, { word: 'seldom', freq: 99 }], 'en');
  const session = new Session(native, libraryOf({ en: dictionary, de: dictionary }, {}), [], { learned: () => {}, committed: () => {} });
  const isFinishedAfter = (text: string, rules: FieldRules): boolean => {
    session.start(text, rules);
    return session.isFinished();
  };
  assert.equal(isFinishedAfter('often', TEXT_FIELD), true);
  assert.equal(isFinishedAfter('ofte', TEXT_FIELD), false);
  assert.equal(isFinishedAfter('seldom', TEXT_FIELD), false);
  assert.equal(isFinishedAfter('often', PLAIN_FIELD), false);
});

test('a layout chosen for another language is used after changing to it', () => {
  const field = new Field('en');
  const shape = { ...shapeOf(0, false), letters: { en: 'qwerty', de: 'azerty' } } as const;
  field.session.setShape(shape);
  field.session.setLanguage('de');
  const { keys } = letterLayout('de', shape);
  for (const letter of 'hqus') field.apply(field.session.type(letter, centerOf(keys.find((key) => key.label === letter)!)));
  assert.equal(bestOf(field.session), 'Haus');
});

test('a rare word that was hit by accident gives way, and the same word typed with care stays', () => {
  const dictionary = buildLexicon([{ word: 'ford', freq: 150 }, { word: 'fore', freq: 60 }, { word: 'rude', freq: 1 }, { word: 'ride', freq: 200 }], 'en');
  const type = (word: string, lean: number, toward: string): string => {
    const session = new Session(native, libraryOf({ en: dictionary, de: dictionary }, {}), [], { learned: () => {}, committed: () => {} });
    session.start('and ', TEXT_FIELD);
    const { keys } = letterLayout('en', shapeOf(0, false));
    const middle = (letter: string) => centerOf(keys.find((key) => key.label === letter)!);
    [...word].forEach((letter, i) => {
      const [from, to] = [middle(letter), middle(toward[i])];
      session.type(letter, { x: from.x + lean * (to.x - from.x), y: from.y + lean * (to.y - from.y) });
    });
    return bestOf(session);
  };
  assert.equal(type('fore', 0, 'ford'), 'fore');
  assert.equal(type('fore', 0.45, 'ford'), 'ford');
  assert.equal(type('rude', 0.45, 'ride'), 'rude');
});

test('a real word that is always replaced can be taught, by swiping up or by keeping it twice', () => {
  const dictionary = buildLexicon([{ word: 'make', freq: 200 }, { word: 'mane', freq: 60 }], 'en');
  const { keys } = letterLayout('en', shapeOf(0, false));
  const middle = (letter: string) => centerOf(keys.find((key) => key.label === letter)!);
  const learned: string[][] = [];
  const open = () => {
    const session = new Session(native, libraryOf({ en: dictionary, de: dictionary }, {}), [], { learned: (words) => learned.push(words), committed: () => {} });
    session.start('the ', TEXT_FIELD);
    return session;
  };
  const type = (session: Session) => [...'mane'].forEach((letter, i) => {
    const [from, to] = [middle(letter), middle('make'[i])];
    session.type(letter, { x: from.x + 0.45 * (to.x - from.x), y: from.y + 0.45 * (to.y - from.y) });
  });
  const swiped = open();
  type(swiped);
  assert.equal(bestOf(swiped), 'make');
  swiped.cycle(-1);
  swiped.teach();
  type(swiped);
  assert.equal(bestOf(swiped), 'mane');
  const kept = open();
  for (let i = 0; i < 2; i++) {
    type(kept);
    kept.swipeRight();
    kept.cycle(-1);
    kept.insert(' ');
  }
  type(kept);
  assert.equal(bestOf(kept), 'mane');
  assert.deepEqual(learned, [['mane'], ['mane']]);
});

test('ordinary words are not stored when they are kept or taught', () => {
  const field = new Field('en').type('hello');
  field.apply(field.session.cycle(-1));
  field.session.teach();
  field.words('hello', 'help', 'quick').apply(field.session.cycle(1)).words('dog');
  assert.deepEqual(field.learned, []);
});

test('undo never removes text at another place that ends with the same letters', () => {
  const field = new Field('en');
  field.session.sync('');
  field.type('t');
  field.session.sync('T');
  field.session.sync('THello caT');
  assert.deepEqual(field.session.undo(), { deleteBefore: 0, insert: '' });
});

test('picking an option that is gone writes nothing', () => {
  const field = new Field('en').words('hello');
  field.session.loseContext();
  assert.deepEqual(field.session.pick(1), { deleteBefore: 0, insert: '' });
  field.type('hwllo');
  assert.deepEqual(field.session.pick(20), { deleteBefore: 0, insert: '' });
});

test('the keys keep showing capitals while the text is unknown, but typing does not use them', () => {
  const field = new Field('en');
  assert.equal(field.session.looksUpper(), true);
  field.session.loseContext();
  field.session.loseContext();
  assert.equal(field.session.looksUpper(), true);
  assert.equal(field.session.isUpper(), false);
  field.session.tapShift();
  field.session.tapShift();
  assert.equal(field.session.looksUpper(), true);
  field.session.sync('hello');
  assert.equal(field.session.looksUpper(), false);
});

test('word pairs follow the previous word, the start of a sentence, and the setting', () => {
  const dictionary = buildLexicon([{ word: 'lick', freq: 120 }, { word: 'luck', freq: 120 }, { word: 'good', freq: 200 }], 'en');
  const words = buildPairs([{ previous: 'good', next: 'luck', freq: 220 }, { previous: 'a', next: 'luck', freq: 220 }, { previous: SENTENCE_START, next: 'lick', freq: 220 }], 6);
  const best = (before: string, readsPrevious: boolean): string => {
    const session = new Session(native, libraryOf({ en: dictionary, de: dictionary }, { en: words, de: words }), [], { learned: () => {}, committed: () => {} });
    session.setHabits({ corrects: true, capitalizes: false, learnsWords: true, readsPrevious, suggestsNext: false });
    session.start('', TEXT_FIELD);
    session.sync(before);
    [...'lpck'].forEach((letter) => session.type(letter, null));
    return bestOf(session);
  };
  assert.equal(best('good ', true), 'luck');
  assert.equal(best('so good, ', true), 'luck');
  assert.equal(best('a ', true), 'luck');
  assert.equal(best('good ¿', true), 'lick');
  assert.equal(best('good. ', true), 'lick');
  assert.equal(best('good\n', true), 'lick');
  assert.equal(best('', true), 'lick');
  assert.equal(best('good ', false), best('zorg ', true));
});

test('a slightly commoner spelling with an accent wins only where the accent has no key', () => {
  const dictionary = buildLexicon([{ word: 'sole', freq: 150 }, { word: 'solé', freq: 160 }], 'en');
  const best = (language: Language): string => {
    const session = new Session(native, libraryOf({ en: dictionary, es: dictionary }, {}), [], { learned: () => {}, committed: () => {} });
    session.setLanguage(language);
    session.start('x ', TEXT_FIELD);
    [...'sole'].forEach((letter) => session.type(letter, null));
    return bestOf(session);
  };
  assert.equal(best('es'), 'solé');
  assert.equal(best('en'), 'sole');
});

test('keeping a plain word is not learned where accents are left out, and swiping up on it is', () => {
  const dictionary = buildLexicon([{ word: 'esta', freq: 150 }, { word: 'está', freq: 170 }], 'en');
  const learned: string[][] = [];
  const session = new Session(native, libraryOf({ en: dictionary, pt: dictionary }, {}), [], { learned: (words) => learned.push(words), committed: () => {} });
  session.setLanguage('pt');
  session.start('ela ', TEXT_FIELD);
  const type = (): void => [...'esta'].forEach((letter) => session.type(letter, null));
  for (let i = 0; i < 3; i++) {
    type();
    session.swipeRight();
    session.cycle(-1);
    assert.equal(bestOf(session), 'esta');
  }
  session.start('ela ', TEXT_FIELD);
  type();
  assert.equal(bestOf(session), 'está');
  assert.deepEqual(learned, []);
  session.cycle(-1);
  session.teach();
  assert.deepEqual(learned, [['esta']]);
});

test('a new word that is kept twice is still learned where accents are left out', () => {
  const dictionary = buildLexicon([{ word: 'zork', freq: 150 }], 'en');
  const learned: string[][] = [];
  const session = new Session(native, libraryOf({ en: dictionary, pt: dictionary }, {}), [], { learned: (words) => learned.push(words), committed: () => {} });
  session.setLanguage('pt');
  session.start('ela ', TEXT_FIELD);
  for (let i = 0; i < 2; i++) {
    [...'zorg'].forEach((letter) => session.type(letter, null));
    session.swipeRight();
    assert.deepEqual(session.options(), { words: ['zorg', 'zork'], index: 1 });
    session.cycle(-1);
  }
  session.insert('!');
  assert.deepEqual(learned, [['zorg']]);
});

test('letters that continue a taught word are expected too', () => {
  const session = sessionWith(['automaus'], { learned: () => {}, committed: () => {} });
  session.start('', TEXT_FIELD);
  [...'auto'].forEach((letter) => session.type(letter, null));
  assert.ok(session.nextLetters().has('m'));
});

test('Enter in a private field reports no word', () => {
  const field = new Field('en');
  field.session.start('', PLAIN_FIELD);
  field.type('hwllo').apply(field.session.finishWord());
  assert.equal(field.text, 'hwllo');
  assert.deepEqual(field.commits, []);
});

test('a taught word and the dictionary compete by how well they fit the touches', () => {
  const field = new Field('en');
  field.type('hwlko').apply(field.session.cycle(-1));
  field.session.teach();
  field.apply(field.session.swipeRight());
  assert.equal(field.words('hrllo').text, 'Hwlko. Hello ');
  assert.equal(field.words('hwlkp').text, 'Hwlko. Hello hwlko ');
});

for (const [deleted, back] of [[0, ''], [2, 'o '], [6, 'Kaixo ']] as const) test(`undo gives back only the ${deleted} characters that the app could delete`, () => {
  const field = new Field('en');
  field.session.start('hi Kaixo ', TEXT_FIELD);
  assert.deepEqual(field.session.deleteWord(), { deleteBefore: 6, insert: '', removed: 'Kaixo ' });
  field.session.shorten(deleted);
  field.session.sync('hi Kaixo '.slice(0, 9 - deleted));
  assert.deepEqual(field.session.undo(), { deleteBefore: 0, insert: back });
});

for (const text of ['Kaixo ', 'ab1c ', ' ', '. ']) test(`swipes after ${JSON.stringify(text)} that was there already change nothing`, () => {
  const field = new Field('en');
  field.session.start(text, TEXT_FIELD);
  assert.deepEqual([field.session.cycle(-1), field.session.cycle(1), field.session.teach()], [{ deleteBefore: 0, insert: '' }, { deleteBefore: 0, insert: '' }, null]);
});

test('one swipe up brings back the typed word also when it is a suggestion by itself', () => {
  for (const typed of ['wont', 'dont', 'help', 'hrlp', 'fog', 'teh']) {
    const one = new Field('en').words('the').type(typed);
    const best = bestOf(one.session);
    one.apply(one.session.swipeRight());
    if (best !== typed) assert.equal(one.apply(one.session.cycle(-1)).text, `The ${typed} `);
  }
});

/** Types "hwllo" and the next word, deletes that again and swipes up. */
function keepLate(field: Field): Field {
  field.words('hwllo').type('w').apply(field.session.deleteWord()).apply(field.session.cycle(-1));
  return field;
}

test('a word brought back after the next one was deleted is learned when it is kept twice', () => {
  const field = new Field('en').words('the');
  keepLate(field).type('world').apply(field.session.swipeRight());
  assert.deepEqual([field.text, field.learned], ['The hwllo world ', []]);
  keepLate(field).type('world').apply(field.session.swipeRight());
  assert.deepEqual([field.text, field.learned], ['The hwllo world hwllo world ', [['hwllo']]]);
});

test('a word that changes again before the next one is finished is not learned', () => {
  const field = new Field('en').words('the');
  for (let i = 0; i < 3; i++) {
    keepLate(field).apply(field.session.cycle(1)).type('world').apply(field.session.swipeRight());
  }
  assert.deepEqual([field.text, field.learned], ['The hello world hello world hello world ', []]);
});

test('one word counts once, however often it changes', () => {
  const field = new Field('en').words('the');
  keepLate(field).apply(field.session.backspace()).apply(field.session.cycle(1)).apply(field.session.cycle(-1));
  field.type('world').apply(field.session.swipeRight());
  assert.deepEqual([field.text, field.learned], ['The hwllo world ', []]);
});

test('a corrected word counts also when an emoji or the end of the field follows', () => {
  for (const end of ['emoji', 'field']) {
    const field = new Field('en').words('the');
    for (let i = 0; i < 2; i++) {
      field.words('hwllo').apply(field.session.cycle(-1));
      if (end === 'emoji') field.apply(field.session.insert('😂')).apply(field.session.insert(' '));
      else field.apply(field.session.finishWord());
    }
    assert.deepEqual(field.learned, [['hwllo']], end);
  }
});

test('a deleted word does not count', () => {
  const field = new Field('en').words('the');
  for (let i = 0; i < 3; i++) field.words('hwllo').apply(field.session.cycle(-1)).apply(field.session.deleteWord());
  assert.deepEqual([field.text, field.learned], ['The ', []]);
});

test('a tap forgets a learned word that is written with its own capitals', () => {
  const field = new Field('en').words('the');
  field.session.add('McFoo');
  field.words('mcfoo');
  assert.equal(field.text, 'The McFoo ');
  assert.deepEqual(field.session.teach(), { word: 'McFoo', isAdded: false });
});

for (const direction of [1, -1] as const) test(`after undo a swipe ${direction === 1 ? 'down' : 'up'} changes the whole word again`, () => {
  for (const typed of ['helloo', 'hellp', 'andd', 'thee', 'hwllo']) {
    const field = new Field('en').words('the').type(typed);
    const best = bestOf(field.session);
    field.apply(field.session.swipeRight()).apply(field.session.undo());
    assert.equal(field.text, `The ${typed}`);
    field.apply(field.session.cycle(direction));
    assert.equal(field.text, `The ${direction === 1 ? best : typed} `);
  }
});

test('a corrected word that is brought back counts also when the next word ends with Enter', () => {
  const field = new Field('en');
  for (let i = 0; i < 2; i++) {
    field.words('the', 'hwllo').apply(field.session.cycle(-1));
    field.type('world').apply(field.session.finishWord());
    field.session.start('', TEXT_FIELD);
  }
  assert.deepEqual(field.learned, [['hwllo']]);
});

test('a word that is brought back before a full stop can be taught', () => {
  const field = new Field('en').words('the', 'hwllo');
  field.apply(field.session.typeSymbol('.')).apply(field.session.cycle(-1));
  assert.deepEqual([field.text, bestOf(field.session)], ['The hwllo.', 'hwllo']);
  assert.deepEqual(field.session.teach(), { word: 'hwllo', isAdded: true });
});

test('a forgotten word is learned again only when it is kept twice more', () => {
  const field = new Field('en').words('the').type('zorgblat');
  field.apply(field.session.cycle(-1));
  field.session.teach();
  field.session.teach();
  field.words('the', 'zorgblat', 'the');
  assert.deepEqual(field.session.learnedWords(), []);
  field.words('zorgblat', 'the');
  assert.deepEqual(field.session.learnedWords(), ['zorgblat']);
});

test('uses of a word count together, whether or not it starts a sentence', () => {
  const field = new Field('en').words('zorgblat', 'the', 'zorgblat', 'the');
  assert.equal(field.text, 'Zorgblat the zorgblat the ');
  assert.deepEqual(field.session.learnedWords(), ['zorgblat']);
});

test('a word that was kept at the start of sentences and forgotten is learned again only when it is kept twice more', () => {
  const field = new Field('en').words('zorgblat');
  field.apply(field.session.swipeRight()).words('zorgblat', 'the');
  assert.equal(field.text, 'Zorgblat. Zorgblat the ');
  field.session.forget('zorgblat');
  field.apply(field.session.swipeRight()).words('zorgblat', 'the');
  assert.deepEqual(field.session.learnedWords(), []);
  field.words('zorgblat', 'the');
  assert.deepEqual(field.session.learnedWords(), ['zorgblat']);
});

test('a forgotten name is learned again only when it is kept twice more', () => {
  const field = new Field('en').words('the');
  const keep = (): void => {
    field.session.tapShift();
    field.words('zorgblat', 'the');
  };
  keep();
  keep();
  assert.deepEqual(field.session.learnedWords(), ['Zorgblat']);
  field.session.forget('Zorgblat');
  keep();
  assert.deepEqual(field.session.learnedWords(), []);
});

const PUNCTUATION_MARKS = '.,?!:;';

/** True when the texts differ only in one option that starts at the beginning of a word and may get a space. */
function isOneWordChanged(before: string, after: string, words: string[], index: number): boolean {
  for (let start = after.length; start >= 0; start--) {
    const isBoundary = start === 0 || !/[\p{L}']/u.test(after.charAt(start - 1)) || PUNCTUATION_MARKS.includes(words[index]);
    if (!isBoundary || !after.startsWith(words[index], start)) continue;
    const [head, tail] = [after.slice(0, start), after.slice(start + words[index].length)];
    if (/^[\p{L}']/u.test(tail)) continue;
    if (words.some((word) => before === head + word + tail || `${before} ` === head + word + tail)) return true;
  }
  return false;
}

test('in any order of actions a swipe changes one whole word into one of its options', () => {
  let seed = 7;
  const random = (below: number): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * below);
  };
  const typed = ['hwllo', 'helloo', 'thee', 'andd', 'teh', 'world', 'zorg', 'w'];
  let changes = 0;
  for (let round = 0; round < 60; round++) {
    const field = new Field('en');
    for (let step = 0; step < 25; step++) {
      const { session } = field;
      const actions = [
        () => field.type(typed[random(typed.length)]), () => field.type('o'), () => field.apply(session.swipeRight()),
        () => field.apply(session.undo()), () => field.apply(session.backspace()), () => field.apply(session.typeSymbol(',')),
      ];
      if (random(2) === 0) actions[random(actions.length)]();
      const before = field.text;
      const after = field.apply(session.cycle(random(2) === 0 ? 1 : -1)).text;
      if (after === before) continue;
      changes++;
      const { words, index } = session.options();
      assert.ok(isOneWordChanged(before, after, words, index), `${before} -> ${after}`);
    }
  }
  assert.ok(changes > 100, String(changes));
});

for (const [name, move] of [
  ['the cursor moves', (session: Session) => session.loseContext()],
  ['another field opens', (session: Session) => session.start('', PLAIN_FIELD)],
] as const) test(`a word that was brought back counts as kept when ${name}`, () => {
  const field = new Field('en');
  for (const learned of [[], ['hwllo']]) {
    field.session.start('', TEXT_FIELD);
    field.words('the', 'hwllo').apply(field.session.cycle(-1));
    move(field.session);
    assert.deepEqual(field.session.learnedWords(), learned);
  }
});

test('after a swipe is undone the next swipe changes the same word again', () => {
  const field = new Field('en').words('hwllo');
  field.apply(field.session.cycle(-1));
  assert.equal(field.text, 'Hwllo ');
  field.apply(field.session.undo());
  assert.equal(field.text, 'Hello ');
  assert.equal(field.apply(field.session.cycle(1)).text, 'Help ');
});

test('after a change of the mark is undone the next swipe changes the mark again', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.swipeRight()).apply(field.session.cycle(1));
  assert.equal(field.text, 'Hello, ');
  assert.equal(field.apply(field.session.undo()).text, 'Hello. ');
  assert.equal(field.apply(field.session.cycle(1)).text, 'Hello, ');
});

test('a word at the start of a sentence that undo brings back is learned without the automatic capital', () => {
  const field = new Field('en').type('zorgblat');
  field.apply(field.session.deleteWord()).apply(field.session.undo());
  assert.equal(field.apply(field.session.cycle(-1)).text, 'Zorgblat ');
  field.session.teach();
  assert.deepEqual(field.session.learnedWords(), ['zorgblat']);
});

test('a mark that the app did not delete can still change, and one that lost its space cannot', () => {
  const field = new Field('en').words('hello');
  field.apply(field.session.swipeRight()).session.deleteWord();
  field.session.shorten(0);
  field.session.sync('Hello. ');
  assert.equal(field.apply(field.session.cycle(1)).text, 'Hello, ');
  field.session.deleteWord();
  field.session.shorten(1);
  assert.equal(field.session.options().words.includes('.'), false);
});

test('a word after a deleted emoji has no automatic capital', () => {
  const field = continued('x Zorgblat😀');
  field.apply(field.session.deleteWord()).apply(field.session.cycle(-1));
  field.session.teach();
  assert.deepEqual(field.session.learnedWords(), ['Zorgblat']);
});

test('a word that was counted is not counted again after undo', () => {
  const field = new Field('en').words('hwllo');
  field.apply(field.session.cycle(-1));
  field.words('the', 'the');
  while (field.text !== 'Hello ') field.apply(field.session.undo());
  field.apply(field.session.cycle(-1));
  field.words('the', 'the');
  assert.deepEqual(field.session.learnedWords(), []);
});

/** Writes words with swipes to the right on Turkish keys in this arrangement. */
function turkish(letters: Shape['letters'], ...words: string[]): string {
  const dictionary = buildLexicon([
    { word: 'ışık', freq: 150 }, { word: 'İstanbul', freq: 157 }, { word: 'Irak', freq: 130 }, { word: 'için', freq: 190 }, { word: 'ağaç', freq: 140 },
  ], 'tr');
  const session = new Session(native, libraryOf({ en: buildLexicon(ENGLISH, 'en'), tr: dictionary }, {}), [], { learned: () => {}, committed: () => {} });
  const shape: Shape = { ...shapeOf(0, true), letters };
  session.setShape(shape);
  session.setLanguage('tr');
  session.start('', TEXT_FIELD);
  const { keys } = letterLayout('tr', shape);
  let text = '';
  const apply = ({ deleteBefore, insert }: Edit): void => { text = text.slice(0, text.length - deleteBefore) + insert; };
  for (const word of words) {
    for (const letter of word) {
      const key = keys.find(({ label }) => label === letter);
      apply(session.type(letter, key === undefined ? null : centerOf(key)));
    }
    apply(session.swipeRight());
  }
  session.close();
  return text;
}

test('Turkish words get the capital of their own i', () => {
  const letters: Shape['letters'] = { tr: 'turkish' };
  assert.equal(turkish(letters, 'ışık', 'istanbul', 'ırak'), 'Işık İstanbul Irak ');
  assert.equal(turkish(letters, 'için'), 'İçin ');
});

test('Turkish letters come back when they are typed on keys without them', () => {
  assert.equal(turkish({ tr: 'qwerty' }, 'agac', 'isik'), 'Ağaç ışık ');
});

test('the keys are drawn while a search runs, and its words appear when it ends', () => {
  let isReady = false;
  const [prepared, asked]: string[][] = [[], []];
  const slow = {
    ...native,
    ask: (book: number, question: number, text: string): string => {
      if (question === 12) return isReady ? '1' : '0';
      if (question === 11) prepared.push(text);
      if (question === 5) asked.push(text);
      return native.ask(book, question, text);
    },
  };
  const session = new Session(slow, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), [], { learned: () => {}, committed: () => {} });
  let timers: (() => void)[] = [];
  const run = (): void => { const due = timers; timers = []; due.forEach((timer) => timer()); };
  const nothing = (): void => {};
  const words: string[][] = [];
  const controller = new Controller(session, {
    edit: nothing, act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, save: nothing, now: () => new Date(0),
    choosePhoto: nothing, paste: nothing, vibrate: nothing, click: nothing, fetchWords: nothing,
  }, EN, defaultSettings(), (timer) => { timers.push(timer); return () => { timers = timers.filter((other) => other !== timer); }; }, ({ options }) => { words.push(options.words.slice(options.index)); });
  session.start('', TEXT_FIELD);
  [...'tje'].forEach((letter) => session.type(letter, null));
  controller.refresh();
  run();
  run();
  assert.deepEqual([prepared.length > 0, asked.length, words.length], [true, 0, 1]);
  isReady = true;
  run();
  assert.equal(asked.length, 1);
  assert.equal(`5 ${asked[0]}`, prepared[0]);
  assert.equal(words[words.length - 1][0], 'The');
  controller.close();
});

test('a damaged file of word pairs leaves the correction of single words', () => {
  const dictionaries = { en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') };
  const session = new Session(native, libraryOf(dictionaries, { en: new ArrayBuffer(300) }), [], { learned: () => {}, committed: () => {} });
  session.start('', TEXT_FIELD);
  [...'tje'].forEach((letter) => session.type(letter, null));
  const { words, index } = session.options();
  assert.equal(words[index], 'The');
});

test('a language whose files cannot be read leaves the last one in use and nothing open', () => {
  let open = 0;
  const counting = {
    ...native,
    open: (dictionary: ArrayBuffer, keys: string) => { const book = native.open(dictionary, keys); open++; return book; },
    close: (book: number) => { open--; native.close(book); },
  };
  const library: Library = { ...libraryOf({ en: buildLexicon(ENGLISH, 'en'), zh: buildLexicon([], 'zh') }, {}), characters: () => new ArrayBuffer(3) };
  const session = new Session(counting, library, [], { learned: () => {}, committed: () => {} });
  for (const broken of ['de', 'zh', 'de'] as Language[]) assert.throws(() => session.setLanguage(broken));
  assert.deepEqual([session.currentLanguage(), open], ['en', 1]);
  session.start('', TEXT_FIELD);
  [...'tje'].forEach((letter) => session.type(letter, null));
  const { words, index } = session.options();
  assert.equal(words[index], 'The');
  session.close();
});

test('a search starts once for an unfinished word, and never for private, empty or finished text', () => {
  const asked: number[] = [];
  const counting = { ...native, ask: (book: number, question: number, text: string) => { asked.push(question); return native.ask(book, question, text); } };
  const session = new Session(counting, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), [], { learned: () => {}, committed: () => {} });
  const [RANK, PREPARE] = [5, 11];
  const times = (question: number, act: () => void): number => {
    asked.length = 0;
    act();
    return asked.filter((other) => other === question).length;
  };
  const type = (word: string): void => [...word].forEach((letter) => session.type(letter, null));
  session.start('', TEXT_FIELD);
  assert.equal(times(PREPARE, () => session.prepare()), 0);
  type('tje');
  assert.equal(times(PREPARE, () => session.prepare()), 1);
  assert.equal(times(RANK, () => { session.options(); session.options(); }), 1);
  assert.equal(times(PREPARE, () => session.prepare()), 0);
  session.swipeRight();
  assert.equal(times(PREPARE, () => session.prepare()), 0);
  session.swipeRight();
  assert.equal(times(PREPARE, () => session.prepare()), 0);
  type('a1');
  assert.equal(times(PREPARE, () => session.prepare()), 0);
  session.start('', PLAIN_FIELD);
  type('tje');
  assert.equal(times(PREPARE, () => session.prepare()), 0);
});

test('words count as new only when they arrive after their language was opened', () => {
  const stored = new Set(['en.dict', 'en.pairs']);
  const library: Library = { ...libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), has: (file) => stored.has(file) };
  const session = new Session(native, library, [], { learned: () => {}, committed: () => {} });
  assert.equal(session.hasNewWords(), false);
  session.setLanguage('de');
  assert.equal(session.hasNewWords(), false);
  stored.add('de.dict').add('de.pairs');
  assert.equal(session.hasNewWords(), true);
  session.reload();
  assert.equal(session.hasNewWords(), false);
});

test('a word that is learned by a change of the language is known in the new one', () => {
  const learned: string[][] = [];
  const dictionaries = { en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') };
  const session = new Session(native, libraryOf(dictionaries, {}), [], { learned: (words) => learned.push(words), committed: () => {} });
  session.start('x ', TEXT_FIELD);
  const type = (word: string): void => [...word].forEach((letter) => session.type(letter, null));
  for (let i = 0; i < 2; i++) {
    type('zorgblatt');
    session.pick(session.options().words.findIndex((word) => word.toLowerCase() === 'zorgblatt'));
  }
  session.setLanguage('de');
  assert.equal(learned.length, 1);
  session.start('x ', TEXT_FIELD);
  type('zorgblstt');
  const { words, index } = session.options();
  assert.equal(words[index].toLowerCase(), 'zorgblatt');
});

const BOTH = libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {});

test('own words with hundreds of different syllables are stored and survive a change of the language and a new start', () => {
  let stored: string[] = [];
  const open = (): Session => new Session(native, BOTH, stored, { learned: (words) => { stored = words; }, committed: () => {} });
  const first = open();
  first.setLanguage('ko');
  const words = Array.from({ length: 400 }, (_, i) => String.fromCharCode(0xac00 + 7 * i, 0xac01 + 7 * i));
  words.forEach((word) => first.add(word));
  first.setLanguage('en');
  assert.equal(first.currentLanguage(), 'en');
  assert.deepEqual(first.learnedWords(), [...words].reverse());
  first.close();
  const second = open();
  assert.deepEqual(second.learnedWords(), [...words].reverse());
  second.close();
});

const LEARN = 8;

/** The engine, which refuses each list of words with this one, and the dictionaries that are open in it. */
function engineThatRefuses(refused: string): { engine: NativeEngine; open: Set<number> } {
  const open = new Set<number>();
  const engine: NativeEngine = {
    ...native,
    open: (dictionary, keys) => {
      const number = native.open(dictionary, keys);
      open.add(number);
      return number;
    },
    close: (number) => {
      open.delete(number);
      native.close(number);
    },
    ask: (number, question, text) => {
      if (question === LEARN && text.includes(refused)) throw new Error('refused');
      return native.ask(number, question, text);
    },
  };
  return { engine, open };
}

test('a word that the engine refuses is not stored and leaves the other spelling of it alone', () => {
  let stored: string[] = [];
  const { engine } = engineThatRefuses('ZORG');
  const session = new Session(engine, BOTH, [], { learned: (words) => { stored = words; }, committed: () => {} });
  session.add('Zorg');
  assert.throws(() => session.add('ZORG'), /refused/);
  assert.deepEqual(session.learnedWords(), ['Zorg']);
  session.add('blorp');
  assert.deepEqual(stored, ['Zorg', 'blorp']);
  session.start('x ', TEXT_FIELD);
  for (const letter of 'zorg') session.type(letter, null);
  assert.equal(bestOf(session), 'Zorg');
  session.close();
});

test('a word that is added again stays the own word and becomes the newest one', () => {
  const session = sessionWith(['Zorg', 'blorp'], { learned: () => {}, committed: () => {} });
  session.add('Zorg');
  assert.deepEqual(session.learnedWords(), ['Zorg', 'blorp']);
  session.add('zOrg');
  assert.deepEqual(session.learnedWords(), ['zOrg', 'blorp']);
  session.start('x ', TEXT_FIELD);
  for (const letter of 'zorg') session.type(letter, null);
  assert.equal(bestOf(session), 'zOrg');
  session.close();
});

test('a dictionary whose own words are refused is closed again', () => {
  const { engine, open } = engineThatRefuses('zorg');
  assert.throws(() => new Session(engine, BOTH, ['zorg'], { learned: () => {}, committed: () => {} }), /refused/);
  assert.deepEqual([...open], []);
});

test('next words after inserted text leave it as it is, and count and pair once, also when they are taken back', () => {
  const commits: boolean[] = [];
  const pairs = buildPairs([{ previous: 'hello', next: 'world', freq: 230 }, { previous: 'hello', next: 'help', freq: 200 }], 6);
  const session = new Session(native, libraryOf({ en: buildLexicon(ENGLISH, 'en') }, { en: pairs }), [], {
    learned: () => {}, committed: ({ corrected, touches }) => { commits.push(corrected || touches.length > 0); },
  });
  session.setHabits({ corrects: true, capitalizes: true, learnsWords: true, readsPrevious: true, suggestsNext: true });
  session.start('', TEXT_FIELD);
  let text = '';
  const apply = ({ deleteBefore, insert }: Edit): void => { text = text.slice(0, text.length - deleteBefore) + insert; };
  apply(session.insert('teh hello'));
  assert.deepEqual(session.nextWords(), []);
  apply(session.swipeRight());
  apply(session.writeNext('help'));
  assert.equal(text, 'teh hello help ');
  apply(session.undo());
  apply(session.undo());
  apply(session.swipeRight());
  assert.equal(text, 'teh hello ');
  assert.deepEqual([session.ownPairs(), commits], [[], [false]]);
  apply(session.writeNext('world'));
  for (const direction of [1, -1] as const) apply(session.cycle(direction));
  apply(session.typeSymbol('('));
  assert.equal(text, 'teh hello world (');
  assert.deepEqual([session.ownPairs().map(([, times]) => times), commits], [[1], [false, false]]);
});
