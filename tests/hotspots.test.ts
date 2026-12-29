import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MeantTouch, TouchModel } from '../entry/src/main/ets/engine/hotspots';
import { meantPoint, noTouches, withTouches } from '../entry/src/main/ets/engine/hotspots';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { Typist } from './typist';

const at = (letter: string, x: number, y: number): MeantTouch => ({ letter, touched: { x: 5 + x, y: 1 + y }, center: { x: 5, y: 1 } });
const many = (touch: MeantTouch, count: number): MeantTouch[] => Array.from({ length: count }, () => touch);
const moved = (model: TouchModel, letter: string): [number, number] => {
  const { x, y } = meantPoint(model, { x: 5, y: 1 }, () => letter);
  return [Number((x - 5).toFixed(2)), Number((y - 1).toFixed(2))];
};

test('without touches nothing moves, and few touches move little', () => {
  assert.deepEqual(moved(noTouches(), 'a'), [0, 0]);
  const [x] = moved(withTouches(noTouches(), [at('a', 0.4, 0)]), 'a');
  assert.ok(x < 0 && x > -0.05, `${x}`);
});

test('many touches beside the keys move later touches back, on every key', () => {
  const [x, y] = moved(withTouches(noTouches(), many(at('a', 0.3, 0.2), 200)), 'q');
  assert.ok(Math.abs(x + 0.3) < 0.04 && Math.abs(y + 0.2) < 0.04, `${x} ${y}`);
});

test('a key that is touched differently from the others gets its own correction', () => {
  const model = withTouches(noTouches(), Array.from({ length: 100 }, () => [at('p', -0.4, 0), at('a', 0, 0), at('b', 0, 0)]).flat());
  assert.ok(moved(model, 'p')[0] > moved(model, 'a')[0] + 0.15, JSON.stringify(model));
});

test('touches far from the key are ignored', () => {
  assert.deepEqual(withTouches(noTouches(), [at('a', 1.2, 0), at('a', 0, -1)]), noTouches());
});

test('the model follows a new grip', () => {
  const left = withTouches(noTouches(), many(at('a', -0.3, 0), 400));
  assert.ok(moved(withTouches(left, many(at('a', 0.3, 0), 500)), 'q')[0] < -0.15);
});

const OFF_CENTRE = { scatter: 0.25, aim: { x: 0.35, y: 0.3 } };
for (const language of ['en', 'de'] as Language[]) {
  test(`${language}: more words are right once the keyboard knows an off-centre touch`, (context) => {
    const share = (learnsTouch: boolean): number => {
      const typist = new Typist(language, OFF_CENTRE, { learnsTouch });
      typist.shareRight(60);
      return typist.shareRight(300);
    };
    const [before, after] = [share(false), share(true)];
    context.diagnostic(`${(100 * before).toFixed(1)}% without, ${(100 * after).toFixed(1)}% with learned touch`);
    assert.ok(after >= 0.965 && after - before >= 0.05, `${before} ${after}`);
  });

  test(`${language}: learning the touch does not harm someone who hits the middle`, (context) => {
    const finger = { scatter: 0.25, aim: { x: 0, y: 0 } };
    const [before, after] = [false, true].map((learnsTouch) => new Typist(language, finger, { learnsTouch }).shareRight(360));
    context.diagnostic(`${(100 * before).toFixed(1)}% without, ${(100 * after).toFixed(1)}% with learned touch`);
    assert.ok(after >= before - 0.015, `${before} ${after}`);
  });
}
