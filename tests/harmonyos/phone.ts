import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const DEVECO = '/Applications/DevEco-Studio.app/Contents/sdk/default/openharmony/toolchains/hdc';
/** The first emulator. Each test installs the app again and deletes what it stored, so a real phone must be named on purpose. */
const EMULATOR = '127.0.0.1:5555';
const APP = 'app.flicky.keyboard';
const HAP = join(import.meta.dirname, '../../entry/build/default/outputs/default/entry-default-unsigned.hap');
const LAYOUT = '/data/local/tmp/flicky-layout.json';
const WAIT_MILLISECONDS = 6_000;
/** Longer than the hold time and shorter than the time after which a swipe deletes a second word. */
const HOLD_MILLISECONDS = 500;

interface Attributes { text: string; type: string; bounds: string }
interface Node { attributes: Attributes; children: Node[] }
export interface Item { text: string; type: string; x: number; y: number; width: number }
export type Way = [number, number];

function itemOf({ text, type, bounds }: Attributes): Item {
  const [left, top, right, bottom] = (bounds.match(/-?\d+/g) ?? []).map(Number);
  return { text, type, x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2), width: right - left };
}

function flat({ attributes, children }: Node): Item[] {
  return [itemOf(attributes), ...children.flatMap(flat)];
}

/** hdc ends without an error code when it fails. */
function hdc(...command: string[]): void {
  const answer = execFileSync(process.env.HDC ?? DEVECO, ['-t', process.env.HDC_TARGET ?? EMULATOR, ...command], { encoding: 'utf8' });
  if (/\[Fail\]|^error:/im.test(answer)) throw new Error(`hdc ${command.join(' ')}: ${answer.trim()}`);
}

/** A phone or emulator with the app, driven with touches and read as the text on its screen. */
export class Phone {
  private readonly folder = mkdtempSync(join(tmpdir(), 'flicky-harmonyos-'));

  close(): void {
    rmSync(this.folder, { recursive: true });
  }

  /** Installs and starts the app without settings and words, with an open keyboard. */
  async start(): Promise<void> {
    // Deleting the data of the app would leave the keyboard's part of it.
    hdc('uninstall', APP);
    hdc('install', process.env.HAP ?? HAP);
    this.run('ime -e', APP, '-f');
    await this.choose();
    this.launch();
    await this.tap('Skip');
    await this.openField();
  }

  /** Stops the app and opens it again with what it stored. */
  async restart(): Promise<void> {
    this.run('aa force-stop', APP);
    await this.open();
  }

  screen(): Item[] {
    this.run('uitest dumpLayout -p', LAYOUT);
    const file = join(this.folder, 'layout.json');
    hdc('file', 'recv', LAYOUT, file);
    return flat(JSON.parse(readFileSync(file, 'utf8')) as Node);
  }

  /** Waits for the screen to show something and returns it. */
  async until<T>(what: string, find: (items: Item[]) => T | undefined): Promise<T> {
    const end = Date.now() + WAIT_MILLISECONDS;
    let items = this.screen();
    for (let found = find(items); ; found = find(items)) {
      if (found !== undefined) return found;
      if (Date.now() > end) throw new Error(`${what} did not appear; the screen has ${items.map(({ text }) => text).filter(Boolean).join(' | ')}`);
      await wait(100);
      items = this.screen();
    }
  }

  item(text: string): Promise<Item> {
    return this.until(text, (items) => items.findLast((item) => item.text === text));
  }

  /** The text in the field of the app, once it is as expected. */
  async reads(expected: string, field = 'TextArea'): Promise<void> {
    await this.until(`"${expected}" in the field`, (items) => items.find(({ type, text }) => type === field && text === expected));
  }

  async tap(text: string): Promise<void> {
    const { x, y } = await this.item(text);
    this.touch(`-c ${x} ${y}`);
  }

