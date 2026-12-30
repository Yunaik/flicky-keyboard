import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../demos/check';
import type { Demo, Expectation, Step } from '../demos/functions';
import type { Direction } from '../entry/src/main/ets/engine/gesture';
import { defaultSettings, parseSettings } from '../entry/src/main/ets/engine/settings';

type Spot = [number, number];
interface Box { x: number; y: number; width: number; height: number }
interface Seen { kind: string; label: string; text: string; box: Box }
interface Touches { send(method: string, values: object): Promise<void>; on(event: string, use: (frame: Frame) => void): void }
interface Frame { data: string; metadata: { timestamp: number }; sessionId: number }
/** The few parts of a Playwright page that the recorder uses. */
interface Page {
  evaluate<T, A>(run: (value: A) => T, value: A): Promise<T>;
  addInitScript<A>(run: (value: A) => void, value: A): Promise<void>;
  addStyleTag(style: { content: string }): Promise<void>;
  goto(address: string): Promise<void>;
  waitForSelector(name: string): Promise<void>;
  emulateMedia(media: { colorScheme: 'light' | 'dark' }): Promise<void>;
  on(event: string, use: (value: { setFiles(file: object): Promise<void> }) => void): void;
  close(): Promise<void>;
}
interface Browser { newContext(options: object): Promise<{ newPage(): Promise<Page>; newCDPSession(page: Page): Promise<Touches> }> }

const PHONE: Spot = [390, 560];
const SWIPES: Record<Direction, Spot> = { left: [-60, 0], right: [60, 0], up: [0, -45], down: [0, 45] };
const LEAN = 0.4;
const CURSOR_STEP = 9;
/** The first word goes at once, the second one after a wait and each further one after a shorter one. */
const sweepTime = (words: number): number => (words < 2 ? 0 : 640 + 400 * (words - 2) + 200);
const NOW = '2026-12-28T14:05:00';
const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="600"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#F7B267"/>
<stop offset=".6" stop-color="#E4572E"/><stop offset="1" stop-color="#5B2333"/></linearGradient></defs><rect width="780" height="600" fill="url(#g)"/>
<circle cx="560" cy="210" r="70" fill="#FFE8C2"/><path d="M0 420L180 300L330 410L520 280L780 430V600H0Z" fill="#3B1C32"/></svg>`;
const STYLE = `.info { display: none !important; }
body { background: #fff; }
body::before { content: var(--title); order: -2; padding: 14px 16px 0; font: 600 18px/1.35 system-ui; }
body::after { content: var(--how); order: -1; padding: 1px 16px 10px; border-bottom: 1px solid #DDE2EA; color: #565E6C; font: 14px/1.35 system-ui; }
textarea { border: 0 !important; outline: 0; margin: 0 4px 6px !important; font-size: 21px !important; }
#finger { position: fixed; z-index: 9; width: 38px; height: 38px; margin: -19px; border-radius: 50%; background: rgb(128 134 145 / .45);
  border: 2px solid rgb(255 255 255 / .9); box-shadow: 0 1px 5px rgb(0 0 0 / .3); opacity: 0; pointer-events: none; transition: opacity .15s; }
#finger.on { opacity: 1; transition: none; }`;

const wait = (milliseconds: number): Promise<void> => new Promise((done) => setTimeout(done, milliseconds));

/** Gives the page a fixed clock and its own clipboard. */
function prepare([now, clipboard]: string[]): void {
  const start = Date.now();
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...values: []) {
      if (values.length === 0) super(new RealDate(now).getTime() + RealDate.now() - start);
      else super(...values);
    }
  } as DateConstructor;
  let copied = clipboard;
  Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => copied } });
  const take = (event: Event): void => {
    const field = document.querySelector('#text') as HTMLTextAreaElement;
    copied = field.value.slice(field.selectionStart, field.selectionEnd);
    if (event.type === 'cut') field.setRangeText('');
    event.preventDefault();
  };
  document.addEventListener('copy', take);
  document.addEventListener('cut', take);
}

/** The playground in Chrome, touched and checked step by step while its frames are recorded. */
export class BrowserPhone {
  private readonly page: Page;
  private readonly touches: Touches;
  private readonly demo: Demo;
  private readonly frames: { file: string; at: number }[] = [];
  private aim: Spot = [0, 0];
  private hid = false;

  private constructor(page: Page, touches: Touches, demo: Demo) {
    [this.page, this.touches, this.demo] = [page, touches, demo];
  }

