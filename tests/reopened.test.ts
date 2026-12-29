import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLexicon } from '../scripts/lexicon';
import { centerOf, letterLayout } from '../entry/src/main/ets/engine/layout';
import type { Edit } from '../entry/src/main/ets/engine/session';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { LIBRARY as FULL } from './full';
import { libraryOf } from './library';
import { native } from './native';
import { shapeOf } from './shape';
import { ENGLISH, GERMAN } from './words';

/** A text field whose app reports the text after every edit, as phones do. */
class Field {
  text = '';
  learned: string[] = [];
  committed = 0;
  readonly session = new Session(native, libraryOf({ en: buildLexicon(ENGLISH, 'en'), de: buildLexicon(GERMAN, 'de') }, {}), [], {
    learned: (words) => { this.learned = words; }, committed: () => { this.committed++; },
  });

  constructor() {
    this.session.start('', TEXT_FIELD);
  }

  apply({ deleteBefore, insert }: Edit): this {
    this.text = this.text.slice(0, this.text.length - deleteBefore) + insert;
    this.session.sync(this.text);
    return this;
  }

  type(letters: string): this {
    const { keys } = letterLayout('en', shapeOf(0, false));
    for (const letter of letters) {
      const key = keys.find(({ label }) => label === letter);
      this.apply(this.session.type(letter, key === undefined ? null : centerOf(key)));
    }
    return this;
  }

  words(...words: string[]): this {
    for (const word of words) this.type(word).right();
    return this;
  }

  right(): this { return this.apply(this.session.swipeRight()); }
  up(): this { return this.apply(this.session.cycle(-1)); }
  down(): this { return this.apply(this.session.cycle(1)); }
  left(): this { return this.apply(this.session.deleteWord()); }
  back(): this { return this.apply(this.session.backspace()); }
  undo(): this { return this.apply(this.session.undo()); }

  /** The words of the bar with a star before the chosen one. */
  bar(): string {
    const { words, index } = this.session.options();
    return words.map((word, i) => (i === index ? `*${word}` : word)).join(' ');
  }
}

const CORRECTED = 'Hwllo *Hello Help';

test('the bar has the own word first and keeps its order while swipes move the mark and stop at both ends', () => {
  const field = new Field().type('hwllo');
  assert.equal(field.bar(), CORRECTED);
  assert.equal(field.right().bar(), CORRECTED);
  const steps: [() => Field, string, string][] = [
    [() => field.up(), 'Hwllo ', '*Hwllo Hello Help'], [() => field.up(), 'Hwllo ', '*Hwllo Hello Help'],
    [() => field.down(), 'Hello ', CORRECTED], [() => field.down(), 'Help ', 'Hwllo Hello *Help'], [() => field.down(), 'Help ', 'Hwllo Hello *Help'],
  ];
  for (const [step, text, bar] of steps) {
    step();
    assert.deepEqual([field.text, field.bar()], [text, bar]);
  }
});

test('a word that is right stays when a swipe up finds nothing before it', () => {
  const field = new Field().words('hello');
  assert.equal(field.up().text, 'Hello ');
});

test('with the next word begun, swipes change that word and leave the corrected one', () => {
  const kept = new Field().words('hwllo').type('wrold').up();
  assert.equal(kept.text, 'Hello wrold ');
  const best = new Field().words('hwllo').type('wrold').down();
  assert.equal(best.text, 'Hello world ');
});

for (const [name, leave] of [
  ['a swipe left on the finished next word', (field: Field) => field.words('wrold').left()],
  ['a swipe left on the begun next word', (field: Field) => field.type('wro').left()],
  ['backspaces over the begun next word', (field: Field) => field.type('wr').back().back()],
  ['backspaces over the finished next word', (field: Field) => { field.words('dog'); for (let i = 0; i < 4; i++) field.back(); return field; }],
  ['swipes left over two words', (field: Field) => field.words('dog', 'teh').left().left()],
  ['undo of the next word', (field: Field) => { field.words('dog'); for (let i = 0; i < 4; i++) field.undo(); return field; }],
  ['an emoji that is deleted again', (field: Field) => field.apply(field.session.insert('😂')).back()],
] as const) test(`${name} brings the suggestions of the word before back`, () => {
  const field = leave(new Field().words('hwllo'));
  assert.deepEqual([field.text, field.bar()], ['Hello ', CORRECTED]);
  assert.equal(field.down().text, 'Help ');
  assert.equal(field.up().up().text, 'Hwllo ');
});

test('the word that a swipe chose earlier is still the chosen one after going back', () => {
  const field = new Field().words('hwllo').down().words('dog').left();
  assert.deepEqual([field.text, field.bar()], ['Help ', 'Hwllo Hello *Help']);
});

test('a word without its space keeps its suggestions, and finishing it again counts nothing', () => {
  const field = new Field().words('hwllo').back();
  assert.deepEqual([field.text, field.bar(), field.committed], ['Hello', CORRECTED, 1]);
  assert.equal(field.right().text, 'Hello ');
  assert.deepEqual([field.bar(), field.committed], [CORRECTED, 1]);
  assert.equal(field.back().up().text, 'Hwllo ');
  assert.equal(field.back().down().text, 'Hello ');
  assert.deepEqual(field.back().session.finishWord(), { deleteBefore: 0, insert: '' });
});

