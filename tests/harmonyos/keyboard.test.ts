import { after, before, beforeEach, test } from 'node:test';
import { Phone } from './phone';

let phone: Phone;
before(() => { phone = new Phone(); });
after(() => phone.close());
beforeEach(() => phone.start());

const isGone = (text: string): Promise<boolean> =>
  phone.until(`a screen without ${text}`, (items) => (items.some((item) => item.text === text) ? undefined : true));

test('a swipe corrects a word and a swipe left deletes it', async () => {
  await phone.type('hwllo');
  await phone.swipe('g', [2, 0]);
  await phone.reads('Hello ');
  await phone.type('wrold');
  await phone.swipe('g', [2, 0]);
  await phone.reads('Hello world ');
  await phone.swipe('g', [-2, 0]);
  await phone.reads('Hello ');
});

test('a finger that stays down after a swipe left deletes more words', async () => {
  await phone.type('one');
  for (const word of ['two', 'three']) {
    await phone.swipe('g', [2, 0]);
    await phone.type(word);
  }
  await phone.reads('One two three');
  await phone.swipe('g', [-2, 0], 800);
  await phone.reads('One ');
});

test('a swipe up brings the typed word back and a tap on it adds it, also for the next start', async () => {
  await phone.type('hihi');
  await phone.swipe('g', [2, 0]);
  await phone.reads('Hi hi ');
  await phone.swipe('g', [0, -2]);
  await phone.reads('Hihi ');
  await phone.tap('Hihi');
  await phone.restart();
  await phone.type('hihi');
  await phone.swipe('g', [2, 0]);
  await phone.reads('Hihi ');
});

test('the settings hide the bottom row, also after a restart', async () => {
  await phone.hold('123');
  await phone.item('Settings');
  await phone.scrollTo('Bottom row');
  await phone.tap('hidden');
  await phone.tap('Done');
  await isGone('123');
  await phone.restart();
  await isGone('123');
});

test('the keys below the open settings write into the field', async () => {
  await phone.hold('123');
  await phone.item('Settings');
  await phone.type('hwllo');
  await phone.swipe('g', [2, 0]);
  await phone.reads('Hello ');
  await phone.item('Done');
});

test('the emoji search writes an emoji', async () => {
  const search = await phone.placeOf('search');
  await phone.swipe('back', [-2, 0]);
  await phone.touchAt(search);
  await phone.type('pizza');
  await phone.tap('🍕');
  await phone.reads('🍕');
});

test('shortcuts select, copy and paste, and a swipe up on backspace starts a line', async () => {
  await phone.type('hello');
  await phone.swipe('back', [0, -2]);
  await phone.reads('Hello\n');
  await phone.swipe('a', [0, 1.5]);
  await phone.swipe('c', [0, 1.5]);
  // The shortcut opens the clips, because only the system's Paste button may read the clipboard.
  await phone.swipe('v', [0, 1.5]);
  await phone.tap('Paste');
  await phone.reads('Hello\n');
  await phone.tap('Paste');
  await phone.reads('Hello\nHello\n');
});
