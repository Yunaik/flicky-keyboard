import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const PROGRAMS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const PHONE = { width: 390, height: 780, deviceScaleFactor: 1, mobile: true };
/** Chrome stops drawing a tab that it takes for hidden, and a touch is answered only after the next frame. */
const KEEP_DRAWING = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
/** The keyboard first asks for the language of a computer that is not in English. */
const IN_ENGLISH = '--accept-lang=en-US';
const START_MILLISECONDS = 20_000;
const WAIT_MILLISECONDS = 5_000;
const REPLY_MILLISECONDS = 10_000;
const REST_MILLISECONDS = 100;

type Spot = [number, number];
interface Reply { id?: number; result?: object; error?: { message: string } }
interface Evaluated<T> { result: { value: T }; exceptionDetails?: { text: string; exception?: { description: string } } }

function program(): string {
  const found = process.env.CHROME ?? PROGRAMS.find((path) => existsSync(path));
  if (found === undefined || !existsSync(found)) throw new Error('Chrome was not found; set CHROME to the path of the program');
  return found;
}

/** Chrome may still write into its folder for a moment after it ends. */
function remove(folder: string): void {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function addressOf(chrome: ChildProcess): Promise<string> {
  let log = '';
  for await (const part of chrome.stderr as NonNullable<ChildProcess['stderr']>) {
    log += part;
    const [, address] = log.match(/DevTools listening on (\S+)/) ?? [];
    if (address !== undefined) return address;
  }
  throw new Error(`Chrome did not start: ${log}`);
}

/** Chrome without a window, driven through its DevTools protocol. */
export class Chrome {
  private readonly process: ChildProcess;
  private readonly folder: string;
  private readonly socket: WebSocket;
  private readonly waiting = new Map<number, PromiseWithResolvers<object>>();
  private lastId = 0;

  private constructor(process: ChildProcess, folder: string, socket: WebSocket) {
    [this.process, this.folder, this.socket] = [process, folder, socket];
    socket.addEventListener('message', ({ data }) => {
      const { id, result, error } = JSON.parse(data as string) as Reply;
      const call = this.waiting.get(id ?? 0);
      if (id === undefined || call === undefined) return;
      this.waiting.delete(id);
      if (error === undefined) call.resolve(result ?? {});
      else call.reject(new Error(error.message));
    });
  }

  static async start(): Promise<Chrome> {
    const path = program();
    const folder = mkdtempSync(join(tmpdir(), 'flicky-chrome-'));
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${folder}`, '--no-first-run', IN_ENGLISH, '--disable-audio-output', ...KEEP_DRAWING, 'about:blank'];
    const chrome = spawn(path, args, { stdio: ['ignore', 'ignore', 'pipe'], timeout: 10 * START_MILLISECONDS });
    try {
      const socket = new WebSocket(await addressOf(chrome));
      await once(socket, 'open', { signal: AbortSignal.timeout(START_MILLISECONDS) });
      return new Chrome(chrome, folder, socket);
    } catch (error) {
      chrome.kill();
      remove(folder);
      throw error;
    }
  }

  send<T extends object>(method: string, params: object, sessionId?: string): Promise<T> {
    const id = ++this.lastId;
    const call = Promise.withResolvers<object>();
    this.waiting.set(id, call);
    this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    const timer = setTimeout(() => call.reject(new Error(`Chrome did not answer ${method}`)), REPLY_MILLISECONDS);
    return call.promise.finally(() => clearTimeout(timer)) as Promise<T>;
  }

  /** Opens the playground on a phone screen with empty storage. */
  async phone(address: string): Promise<BrowserTab> {
    const { browserContextId } = await this.send<{ browserContextId: string }>('Target.createBrowserContext', {});
    return this.tab(address, browserContextId);
  }

  /** Opens the playground in a tab that shares its storage with the other tabs of the context. */
  async tab(address: string, browserContextId: string): Promise<BrowserTab> {
    const { targetId } = await this.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await this.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
    const tab = new BrowserTab(this, sessionId, address, browserContextId);
    await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await tab.send('Emulation.setDeviceMetricsOverride', PHONE);
    await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await tab.load();
    return tab;
  }

  async stop(): Promise<void> {
    const ended = once(this.process, 'exit');
    this.process.kill();
    await ended;
    remove(this.folder);
  }
}

export class BrowserTab {
  private readonly chrome: Chrome;
  private readonly sessionId: string;
  private readonly address: string;
  private readonly contextId: string;

  constructor(chrome: Chrome, sessionId: string, address: string, contextId: string) {
    [this.chrome, this.sessionId, this.address, this.contextId] = [chrome, sessionId, address, contextId];
  }

  /** A second tab with the same storage. */
  another(): Promise<BrowserTab> {
    return this.chrome.tab(this.address, this.contextId);
  }

  send<T extends object>(method: string, params: object): Promise<T> {
    return this.chrome.send(method, params, this.sessionId);
  }

  async close(): Promise<void> {
    await this.send('Page.close', {});
  }

  /** Opens the page, or opens it again with what it has stored. */
  async load(): Promise<void> {
    await this.send('Page.navigate', { url: this.address });
    await this.until("document.querySelector('.key') !== null");
  }

  async evaluate<T>(expression: string): Promise<T> {
    const { result, exceptionDetails: problem } = await this.send<Evaluated<T>>('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (problem !== undefined) throw new Error(problem.exception?.description ?? problem.text);
    return result.value;
  }

  async until(condition: string): Promise<void> {
    const end = Date.now() + WAIT_MILLISECONDS;
    while (!await this.evaluate<boolean>(condition)) {
      if (Date.now() > end) throw new Error(`still not true: ${condition}`);
      await wait(20);
    }
  }

  text(): Promise<string> {
    return this.evaluate("document.querySelector('#text').value");
  }

  /** Taps keys named by their label or their kind. */
  async tap(...names: string[]): Promise<void> {
    for (const name of names) await this.slide(await this.key(name), [0, 0], 0);
  }

  /** Taps a word in the bar above the keys. */
  async tapWord(word: string): Promise<void> {
    const found = `[...document.querySelector('#strip').children].find(({ textContent }) => textContent.trim() === ${JSON.stringify(word)})`;
    await this.until(`${found} !== undefined`);
    await this.slide(await this.middleOf(found), [0, 0], 0);
  }

  async swipe(name: string, by: Spot): Promise<void> {
    await this.slide(await this.key(name), by, 0);
  }

  /** Puts a finger on a key, moves it and leaves it there while something looks. */
  async lean(name: string, [dx, dy]: Spot, look: () => Promise<void>): Promise<void> {
    const [x, y] = await this.key(name);
    const touch = (type: string, touchPoints: object[]): Promise<object> => this.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [{ x, y }]);
    await touch('touchMove', [{ x: x + dx, y: y + dy }]);
    try {
      await look();
    } finally {
      await touch('touchCancel', []);
    }
  }

  async hold(name: string): Promise<void> {
    await this.slide(await this.key(name), [0, 0], 500);
  }

  /** Holds a letter until it moves the cursor, then slides. */
  async slideCursor(name: string, by: number): Promise<void> {
    await this.slide(await this.key(name), [by, 0], 500);
  }

  async resize(width: number, height: number): Promise<void> {
    await this.send('Emulation.setDeviceMetricsOverride', { ...PHONE, width, height });
    await this.until(`innerWidth === ${width}`);
  }

  /** Opens the page again with these settings in its storage. */
  async loadWith(settings: string): Promise<void> {
    const source = `localStorage.setItem('flicky.settings', ${JSON.stringify(settings)})`;
    await this.send('Page.enable', {});
    const { identifier } = await this.send<{ identifier: string }>('Page.addScriptToEvaluateOnNewDocument', { source });
    await this.load();
    await this.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }

  /** Taps a row of the open page, named by its title. */
  async choose(title: string): Promise<void> {
    const row = `document.querySelector('[data-row="${title}"]')`;
    await this.until(`${row} !== null`);
    await this.evaluate(`${row}.scrollIntoView({ block: 'center' })`);
    // The page draws at its new place in the next frame.
    await wait(100);
    await this.slide(await this.middleOf(row), [0, 0], 0);
  }

  /** Opens a part of a page that has tabs. */
  async openTab(name: string): Promise<void> {
    const chip = `document.querySelector('[data-tab="${name}"]')`;
    await this.until(`${chip} !== null`);
    await this.evaluate(`${chip}.scrollIntoView({ inline: 'center' })`);
    await wait(100);
    await this.slide(await this.middleOf(chip), [0, 0], 0);
  }

  async press(selector: string): Promise<void> {
    await this.slide(await this.middleOf(`document.querySelector('${selector}')`), [0, 0], 0);
  }

  async touchField(): Promise<void> {
    await this.slide([100, 100], [0, 0], 0);
  }

  private async key(name: string): Promise<Spot> {
    const isKey = `({ dataset }) => dataset.label === ${JSON.stringify(name)} || dataset.kind === ${JSON.stringify(name)}`;
    const found = `[...document.querySelectorAll('.key')].find(${isKey})`;
    await this.until(`${found} !== undefined`);
    return this.middleOf(found);
  }

  private middleOf(element: string): Promise<Spot> {
    return this.evaluate(`(({ x, y, width, height }) => [x + width / 2, y + height / 2])(${element}.getBoundingClientRect())`);
  }

  private async slide([x, y]: Spot, [dx, dy]: Spot, hold: number): Promise<void> {
    const touch = (type: string, touchPoints: object[]): Promise<object> => this.send('Input.dispatchTouchEvent', { type, touchPoints });
    // Without a hold the events go out together: a busy computer that answers late would make a hold of a tap.
    const sent = [touch('touchStart', [{ x, y }])];
    if (hold > 0) {
      await Promise.all(sent);
      await wait(hold);
    }
    if (dx !== 0 || dy !== 0) {
      await Promise.all([...sent, touch('touchMove', [{ x: x + dx, y: y + dy }])]);
      // A finger that lifts at speed starts a fling, and Chrome gives no click for a tap that stops one.
      await wait(REST_MILLISECONDS);
    }
    await Promise.all([...sent, touch('touchEnd', [])]);
  }
}
