import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { INTERFACE_LANGUAGES } from '../entry/src/main/ets/engine/texts/all';
import { guideOf } from '../guide/tour';
import { wasmEngine } from '../playground/wasm-engine';

const ROOT = join(import.meta.dirname, '..');
export const GUIDE = join(ROOT, 'entry/src/main/resources/rawfile/guide.json');

/** What both apps show around the keyboard, with one language on each line. */
export function guideFile(): string {
  const engine = wasmEngine(new WebAssembly.Module(readFileSync(join(ROOT, 'native/flicky_ffi.wasm'))));
  const lines = INTERFACE_LANGUAGES.map((language) => `"${language}":${JSON.stringify(guideOf(engine, language))}`);
  return `{\n${lines.join(',\n')}\n}\n`;
}

if (import.meta.main) writeFileSync(GUIDE, guideFile());
