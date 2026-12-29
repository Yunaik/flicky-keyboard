import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { INTERFACE_LANGUAGES } from '../entry/src/main/ets/engine/texts/all';
import type { Frame, Guide, StepName } from '../entry/src/main/ets/app/guide';
import { feedbackLink, momentAt } from '../entry/src/main/ets/app/guide';
import { NORMAL_FEEL } from '../entry/src/main/ets/engine/gesture';
import { DE_SAMPLES } from '../guide/de';
import { EN_SAMPLES } from '../guide/en';
import { ES_SAMPLES } from '../guide/es';
import { FR_SAMPLES } from '../guide/fr';
import { IT_SAMPLES } from '../guide/it';
import { NL_SAMPLES } from '../guide/nl';
import { PT_SAMPLES } from '../guide/pt';
import { Recorder } from '../guide/recorder';
import { GUIDE, guideFile } from '../scripts/build-guide';
import { native } from './native';

const SAMPLES = { en: EN_SAMPLES, de: DE_SAMPLES, nl: NL_SAMPLES, fr: FR_SAMPLES, it: IT_SAMPLES, es: ES_SAMPLES, pt: PT_SAMPLES };
const GUIDES = JSON.parse(readFileSync(GUIDE, 'utf8')) as Record<keyof typeof SAMPLES, Guide>;

test('the guide of the apps is what the keyboard does now', () => {
  assert.equal(guideFile(), readFileSync(GUIDE, 'utf8'), 'run npm run guide');
});

for (const language of INTERFACE_LANGUAGES) {
  const guide = GUIDES[language];
  const { typed, written, greeting, name } = SAMPLES[language];
  const frames = (step: StepName): Frame[] => guide.tour.find(({ id }) => id === step)?.demo.frames ?? [];
  const texts = (step: StepName): string[] => frames(step).map(({ text }) => text).filter((text, at, all) => text !== all[at - 1]);
  const last = (step: StepName): Frame => frames(step)[frames(step).length - 1];

  test(`${language}: the tour shows a correction, other words, the own word and deleting`, () => {
    assert.equal(last('correct').text, `${written.join(' ')} `);
    if (typed[0] !== 'ola') assert.ok(texts('correct').some((text) => text.toLowerCase() === typed[0]), 'the first word starts with mistakes');
    assert.ok(texts('correct').some((text) => text.toLowerCase().endsWith(` ${typed[1]}`)), 'the second word starts with mistakes');
    const others = texts('others').slice(-3);
    assert.equal(others[0], `${written.join(' ')} `);
    assert.equal(new Set(others).size, 3);
    const own = texts('back');
    assert.equal(own[own.length - 1], `${greeting} ${name} `);
    assert.notEqual(own[own.length - 2], own[own.length - 3]);
    const touched = frames('back').find((frame) => frame.touched >= 0);
    assert.equal(touched?.words[touched.touched], name);
    assert.equal(touched?.notice, '');
    const said = frames('back').flatMap(({ notice, words }) => [notice, ...words]);
    assert.equal(new Set(said.filter((text) => text !== name && text.endsWith(name))).size, 2);
    assert.deepEqual(texts('delete').map((text) => text.trim().split(/\s+/).filter((word) => word.length > 0).length), [4, 3, 2, 1]);
  });

  test(`${language}: the tour opens the emoji and the settings`, () => {
    assert.match(last('emoji').text, /\p{Emoji}/u);
    assert.equal(last('emoji').panel?.emoji.length, 24);
    const rows = last('settings').panel?.rows ?? [];
    assert.ok(rows.length === 5 && rows.every(({ title }) => title.length > 0));
  });

  test(`${language}: the time in each demonstration goes forward and the finger stays on the board`, () => {
    for (const { demo } of guide.tour) {
      demo.frames.forEach(({ at, x, y }, i) => {
        assert.ok(i === 0 || at > demo.frames[i - 1].at);
        assert.ok(x === -1 || (x >= 0 && x <= guide.columns && y >= 0 && y <= guide.rows), `${x} ${y}`);
      });
      assert.ok(demo.milliseconds > demo.frames[demo.frames.length - 1].at - 1 && demo.milliseconds < 9000, String(demo.milliseconds));
    }
  });
}

test('a recorded finger counts as held from the hold time on', () => {
  const titles = [NORMAL_FEEL.holdMilliseconds - 1, NORMAL_FEEL.holdMilliseconds].map((milliseconds) => {
    const recorder = new Recorder(native, 'en', '');
    recorder.hold('layer', milliseconds);
    const title = recorder.view.page?.title;
    recorder.close();
    return title;
  });
  assert.deepEqual(titles, [undefined, 'Settings']);
});

test('one long pause shows the same as many short ones', () => {
  const [long, short] = [[2000], Array.from({ length: 200 }, () => 10)].map((pauses) => {
    const recorder = new Recorder(native, 'en', '');
    recorder.type('hwllo');
    recorder.swipe('d', 2.5, 0, 0);
    for (const pause of pauses) recorder.wait(pause);
    const { frames } = recorder.demo();
    recorder.close();
    return frames.filter(({ words }, i) => JSON.stringify(words) !== JSON.stringify(frames[i - 1]?.words)).map(({ at, words }) => [at, words]);
  });
  assert.deepEqual(long, short);
});

test('a demonstration slides the finger between two frames and starts again at its end', () => {
  const frame = (at: number, x: number, text: string): Frame => ({ at, text, x, y: x, words: [], chosen: -1, touched: -1, notice: '', isUpper: false, panel: null });
  const demo = { milliseconds: 400, frames: [frame(0, -1, 'a'), frame(100, 2, 'b'), frame(200, 4, 'c'), frame(300, -1, 'd')] };
  const seen = [0, 99, 100, 150, 250, 300, 399, 550].map((time) => {
    const { frame: { text }, x, y } = momentAt(demo, time);
    assert.equal(x, y);
    return `${text} ${x}`;
  });
  const resting = { milliseconds: 200, frames: [frame(0, 0, 'a'), frame(100, 4, 'b')] };
  assert.deepEqual([0, 50, 100, 199].map((time) => momentAt(resting, time).x), [0, 2, 4, 4]);
  assert.deepEqual(seen, ['a -1', 'a -1', 'b 2', 'b 3', 'c 4', 'd -1', 'd -1', 'b 3']);
});

test('the feedback link opens the form with the version and the system', () => {
  const link = new URL(feedbackLink(GUIDES.en.repository, '0.1.0', 'HarmonyOS 6.0 & more'));
  assert.equal(link.origin + link.pathname, 'https://github.com/Yunaik/flicky-keyboard/issues/new');
  assert.deepEqual([...link.searchParams], [['template', 'feedback.yml'], ['about', 'Flicky 0.1.0, HarmonyOS 6.0 & more']]);
});
