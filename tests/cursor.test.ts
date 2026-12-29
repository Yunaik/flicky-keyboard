import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cursor } from '../entry/src/main/ets/engine/cursor';

const type = (cursor: Cursor, insert: string, deleteBefore: number): void => cursor.edited({ deleteBefore, insert });
const report = (cursor: Cursor, begin: number, end: number): string => {
  cursor.moved(begin, end);
  return cursor.look();
};

test('reports of the keyboard\'s own edits change nothing', () => {
  const cursor = new Cursor();
  assert.equal(report(cursor, 0, 0), 'same');
  type(cursor, 'hwllo', 0);
  assert.equal(report(cursor, 5, 5), 'same');
  type(cursor, 'hello ', 5);
  assert.equal(report(cursor, 6, 6), 'same');
  type(cursor, '', 9);
  assert.equal(report(cursor, 0, 0), 'same');
  assert.equal(cursor.look(), 'same');
});

test('a cursor that the user moved, a selection and a draft make the text unknown', () => {
  const cursor = new Cursor();
  assert.equal(report(cursor, 5, 5), 'unknown');
  type(cursor, 'ab', 0);
  assert.equal(report(cursor, 7, 7), 'same');
  assert.equal(report(cursor, 3, 3), 'unknown');
  assert.equal(report(cursor, 3, 6), 'unknown');
});

test('a message that was sent leaves an empty field', () => {
  const cursor = new Cursor();
  type(cursor, 'hello', 0);
  assert.equal(report(cursor, 5, 5), 'same');
  assert.equal(report(cursor, 0, 0), 'empty');
});

test('a report from before the last edit says nothing', () => {
  const cursor = new Cursor();
  type(cursor, 'a', 0);
  cursor.moved(1, 1);
  type(cursor, 'b', 0);
  assert.equal(cursor.look(), 'same');
  assert.equal(report(cursor, 2, 2), 'same');
});

test('late reports of earlier edits say nothing, and a later move is still noticed', () => {
  const cursor = new Cursor();
  type(cursor, 'a', 0);
  type(cursor, 'b', 0);
  assert.deepEqual([0, 1, 2].map((place) => report(cursor, place, place)), ['same', 'same', 'same']);
  assert.equal(report(cursor, 1, 1), 'unknown');
  type(cursor, 'cd', 0);
  assert.equal(report(cursor, 0, 0), 'empty');
});

test('only the last edits can still be reported', () => {
  for (const [place, look] of [[69, 'same'], [68, 'unknown']] as const) {
    const cursor = new Cursor();
    for (let i = 0; i < 100; i++) type(cursor, 'a', 0);
    assert.equal(report(cursor, place, place), look);
  }
});

test('a field that is emptied right after fast typing is seen as empty', () => {
  const cursor = new Cursor();
  type(cursor, 'h', 0);
  type(cursor, 'i', 0);
  cursor.moved(1, 1);
  cursor.moved(2, 2);
  assert.equal(report(cursor, 0, 0), 'empty');
});

test('reports of letters that were deleted and typed again say nothing', () => {
  const cursor = new Cursor();
  type(cursor, 'a', 0);
  type(cursor, '', 1);
  type(cursor, 'b', 0);
  cursor.moved(1, 1);
  assert.equal(report(cursor, 0, 0), 'same');
  assert.equal(report(cursor, 1, 1), 'same');
});

test('a report between the two halves of a replacement says nothing, also when the second half is late', () => {
  for (const [insert, deleteBefore, between] of [['Jello ', 5, 0], ['ello ', 4, 1]] as const) {
    const cursor = new Cursor();
    for (const letter of 'hwllo') type(cursor, letter, 0);
    [1, 2, 3, 4, 5].forEach((place) => cursor.moved(place, place));
    type(cursor, insert, deleteBefore);
    assert.equal(report(cursor, between, between), 'same');
    assert.equal(report(cursor, 6, 6), 'same');
    assert.equal(report(cursor, 0, 0), 'empty');
  }
});

test('a field that is emptied right after a replacement is seen as empty', () => {
  const cursor = new Cursor();
  type(cursor, 'hwllo', 0);
  type(cursor, 'Jello ', 5);
  cursor.moved(0, 0);
  cursor.moved(6, 6);
  assert.equal(report(cursor, 0, 0), 'empty');
});

test('replacing one letter by another is followed through both halves, and then an empty field is noticed', () => {
  const cursor = new Cursor();
  type(cursor, 'a', 0);
  assert.equal(report(cursor, 1, 1), 'same');
  type(cursor, 'b', 1);
  assert.equal(report(cursor, 0, 0), 'same');
  cursor.moved(1, 1);
  assert.equal(report(cursor, 0, 0), 'empty');
});

test('a selection from the start of the field has no text before it, also between two halves', () => {
  const cursor = new Cursor();
  type(cursor, 'ab', 0);
  assert.equal(report(cursor, 2, 2), 'same');
  type(cursor, 'cd', 2);
  assert.equal(report(cursor, 0, 1), 'empty');
});