test('letters added to or taken from a finished word make it a new word', () => {
  assert.equal(new Field().words('help').back().type('s').bar().includes('Helps'), true);
  const shorter = new Field().words('hwllo').back().back();
  assert.deepEqual([shorter.text, shorter.bar().includes('Hwllo')], ['Hell', false]);
});

test('a word that was brought back by undo has its suggestions again', () => {
  const field = new Field().words('dog', 'hwllo').left();
  assert.equal(field.text, 'Dog ');
  assert.deepEqual([field.undo().text, field.bar()], ['Dog hello ', 'hwllo *hello help']);
});

test('a typed mark keeps the suggestions of its word, and a swiped one shows the marks', () => {
  const typed = new Field().words('hwllo');
  typed.apply(typed.session.typeSymbol('.'));
  assert.deepEqual([typed.text, typed.bar(), typed.up().text], ['Hello.', CORRECTED, 'Hwllo.']);
  const swiped = new Field().words('hwllo').right();
  assert.deepEqual([swiped.text, swiped.bar()], ['Hello. ', '*. , ? ! : ;']);
  assert.equal(swiped.down().text, 'Hello, ');
  assert.deepEqual([swiped.left().text, swiped.bar()], ['Hello', CORRECTED]);
});

test('a line end hides the suggestions until it is deleted', () => {
  const field = new Field().words('hwllo');
  field.session.newLine();
  field.text += '\n';
  assert.deepEqual([field.bar(), field.up().text], ['', 'Hello \n']);
  assert.equal(field.back().bar(), CORRECTED);
});

test('text that the app changed has no remembered suggestions', () => {
  const field = new Field().words('hwllo', 'dog');
  field.session.sync('Hello cat ');
  field.text = 'Hello cat ';
  assert.deepEqual([field.bar(), field.left().bar()], ['', '']);
});

test('an own word that is brought back after going back counts as kept once each time', () => {
  const field = new Field().words('the');
  field.words('hwllo', 'dog').left().up().words('dog');
  assert.deepEqual([field.text, field.learned], ['The hwllo dog ', []]);
  field.words('hwllo', 'dog').left().up().words('dog');
  assert.deepEqual(field.learned, ['hwllo']);
});

test('the last hundred words are remembered, also those that were out of sight, and older ones are not', () => {
  for (const [later, bar] of [[99, CORRECTED], [100, '']] as const) {
    const field = new Field().words('hwllo', ...Array.from({ length: later }, () => 'dog'));
    for (let i = 0; i < later; i++) field.left();
    assert.deepEqual([field.text, field.bar()], ['Hello ', bar]);
  }
});

test('an app that deletes nothing leaves the word and its suggestions', () => {
  const field = new Field().words('hwllo');
  field.session.deleteWord();
  field.session.shorten(0);
  field.session.sync('Hello ');
  assert.equal(field.bar(), CORRECTED);
  field.session.deleteWord();
  field.session.shorten(3);
  field.session.sync('Hel');
  assert.equal(field.bar().includes('Hwllo'), false);
});

test('a word whose space the app deleted keeps its suggestions', () => {
  const field = new Field().words('hwllo');
  field.session.backspace();
  field.session.shorten(1);
  assert.equal(field.bar(), CORRECTED);
});

test('an own word that is written on is another word and does not count', () => {
  const field = new Field().words('the');
  for (let i = 0; i < 3; i++) field.words('hwllo').up().back().type('s').right().left();
  assert.deepEqual([field.text, field.learned], ['The ', []]);
});

test('a forgotten word is not learned again from the text before it was forgotten', () => {
  const field = new Field().words('the');
  field.session.add('zorg');
  field.words('zorg', 'zorg', 'zorg');
  field.session.forget('zorg');
  assert.deepEqual([field.words('dog', 'dog').text, field.learned], ['The zorg zorg zorg dog dog ', []]);
});

for (const [name, next] of [
  ['the next letter', (field: Field) => field.type('d')],
  ['a mark', (field: Field) => field.apply(field.session.typeSymbol('.'))],
  ['a swiped full stop', (field: Field) => field.right()],
  ['an emoji', (field: Field) => field.apply(field.session.insert('😂'))],
  ['a new line', (field: Field) => { field.session.newLine(); return field; }],
] as const) test(`an own word counts as kept at once with ${name}, before the keyboard may close`, () => {
  const field = new Field().words('the', 'hwllo').up().words('dog', 'hwllo').up();
  assert.deepEqual(field.learned, []);
  assert.deepEqual(next(field).learned, ['hwllo']);
});

test('an own word that is replaced after going back does not count', () => {
  const field = new Field().words('the');
  for (let i = 0; i < 3; i++) field.words('hwllo').up().words('dog').left().down().words('dog');
  assert.deepEqual([field.text, field.learned], ['The hello dog hello dog hello dog ', []]);
  for (let i = 0; i < 2; i++) field.words('hwllo').up().words('dog');
  assert.deepEqual(field.learned, ['hwllo']);
});