  async field(type: string): Promise<void> {
    const { x, y } = await this.until(type, (items) => items.find((item) => item.type === type));
    this.touch(`-c ${x} ${y}`);
  }

  /** The keys by name. Shift and backspace have pictures, and stand beside Z and M. */
  private async keys(): Promise<Map<string, Item>> {
    const items = await this.until('the letters', (all) => (all.some(({ text }) => text.toUpperCase() === 'Q') ? all : undefined));
    const keys = new Map(items.filter(({ text }) => /^\p{L}$/u.test(text)).map((item) => [item.text.toLowerCase(), item]));
    const [q, w, z, m] = ['q', 'w', 'z', 'm'].map((name) => keys.get(name) as Item);
    const side = 1.25 * (w.x - q.x);
    return keys.set('shift', { ...z, x: Math.round(z.x - side) }).set('back', { ...m, x: Math.round(m.x + side) }).set('search', { ...q, x: Math.round(m.x + side) });
  }

  /** While the letters are open; the search is above backspace once the emoji are. */
  async placeOf(name: string): Promise<Item> {
    return (await this.keys()).get(name) as Item;
  }

  async touchAt({ x, y }: Item): Promise<void> {
    await this.until('the last used emoji', (items) => items.find(({ text }) => text === 'Recently used'));
    this.touch(`-c ${x} ${y}`);
  }

  async type(word: string): Promise<void> {
    const keys = await this.keys();
    for (const name of word) this.touch(`-c ${keys.get(name)?.x} ${keys.get(name)?.y}`);
  }

  /** way is in letter widths; the finger stays down at the end for the given time. */
  async swipe(name: string, [right, down]: Way, stay = 0): Promise<void> {
    const keys = await this.keys();
    const [{ x, y }, q, w] = [name, 'q', 'w'].map((one) => keys.get(one) as Item);
    const [endX, endY] = [right, down].map((widths, index) => Math.round([x, y][index] + widths * (w.x - q.x)));
    this.touch(`-m ${x} ${y} ${endX} ${endY} -k ${stay} 80`);
  }

  /** Scrolls the page above the keys until a row is well inside it. */
  async scrollTo(row: string): Promise<void> {
    const done = await this.item('Done');
    const lowest = (await this.item('Q')).y - 2 * done.width;
    for (let turn = 0; turn < 12; turn++) {
      const found = this.screen().find(({ text, y }) => text === row && y > done.y && y < lowest);
      if (found !== undefined) return;
      this.touch(`-m 640 ${lowest} 640 ${done.y + 2 * done.width} 600`);
      await wait(500);
    }
    throw new Error(`${row} is not on the page`);
  }

  async hold(text: string): Promise<void> {
    const { x, y } = await this.item(text);
    this.touch(`-d ${x} ${y} -i ${HOLD_MILLISECONDS} -u ${x} ${y}`);
  }

  private async open(): Promise<void> {
    await this.choose();
    this.launch();
    await this.openField();
  }

  private launch(): void {
    this.run('aa start -a EntryAbility -b', APP);
  }

  /** The field to try the keyboard is below the first screen of the app. */
  private async openField(): Promise<void> {
    await this.item('Keyboard settings');
    for (let turn = 0; turn < 6 && !this.screen().some(({ type }) => type === 'TextArea'); turn++) {
      this.touch('-m 640 2300 640 1100 400');
      await wait(700);
    }
    await this.field('TextArea');
    await this.item('Q');
  }

  /** The system refuses for a moment after the app was stopped. */
  private async choose(): Promise<void> {
    for (const end = Date.now() + WAIT_MILLISECONDS; ;) {
      try {
        this.run('ime -s', APP);
        return;
      } catch (error) {
        if (Date.now() > end) throw error;
        await wait(200);
      }
    }
  }

  private touch(steps: string): void {
    this.run('uinput -T', steps);
  }

  private run(...command: string[]): void {
    hdc('shell', command.join(' '));
  }
}
