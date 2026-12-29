import assert from 'node:assert/strict';
import type { Expectation } from './functions';
import type { Settings } from '../entry/src/main/ets/engine/settings';

/** What a person sees on the phone, and what the keyboard has stored and asked for. */
export interface Scene {
  text: string;
  /** The words or the notice above the keys. */
  bar: string;
  keys: { kind: string; label: string; face: string }[];
  /** The rows of the open page. */
  lines: string[];
  calls: string[];
  saved: Settings;
}

const CHECKS: { [K in keyof Expectation]-?: (scene: Scene, wanted: NonNullable<Expectation[K]>) => void } = {
  text: (scene, text) => assert.equal(scene.text, text),
  matches: (scene, pattern) => assert.match(scene.text, pattern),
  notice: (scene, notice) => assert.ok(scene.bar.includes(notice), `“${scene.bar}” has no “${notice}”`),
  key: (scene, face) => assert.ok(facesOf(scene).includes(face), `no ${face} in ${facesOf(scene).join(' ')}`),
  line: ({ lines }, line) => assert.ok(lines.includes(line), `no “${line}” in ${lines.join(', ')}`),
  noLine: ({ lines }, line) => assert.ok(!lines.includes(line), `“${line}” is visible`),
  noKey: (scene, start) => assert.ok(!facesOf(scene).some((face) => face.startsWith(start.toLowerCase())), `${start} is visible`),
  count: (scene, [name, count]) => assert.equal(scene.keys.filter(({ kind, label }) => kind === name || label === name).length, count),
  call: (scene, call) => assert.deepEqual(scene.calls, [call]),
  setting: (scene, wanted) => assert.deepEqual({ ...scene.saved, ...wanted }, scene.saved),
};

function facesOf({ keys }: Scene): string[] {
  return keys.map(({ face }) => face.toLowerCase());
}

/** Compares a scene with everything a step expects. */
export function check(scene: Scene, that: Expectation): void {
  for (const name of Object.keys(that) as (keyof Expectation)[]) {
    const compare = CHECKS[name] as (scene: Scene, wanted: unknown) => void;
    compare(scene, that[name]);
  }
}