/** hwllo is kept twice, which learns it, and the cursor stands after it again. */
const learnedByUse = (): Field => new Field().words('the', 'hwllo').up().words('dog', 'hwllo').up().words('dog').left();

test('a word that was learned by use is forgotten when it is replaced, and learned again when undo brings it back', () => {
  const field = learnedByUse();
  assert.deepEqual(field.learned, ['hwllo']);
  field.down();
  assert.equal(field.text, 'The hwllo dog hello ');
  assert.deepEqual(field.learned, []);
  field.undo().words('dog');
  assert.deepEqual(field.learned, ['hwllo']);
  assert.deepEqual(learnedByUse().down().words('dog', 'hwllo').up().words('dog').learned, ['hwllo']);
});

test('a word that was kept often enough without its last use stays learned', () => {
  const field = new Field();
  field.session.setHabits({ corrects: true, capitalizes: true, learnsWords: false, readsPrevious: true, suggestsNext: false });
  field.words('the', 'hwllo').up().words('dog', 'hwllo').up().words('dog');
  field.session.setHabits({ corrects: true, capitalizes: true, learnsWords: true, readsPrevious: true, suggestsNext: false });
  assert.deepEqual(field.words('hwllo').up().words('dog').left().down().learned, ['hwllo']);
});

test('a word that the user added stays when it is replaced', () => {
  const field = learnedByUse();
  field.session.add('hwllo');
  assert.equal(field.down().text, 'The hwllo dog hello ');
  assert.deepEqual(field.learned, ['hwllo']);
  const taught = new Field().words('the', 'hwllo').up();
  taught.session.teach();
  assert.deepEqual(taught.words('dog').left().down().learned, ['hwllo']);
});

test('a word that is forgotten after going back is learned when it is kept twice more', () => {
  const field = new Field().words('the', 'hwllo').up().words('dog').left();
  field.session.teach();
  assert.deepEqual(field.learned, ['hwllo']);
  field.session.teach();
  field.words('dog', 'hwllo').up().words('dog');
  assert.deepEqual(field.learned, []);
  field.words('hwllo').up().words('dog');
  assert.deepEqual(field.learned, ['hwllo']);
});

test('undo after a change between characters and letters brings no old suggestions back', () => {
  const session = new Session(native, FULL, [], { learned: () => {}, committed: () => {} });
  session.setLanguage('zh');
  session.start('', TEXT_FIELD);
  for (const letter of 'nihao') session.type(letter, null);
  assert.equal(session.swipeRight().insert, '你好');
  assert.equal(session.options().words[session.options().index], '你好');
  session.type('x', null);
  session.setLanguage('en');
  session.undo();
  assert.deepEqual(session.options().words, []);
});

test('characters that are reached by deleting have their other readings again', () => {
  const session = new Session(native, FULL, [], { learned: () => {}, committed: () => {} });
  session.setLanguage('zh');
  session.start('', TEXT_FIELD);
  const write = (letters: string): void => {
    for (const letter of letters) session.type(letter, null);
    session.swipeRight();
  };
  write('nihao');
  const offered = session.options();
  write('xiexie');
  while (session.options().words !== offered.words) assert.ok(session.backspace().deleteBefore > 0 && session.hasText());
  assert.deepEqual([session.options(), session.cycle(-1).insert], [offered, 'nihao ']);
});

test('a counted word that is forgotten and then replaced still needs two keeps', () => {
  const field = new Field().words('the', 'hwllo').up().words('dog').left();
  field.session.forget('hwllo');
  field.down().words('dog');
  for (let i = 0; i < 2; i++) field.words('hwllo').up().words('dog');
  assert.deepEqual(field.learned, ['hwllo']);
});

test('a counted word that is replaced and brought back by undo counts again', () => {
  const field = new Field().words('the', 'hwllo').up().words('dog').left().down().undo();
  assert.equal(field.text, 'The hwllo ');
  field.words('dog', 'hwllo').up().words('dog');
  assert.deepEqual(field.learned, ['hwllo']);
});

test('an unfinished word is not written yet', () => {
  assert.equal(new Field().type('hwllo').session.isWritten(1), false);
  assert.equal(new Field().words('hwllo').session.isWritten(1), true);
});

for (const [mark, bar] of [['?', CORRECTED], ['…', CORRECTED], ['。', CORRECTED], ['😂', ''], ['\n', '']] as const) {
  test(`after ${JSON.stringify(mark)} the suggestions of the word before are ${bar === '' ? 'hidden' : 'shown'}`, () => {
    const field = new Field().words('hwllo');
    assert.equal(field.apply(field.session.insert(mark)).bar(), bar);
  });
}

test('undo takes back the last fifty edits', () => {
  const field = new Field().type('a'.repeat(60));
  for (let i = 0; i < 60; i++) field.undo();
  assert.equal(field.text.length, 10);
});
