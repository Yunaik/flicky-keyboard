import type { NativeEngine } from '../entry/src/main/ets/engine/wordbook';

interface Exports {
  memory: WebAssembly.Memory;
  flicky_alloc(length: number): number;
  flicky_free(data: number, length: number): void;
  flicky_open(dictionary: number, size: number, keys: number, length: number): number;
  flicky_attach(number: number, table: number, data: number, size: number): number;
  flicky_close(number: number): void;
  flicky_ask(number: number, question: number, text: number, length: number): number;
  flicky_answer(): number;
}

/** The interface of the phone's native module, on the WebAssembly build of the same engine. */
export function wasmEngine(module: WebAssembly.Module): NativeEngine {
  const wasm = new WebAssembly.Instance(module).exports as unknown as Exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  function lend<T>(bytes: Uint8Array, use: (data: number, length: number) => T): T {
    const data = wasm.flicky_alloc(bytes.length);
    new Uint8Array(wasm.memory.buffer, data, bytes.length).set(bytes);
    try {
      return use(data, bytes.length);
    } finally {
      wasm.flicky_free(data, bytes.length);
    }
  }
  return {
    open(dictionary: ArrayBuffer, keys: string): number {
      const number = lend(new Uint8Array(dictionary), (data, size) =>
        lend(encoder.encode(keys), (text, length) => wasm.flicky_open(data, size, text, length)));
      if (number < 0) throw new Error('the dictionary is not usable');
      return number;
    },
    attach(number: number, table: number, file: ArrayBuffer): void {
      if (lend(new Uint8Array(file), (data, size) => wasm.flicky_attach(number, table, data, size)) < 0) throw new Error('the table is not usable');
    },
    close: (number: number): void => wasm.flicky_close(number),
    ask(number: number, question: number, text: string): string {
      const length = lend(encoder.encode(text), (data, size) => wasm.flicky_ask(number, question, data, size));
      if (length < 0) throw new Error('the engine could not answer');
      return decoder.decode(new Uint8Array(wasm.memory.buffer, wasm.flicky_answer(), length));
    },
  };
}