  static async open(browser: Browser, address: string, demo: Demo, folder: string): Promise<BrowserPhone> {
    const [width, height] = demo.screen ?? PHONE;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, colorScheme: 'light', locale: 'en-US' });
    const page = await context.newPage();
    const phone = new BrowserPhone(page, await context.newCDPSession(page), demo);
    page.on('filechooser', (chooser) => chooser.setFiles({ name: 'photo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(PICTURE) }));
    await page.addInitScript(prepare, [NOW, demo.clipboard ?? '']);
    await page.addInitScript((settings) => localStorage.setItem('flicky.settings', settings), JSON.stringify({ ...defaultSettings(), ...demo.settings }));
    await page.goto(address);
    await page.waitForSelector('.key');
    await page.addStyleTag({ content: STYLE });
    await page.evaluate(([title, how]) => {
      document.body.style.setProperty('--title', JSON.stringify(title));
      document.body.style.setProperty('--how', JSON.stringify(how));
      document.body.append(Object.assign(document.createElement('div'), { id: 'finger' }));
      (document.querySelector('#text') as HTMLElement).focus();
    }, [demo.title, demo.how]);
    phone.watch(folder);
    return phone;
  }

  /** Runs every step and returns the list of frames with their durations for ffmpeg. */
  async play(): Promise<string> {
    await this.touches.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
    await wait(500);
    for (const [i, step] of this.demo.steps.entries()) {
      try {
        await this.run(step);
      } catch (error) {
        throw new Error(`step ${i + 1} ${JSON.stringify(step)}: ${(error as Error).message}`);
      }
    }
    await wait(900);
    await this.touches.send('Page.stopScreencast', {});
    await this.page.close();
    const last = this.frames.length - 1;
    const lines = this.frames.map(({ file, at }, i) => `file '${file}'\nduration ${i === last ? 1 : Math.max(0.001, this.frames[i + 1].at - at).toFixed(4)}`);
    return [...lines, `file '${this.frames[last].file}'`].join('\n');
  }

  private watch(folder: string): void {
    this.touches.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = join(folder, `${String(this.frames.length).padStart(5, '0')}.jpg`);
      this.frames.push({ file, at: metadata.timestamp });
      writeFileSync(file, Buffer.from(data, 'base64'));
      // The page may be closed already when the last frame arrives.
      this.touches.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
  }

  private readonly steps: { [K in Step['do']]: (step: Extract<Step, { do: K }>) => Promise<void> } = {
    type: async ({ keys }) => { for (const key of keys) await this.tap(this.aimed(await this.find(key, 0))); },
    tap: async ({ key, nth = 0 }) => { await this.tap(middle(await this.find(key, nth))); await wait(420); },
    edge: async ({ key }) => {
      const box = await this.find(key, 0);
      await this.tap([box.x + 0.04 * box.width, box.y + box.height / 2]);
    },
    swipe: async ({ key, to }) => { await this.slide([middle(await this.find(key, 0))], SWIPES[to], 0); await wait(420); },
    hold: async ({ key, see, slide = 0 }) => {
      await this.slide([middle(await this.find(key, 0))], [slide * CURSOR_STEP, 0], 620, async () => { if (see !== undefined) await this.check({ key: see }); });
      await wait(420);
    },
    raise: async ({ key }) => {
      await this.slide([middle(await this.find(key, 0))], [0, -40], 0, undefined, 700);
      await wait(400);
    },
    blind: async ({ hit, meant }) => {
      for (const [i, key] of [...hit].entries()) {
        const [[x, y], [toX, toY]] = [middle(await this.find(key, 0)), middle(await this.find(meant[i], 0))];
        await this.tap([x + LEAN * (toX - x), y + LEAN * (toY - y)]);
      }
    },
    aim: async ({ x, y }) => { this.aim = [x, y]; },
    bar: async ({ nth }) => {
      const box = await this.page.evaluate((at) => document.querySelector('#strip')?.children[at].getBoundingClientRect().toJSON() as Box, nth);
      await this.tap(middle(box));
      await wait(500);
    },
    choose: async ({ row, option }) => {
      if (row !== 'Done') await this.openTab(row);
      const [line, exact] = [`[data-row="${row}"]`, `[data-row="${row}"] [data-option="${option}"]`];
      if (row === 'Done') await this.press('#panel .done');
      else if (await this.exists(exact)) await this.press(exact);
      // A switch has no options on the screen; a tap changes it.
      else if (!(await this.exists(`[data-line="${row}: ${option}"]`))) await this.press(line);
    },
    emoji: async ({ pick }) => this.press(`[data-emoji="${pick}"]`),
    sweep: async ({ key, words }) => {
      const spot = middle(await this.find(key, 0));
      await this.slide([spot], [-60, 0], 0, undefined, sweepTime(words));
      await wait(500);
    },
    pair: async ({ to }) => {
      const { x, y, width, height } = await this.page.evaluate(() => document.querySelector('#keys')?.getBoundingClientRect().toJSON() as Box, 0);
      await this.slide([[x + width / 3, y + height / 2], [x + width / 2, y + height / 2]], SWIPES[to], 0);
      await wait(600);
    },
    fold: async () => { await this.page.evaluate(() => (document.querySelector('#fold') as HTMLElement).click(), 0); await wait(900); },
    dark: async ({ on }) => { await this.page.emulateMedia({ colorScheme: on ? 'dark' : 'light' }); await wait(700); },
    field: async ({ kind }) => {
      await this.page.evaluate((value) => {
        const choice = document.querySelector('#kind') as HTMLSelectElement;
        choice.value = value;
        choice.dispatchEvent(new Event('change'));
      }, kind);
      await wait(300);
    },
    expect: async ({ that }) => this.check(that),
  };

  private run<K extends Step['do']>(step: Extract<Step, { do: K }>): Promise<void> {
    const play = this.steps[step.do as K] as (step: Extract<Step, { do: K }>) => Promise<void>;
    return play(step);
  }

  private keys(): Promise<Seen[]> {
    return this.page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.key')].map((key) => ({
      kind: key.dataset.kind ?? '', label: key.dataset.label ?? '', text: key.textContent ?? '', box: key.getBoundingClientRect().toJSON() as Box,
    })), 0);
  }

  /** Taps the tabs of the open page until one has the row. */
  private async openTab(row: string): Promise<void> {
    const tabs = await this.page.evaluate(() => [...document.querySelectorAll('#panel .chip')].map(({ textContent }) => textContent), 0);
    for (const tab of tabs) {
      if (await this.exists(`[data-row="${row}"]`)) return;
      await this.press(`[data-tab="${tab}"]`);
    }
  }

  private exists(selector: string): Promise<boolean> {
    return this.page.evaluate((name) => document.querySelector(name) !== null, selector);
  }

  /** Scrolls to a part of a panel and taps it. */
  private async press(selector: string): Promise<void> {
    // Rows get their real height when they are first drawn, so the first scroll may miss.
    for (const pause of [350, 150]) {
      await this.page.evaluate((name) => document.querySelector(name)?.scrollIntoView({ block: 'center', inline: 'nearest' }), selector);
      await wait(pause);
    }
    const box = await this.page.evaluate((name) => document.querySelector(name)?.getBoundingClientRect().toJSON() as Box | undefined, selector);
    assert.ok(box, `no ${selector}`);
    await this.tap(middle(box));
    await wait(500);
  }

  private async find(name: string, nth: number): Promise<Box> {
    const inBar = name === 'action' ? await this.page.evaluate(() => document.querySelector('#action:not([hidden])')?.getBoundingClientRect().toJSON() as Box | undefined, 0) : undefined;
    if (inBar !== undefined) return inBar;
    const keys = await this.keys();
    const found = keys.filter(({ label, kind }) => label === name || kind === name)[nth] ?? keys.find(({ text }) => text === name);
    assert.ok(found, `no key ${name}`);
    return found.box;
  }

  private aimed({ x, y, width, height }: Box): Spot {
    return [x + width * (0.5 + this.aim[0]), y + height * (0.5 + this.aim[1])];
  }

  private finger([x, y]: Spot, isDown: boolean): Promise<void> {
    return this.page.evaluate(([left, top, on]) => {
      const finger = document.querySelector('#finger') as HTMLElement;
      Object.assign(finger.style, { left: `${left}px`, top: `${top}px` });
      finger.classList.toggle('on', on === 1);
    }, [x, y, isDown ? 1 : 0]);
  }

  private touch(type: 'touchStart' | 'touchMove' | 'touchEnd', spots: Spot[]): Promise<void> {
    return this.touches.send('Input.dispatchTouchEvent', { type, touchPoints: spots.map(([x, y], id) => ({ x, y, id })) });
  }

  private async tap(spot: Spot): Promise<void> {
    await this.finger(spot, true);
    await this.touch('touchStart', [spot]);
    await wait(55);
    await this.touch('touchEnd', []);
    await this.finger(spot, false);
    await wait(60);
  }

  /** Puts fingers down, waits, moves them together, waits again and lifts them. */
  private async slide(from: Spot[], [dx, dy]: Spot, hold: number, whileHeld: () => Promise<void> = async () => {}, stay = 0, pause = 14): Promise<void> {
    const at = (share: number): Spot[] => from.map(([x, y]) => [x + dx * share, y + dy * share]);
    await this.finger(from[0], true);
    await this.touch('touchStart', from);
    await wait(hold);
    await whileHeld();
    for (let i = 1; i <= 8 && (dx !== 0 || dy !== 0); i++) {
      await this.touch('touchMove', at(i / 8));
      await this.finger(at(i / 8)[0], true);
      await wait(pause);
    }
    await wait(stay);
    await this.touch('touchEnd', []);
    await this.finger(at(1)[0], false);
    this.hid ||= await this.page.evaluate(() => document.querySelector('#keyboard.hidden') !== null, 0);
  }

  private async check(that: Expectation): Promise<void> {
    await wait(120);
    const [text, bar, saved] = await this.page.evaluate(() => [
      (document.querySelector('#text') as HTMLTextAreaElement).value, [...document.querySelectorAll('#finder:not([hidden]), #strip > *')].map((word) => word.textContent).join(' '),
      localStorage.getItem('flicky.settings')!,
    ], 0);
    const calls = [...(this.hid ? ['hide'] : []), ...(bar.includes('next keyboard') ? ['switch'] : [])];
    const lines = await this.page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-line]')].map((row) => row.dataset.line ?? ''), 0);
    const keys = (await this.keys()).map(({ kind, label, text: face }) => ({ kind, label, face }));
    check({ text, bar, keys, lines, calls, saved: parseSettings(saved) }, that);
  }
}

function middle({ x, y, width, height }: Box): Spot {
  return [x + width / 2, y + height / 2];
}
