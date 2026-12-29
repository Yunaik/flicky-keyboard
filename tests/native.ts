import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { wasmEngine } from '../playground/wasm-engine';

const FILE = join(import.meta.dirname, '../native/flicky_ffi.wasm');

/** The Rust engine as built by scripts/build-native.sh. */
export const native = wasmEngine(new WebAssembly.Module(readFileSync(FILE)));
