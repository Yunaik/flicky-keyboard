import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteCount } from '../entry/src/main/ets/engine/deletion';
import { buildLexicon } from '../scripts/lexicon';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import type { Edit } from '../entry/src/main/ets/engine/session';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { toned } from '../entry/src/main/ets/engine/settings';
import { libraryOf } from './library';
import { native } from './native';
import { ENGLISH } from './words';

/** What OpenHarmony 5.0's TextEmojiProcessor::BackwardDelete removes from the end for one count, with its Unicode properties. */
const LAST = new RegExp([
  String.raw`\r\n`,
  String.raw`\p{RI}\p{RI}`,
  String.raw`[#*0-9]\p{VS}\u20e3`,
  String.raw`[^][\u{e0020}-\u{e007e}]*\u{e007f}`,
  String.raw`\p{Emoji_Modifier_Base}\p{VS}?\p{Emoji_Modifier}`,
  String.raw`(?:\p{Emoji_Modifier_Base}\p{Emoji_Modifier}\u200d)?(?:\p{Emoji}\p{VS}?\u200d)*(?!\p{Emoji_Modifier})\p{Emoji}\p{VS}?`,
  String.raw`[^\p{VS}\p{M}]\p{VS}`,
  '[^]',
].map((part) => `(?:${part})$`).join('|'), 'u');

/** An ArkUI field: edits wait for the next frame, and reads show the text of the last one. */
class ArkField {
  text: string;
  readonly session = new Session(native, libraryOf({ en: buildLexicon(ENGLISH, 'en') }, {}), [], { learned: () => {}, committed: () => {} });
  private waiting: Edit[] = [];

  constructor(text: string) {
    this.text = text;
    this.session.start(text, TEXT_FIELD);
  }

  edit(edit: Edit): this {
    this.waiting.push(edit);
    return this;
  }

  frame(): string {
    for (const edit of this.waiting) {
      const count = edit.deleteBefore > 0 ? deleteCount(edit) : 0;
      for (let i = 0; i < count; i++) this.text = this.text.replace(LAST, '');
      this.text += edit.insert;
    }
    this.waiting = [];
    return this.text;
  }
}

const ALL = EMOJI_GROUPS.flatMap(({ emojis }) => emojis).flatMap((emoji) => [0, 3].map((tone) => toned(emoji, tone)));
const OTHERS = ['a', 'ß', ' ', '1', '#', '\n', '\r\n', 'e\u0301', 'กำ', 'בָּ', 'क्\u200dष', '葛\u{E0100}', '🇩', '👩🏻‍🤝‍👩🏽', '☝\ufe0f\u{1f3fb}'];

test('every emoji and letter is removed exactly, also between others', () => {
  for (const removed of new Set([...ALL, ...OTHERS])) {
    for (const text of [removed, `ok ${removed}`, `${removed}${removed}`, `${removed}a`, `😂${removed}❤️`]) {
      const field = new ArkField('Hi 1');
      field.edit({ deleteBefore: text.length, insert: '', removed: text });
      field.text += text;
      assert.equal(field.frame(), 'Hi 1', JSON.stringify(text));
    }
  }
});

test('unknown text is counted in units', () => {
  assert.equal(deleteCount({ deleteBefore: 1, insert: '' }), 1);
  assert.equal(deleteCount({ deleteBefore: 3, insert: '', removed: '' }), 3);
});

for (const [text, left] of [['one hello 😂', 'one '], ['one two😂 you', 'one two'], ['Hi😂😂', 'Hi']]) {
  test(`two word deletions in one frame turn ${text} into ${JSON.stringify(left)}`, () => {
    const field = new ArkField(text);
    assert.equal(field.edit(field.session.deleteWord()).edit(field.session.deleteWord()).frame(), left);
  });
}

test('backspace removes a letter with its accent, and only the emoji before the cursor', () => {
  for (const last of ['e\u0301', 'か\u3099', '葛\u{E0100}', '😂', '👍🏽', '👨‍👩‍👧', '👩🏻‍🤝‍👩🏽', '🇩🇪']) {
    const field = new ArkField(`Hi${last}`);
    assert.equal(field.edit(field.session.backspace()).frame(), 'Hi');
  }
});

test('undo removes an inserted emoji, and a text longer than the session tracks', () => {
  for (const inserted of ['😂', '👍🏽', '😂 ok '.repeat(80)]) {
    const field = new ArkField('Hi');
    field.edit(field.session.insert(inserted)).frame();
    assert.equal(field.edit(field.session.undo()).frame(), 'Hi');
  }
});

test('undo brings a deleted emoji back', () => {
  const field = new ArkField('Hi 😂');
  assert.equal(field.edit(field.session.deleteWord()).edit(field.session.undo()).frame(), 'Hi 😂');
});

test('a word after an emoji is corrected without touching the emoji', () => {
  const field = new ArkField('Hi 😂teh');
  assert.equal(field.edit(field.session.swipeRight()).frame(), 'Hi 😂the ');
});
