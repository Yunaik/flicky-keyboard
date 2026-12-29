import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changed, phrasesPage, settingsPage } from '../entry/src/main/ets/engine/page';
import { canCount, isPhrase, stopsOf, withPhrase } from '../entry/src/main/ets/engine/phrases';
import { PLAIN_FIELD, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { defaultSettings, parseSettings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { keyboard } from './smallKeyboard';

const LATE = 'Running a bit late';
const WAY = 'On my way, there in ten';
const on = (more: Partial<Settings>): Settings => ({ ...defaultSettings(), pinsPhrases: true, ...more });

type Keyboard = ReturnType<typeof keyboard>;

/** The app has this text before the cursor now, and hasOther says whether it has more. */
function shows({ session, controller }: Keyboard, text: string, hasOther?: boolean): void {
  session.sync(text, hasOther);
  controller.refresh();
}

/** The user writes a message, and the app empties the field. */
function send(phone: Keyboard, text: string): string[] {
  shows(phone, '');
  shows(phone, text);
  phone.bar();
  shows(phone, '');
  return phone.bar().words;
}

test('a sentence that is sent three times is offered once, and a tap pins it', () => {
  const phone = keyboard(on({}));
  assert.deepEqual([send(phone, LATE), send(phone, LATE)], [[], []]);
  assert.deepEqual(send(phone, `${LATE} `), [`Pin “${LATE}”`, 'No']);
  phone.controller.tapBar(0);
  assert.deepEqual(phone.saved().phrases, [LATE]);
  assert.deepEqual(phone.bar().words, ['Running a bit l…']);
  assert.deepEqual(send(phone, LATE), ['Running a bit l…']);
});

test('a refused or ignored sentence is not offered again', () => {
  const refused = keyboard(on({}));
  for (let i = 0; i < 3; i++) send(refused, LATE);
  refused.controller.tapBar(1);
  assert.deepEqual([refused.bar().words, send(refused, LATE), refused.saved().phrases], [[], [], []]);
  const ignored = keyboard(on({}));
  for (let i = 0; i < 3; i++) send(ignored, LATE);
  shows(ignored, 'H');
  assert.ok(!ignored.bar().words.includes('No'));
  shows(ignored, '');
  assert.deepEqual(ignored.bar().words, []);
});

test('the question waits until the bar can show it, and capitals make no other sentence', () => {
  const hidden = keyboard(on({ bar: 'off' }));
  for (let i = 0; i < 3; i++) send(hidden, LATE);
  hidden.controller.choose('bar', 0);
  assert.deepEqual(send(hidden, LATE.toUpperCase()), ['Pin “RUNNING A BIT LATE”', 'No']);
  hidden.controller.tapBar(0);
  assert.deepEqual([send(hidden, LATE), send(hidden, LATE), send(hidden, LATE)].map((words) => words.includes('No')), [false, false, false]);
  const { session, controller, bar } = keyboard(on({}));
  const phone = { ...keyboard(on({})), session, controller, bar };
  for (let i = 0; i < 2; i++) send(phone, LATE);
  shows(phone, LATE);
  bar();
  shows(phone, '');
  shows(phone, 'H');
  bar();
  assert.deepEqual(send(phone, LATE), [`Pin “${LATE}”`, 'No']);
});

test('a cursor at the start of a text neither sends it nor makes room for phrases', () => {
  const phone = keyboard(on({ phrases: [WAY] }));
  shows(phone, LATE);
  shows(phone, '', true);
  assert.deepEqual(phone.bar().words, []);
  phone.controller.save();
  assert.deepEqual(phone.saved().sentences, []);
  shows(phone, '', false);
  assert.deepEqual(phone.bar().words, ['On my way, ther…']);
});

test('a message that was sent with the cursor inside it is not counted, and with the cursor at its end it is', () => {
  const phone = keyboard(on({}));
  const sentences = (): number[] => { phone.controller.save(); return phone.saved().sentences.map(([, times]) => times); };
  for (let i = 0; i < 3; i++) {
    shows(phone, 'I will not pay Tom tomorrow', false);
    shows(phone, 'I will', true);
    shows(phone, '', false);
    assert.deepEqual(phone.bar().words, []);
  }
  assert.deepEqual(sentences(), []);
  shows(phone, 'I will', true);
  shows(phone, 'I will not pay Tom tomorrow', false);
  shows(phone, '', false);
  phone.bar();
  assert.deepEqual(sentences(), [1]);
});

test('text that is gone right after a deletion is not counted, and text that was written on is', () => {
  const phone = keyboard(on({}));
  for (let i = 0; i < 3; i++) {
    shows(phone, 'See you soon', false);
    phone.session.backspace();
    shows(phone, '', false);
    assert.deepEqual(phone.bar().words, []);
  }
  phone.controller.save();
  assert.deepEqual(phone.saved().sentences, []);
  shows(phone, 'See you soonn', false);
  phone.session.backspace();
  phone.session.typeSymbol('!');
  shows(phone, '', false);
  phone.bar();
  phone.controller.save();
  assert.deepEqual(phone.saved().sentences.map(([, times]) => times), [1]);
});

test('a question stays in its field, and a message sent just before the next field is counted but not asked about there', () => {
  const phone = keyboard(on({}));
  const enter = (): string[] => {
    phone.session.start('', TEXT_FIELD);
    phone.controller.open('letters');
    shows(phone, '', false);
    return phone.bar().words;
  };
  for (let i = 0; i < 3; i++) send(phone, LATE);
  assert.ok(phone.bar().words.includes('No'));
  assert.deepEqual(enter(), []);
  for (let i = 0; i < 2; i++) send(phone, WAY);
  shows(phone, WAY, false);
  phone.session.sync('', false);
  assert.deepEqual(enter(), []);
  assert.deepEqual(send(phone, WAY), ['Pin “On my way, there in t…”', 'No']);
});

test('all the text is known only in a text field that the app has shown', () => {
  const { session } = keyboard(on({}));
  assert.equal(session.wholeText(), null);
  session.sync('Hello');
  assert.equal(session.wholeText(), 'Hello');
  session.start('', PLAIN_FIELD);
  session.sync('Hello');
  assert.equal(session.wholeText(), null);
});

test('sentences with numbers, and pinned ones, are not counted', () => {
  const phone = keyboard(on({ phrases: [LATE] }));
  ['My pin is 1234', LATE, LATE.toLowerCase()].forEach((text) => send(phone, text));
  phone.controller.save();
  assert.deepEqual(phone.saved().sentences, []);
});

test('only counts of hashes are saved, and turning it off forgets them but keeps the phrases', () => {
  const phone = keyboard(on({ phrases: [WAY] }));
  send(phone, LATE);
  phone.controller.save();
  assert.deepEqual(phone.saved().sentences.map(([, times]) => times), [1]);
  assert.ok(!JSON.stringify(phone.saved()).includes('late'));
  phone.controller.choose('pinsPhrases', 0);
  assert.deepEqual([phone.saved().sentences, phone.saved().phrases], [[], [WAY]]);
  assert.deepEqual([phone.bar().words, send(phone, LATE), phone.saved().sentences], [[], [], []]);
});

test('text that the user deletes, private text and text in an unknown place are not counted', () => {
  const deleted = keyboard(on({}));
  shows(deleted, 'my way');
  while (deleted.session.hasText()) deleted.session.deleteWord();
  shows(deleted, '');
  deleted.controller.save();
  assert.deepEqual(deleted.saved().sentences, []);
  const secret = keyboard(on({}));
  secret.session.start('', PLAIN_FIELD);
  send(secret, LATE);
  secret.controller.save();
  assert.deepEqual(secret.saved().sentences, []);
  const lost = keyboard(on({}));
  shows(lost, LATE);
  lost.session.loseContext();
  shows(lost, '');
  lost.controller.save();
  assert.deepEqual(lost.saved().sentences, []);
});

test('an empty field offers three phrases and then next words, and a tap writes the phrase', () => {
  const phone = keyboard(on({ phrases: [WAY], suggestsNext: true }));
  shows(phone, '');
  assert.deepEqual(phone.bar(), { words: ['On my way, ther…', 'The', 'Hello'], index: -1 });
  phone.controller.tapBar(7);
  assert.equal(phone.text(), '');
  phone.controller.tapBar(0);
  assert.equal(phone.text(), WAY);
  phone.controller.tapBar(0);
  assert.equal(phone.text(), WAY);
  const many = keyboard(on({ phrases: ['one two', 'two three', 'three four', 'four five'] }));
  shows(many, '');
  assert.deepEqual(many.bar().words, ['one two', 'two three', 'three four']);
});

test('the start of a phrase offers its next words, and a tap writes up to that word', () => {
  const phone = keyboard(on({ phrases: [LATE, WAY] }));
  shows(phone, '');
  phone.bar();
  phone.session.type('o', null);
  phone.controller.refresh();
  assert.ok(!phone.bar().words.includes('way,'));
  shows(phone, 'on m');
  assert.deepEqual(phone.bar(), { words: ['my', 'way,', 'there', 'in', 'ten'], index: -1 });
  phone.controller.tapBar(1);
  assert.equal(phone.session.lastRun(), 'way,');
  assert.deepEqual(phone.bar().words, ['there', 'in', 'ten']);
  phone.controller.tapBar(2);
  assert.equal(phone.session.lastRun(), 'ten');
  assert.ok(!phone.bar().words.includes('ten '));
});

test('the last word of a phrase is offered alone, and a swipe after a part of a phrase writes a full stop', () => {
  const phone = keyboard(on({ phrases: [WAY] }));
  shows(phone, 'On my way, there in ');
  assert.deepEqual(phone.bar(), { words: ['ten'], index: -1 });
  shows(phone, 'On m');
  phone.bar();
  phone.controller.tapBar(0);
  assert.equal(phone.session.swipeRight().insert, '. ');
});

test('shift counts for one letter, so it ends with a phrase, and capitals that are locked stay', () => {
  const phone = keyboard(on({ phrases: [WAY] }));
  shows(phone, 'On ');
  phone.bar();
  phone.session.tapShift();
  phone.controller.tapBar(0);
  assert.equal(phone.session.isUpper(), false);
  phone.bar();
  phone.session.tapShift();
  phone.session.tapShift();
  phone.controller.tapBar(0);
  assert.equal(phone.session.isLocked(), true);
});

test('a letter that was touched before the tap keeps a phrase from being written', () => {
  const phone = keyboard(on({ phrases: [WAY] }));
  shows(phone, '');
  phone.bar();
  phone.controller.down(0, 10, 20, 0);
  phone.controller.tapBar(0);
  assert.equal(phone.text(), 'Q');
});

test('a phrase that was written can be taken back and is not corrected', () => {
  const phone = keyboard(on({ phrases: ['hwllo wrold'] }));
  shows(phone, '');
  phone.bar();
  phone.controller.tapBar(0);
  assert.equal(phone.session.finishWord().insert, '');
  assert.deepEqual(phone.session.undo(), { deleteBefore: 11, insert: '', removed: 'hwllo wrold' });
});

test('the list of phrases pins what was written, and a tap on a phrase removes it', () => {
  const phone = keyboard(on({ phrases: [WAY] }));
  const rows = (): string[] => phone.controller.choose('phrases', 0) ?? phone.page()?.sections.flatMap((section) => section.rows.map(({ title }) => title)) ?? [];
  shows(phone, LATE);
  assert.deepEqual(rows(), ['Pin what you wrote', WAY]);
  phone.controller.choose('pin text', 0);
  assert.deepEqual([phone.saved().phrases, phone.notice()], [[LATE, WAY], `Pinned: ${LATE}`]);
  rows();
  const row = phone.page()?.sections.flatMap((section) => section.rows).find(({ title }) => title === WAY);
  phone.controller.choose(row?.id ?? '', 0);
  assert.deepEqual(phone.saved().phrases, [LATE]);
  assert.deepEqual(phone.page()?.sections.flatMap((section) => section.rows.map(({ title }) => title)), ['Pin what you wrote', LATE]);
  shows(phone, 'Hello');
  phone.controller.choose('pin text', 0);
  assert.deepEqual([phone.saved().phrases, phone.notice()], [[LATE], EN.notices.writePhrase]);
  phone.session.start('', PLAIN_FIELD);
  shows(phone, WAY);
  phone.controller.choose('pin text', 0);
  assert.deepEqual(phone.saved().phrases, [LATE]);
  const titles = [[], [WAY]].map((phrases) => phrasesPage(phrases, EN).sections[1].title);
  assert.deepEqual(titles, [EN.phrases.none, EN.phrases.tapToRemove]);
});

test('the settings show the list of phrases while they are on or some are stored', () => {
  const last = (settings: Settings): string[] => settingsPage(settings, 0, new Date(), EN, false).sections.slice(-1)[0].rows.map(({ title, value }) => `${title}: ${value}`);
  assert.deepEqual(last(defaultSettings()), ['Next words: off', 'Pinned phrases: off']);
  assert.deepEqual(last(on({ phrases: [WAY] })), ['Next words: off', 'Pinned phrases: on', 'Your phrases: 1']);
  assert.deepEqual(last({ ...defaultSettings(), phrases: [WAY] }), ['Next words: off', 'Pinned phrases: off', 'Your phrases: 1']);
  const old = parseSettings(JSON.stringify({ theme: 'teal' }));
  assert.deepEqual([old.pinsPhrases, old.phrases, old.sentences], [false, [], []]);
  assert.equal(changed(defaultSettings(), 'pinsPhrases', 1)?.pinsPhrases, true);
});

test('a phrase has at least two words on one line, and one with digits or an address is never counted', () => {
  for (const text of ['Hello', '', 'a\nb', 'x'.repeat(81), `${'word '.repeat(17)}`]) assert.ok(!isPhrase(text), text);
  for (const text of ['On it', LATE, 'x'.repeat(39) + ' ' + 'y'.repeat(40)]) assert.ok(isPhrase(text) && canCount(text), text);
  for (const text of ['My pin is 1234', 'Mail me@home.org please', 'See http://x.org now', 'see example.com now', 'pin １２３４ ok', 'رمزي ١٢٣٤']) assert.ok(isPhrase(text) && !canCount(text), text);
});

test('a phrase ends at each of its words, and a long one also at its end', () => {
  assert.deepEqual(stopsOf('On my way', 'On '), [{ label: 'my', text: 'On my ' }, { label: 'way', text: 'On my way' }]);
  assert.deepEqual(stopsOf('On my way', 'on my'), [{ label: 'way', text: 'On my way' }]);
  assert.deepEqual(['On', '', 'On my way', 'On your ', 'On my way home'].map((text) => stopsOf('On my way', text)), [[], [], [], [], []]);
  assert.deepEqual(stopsOf('a b c d e f g', 'a ').map(({ label }) => label), ['b', 'c', 'd', 'e', '… g']);
  assert.equal(stopsOf('a b c d e f g', 'a ')[4].text, 'a b c d e f g');
  assert.deepEqual(stopsOf('a b c d e f', 'a ').map(({ label }) => label), ['b', 'c', 'd', 'e', 'f']);
});

test('the newest phrase comes first, none comes twice, and twenty are kept', () => {
  assert.deepEqual(withPhrase(['a b', 'c d'], 'C d'), ['C d', 'a b']);
  const many = Array.from({ length: 20 }, (_, i) => `p ${i}`);
  assert.deepEqual([withPhrase(many, 'new one').length, withPhrase(many, 'new one')[0], withPhrase(many, 'new one')[19]], [20, 'new one', 'p 18']);
});
