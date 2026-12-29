import type { Keyboard, Phone } from './bridge';
import { start as startKeyboard } from './bridge';

/** What the C++ part of the Android app puts into the script. */
interface App {
  open(dictionary: ArrayBuffer, keys: string): number;
  attach(number: number, table: number, file: ArrayBuffer): void;
  close(number: number): void;
  ask(number: number, question: number, text: string): string;
  read(name: string): ArrayBuffer;
  /** Calls Kotlin with the values as text; the answer is text too. */
  send(name: string, ...values: (string | number)[]): string | undefined;
}

declare const app: App;

const timers = new Map<number, () => void>();
let lastTimer = 0;
let keyboard: Keyboard | null = null;

const phone: Phone = {
  givesAllText: true,
  open: (dictionary, keys) => app.open(dictionary, keys),
  attach: (number, table, file) => app.attach(number, table, file),
  close: (number) => app.close(number),
  ask: (number, question, text) => app.ask(number, question, text),
  read: (name) => app.read(name),
  has: (name) => app.send('has', name) === 'true',
  fetchWords: (downloads) => { app.send('fetchWords', downloads); },
  edit: (deleteBefore, insert) => { app.send('edit', deleteBefore, insert); },
  act: (action) => { app.send('act', action); },
  moveCursor: (steps) => { app.send('moveCursor', steps); },
  enter: () => { app.send('enter'); },
  hide: () => { app.send('hide'); },
  switchKeyboard: () => { app.send('switchKeyboard'); },
  paste: () => { app.send('paste'); },
  vibrate: (strength) => { app.send('vibrate', strength); },
  click: (sound) => { app.send('click', sound); },
  keep: (key, value) => { app.send('keep', key, value); },
  draw: (view) => { app.send('draw', view); },
  choosePhoto: () => { app.send('choosePhoto'); },
  openApp: () => { app.send('openApp'); },
  startTimer: (callback, milliseconds) => {
    lastTimer++;
    timers.set(lastTimer, callback);
    app.send('startTimer', lastTimer, milliseconds);
    return lastTimer;
  },
  stopTimer: (timer) => { if (timers.delete(timer)) app.send('stopTimer', timer); },
};

/** locale is the first language of the phone, such as "pt-BR". */
export function start(settings: string, learned: string, locale: string): void {
  keyboard = startKeyboard(phone, settings, learned, locale, locale);
}

/** Calls a function of the keyboard; values is a JSON list. */
export function call(name: keyof Keyboard, values: string): string | undefined {
  if (keyboard === null) throw new Error('the keyboard has not started');
  const run = keyboard[name] as (...values: unknown[]) => string | undefined;
  return run(...JSON.parse(values) as unknown[]);
}

export function fire(timer: number): void {
  const callback = timers.get(timer);
  timers.delete(timer);
  callback?.();
}
