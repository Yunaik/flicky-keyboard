import type { Place } from '../entry/src/main/ets/engine/bar';
import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import type { Library } from '../entry/src/main/ets/engine/languages';
import { isBundled } from '../entry/src/main/ets/engine/downloads';
import { filesOf, LANGUAGE_CODES, phoneLanguage } from '../entry/src/main/ets/engine/languages';
import { PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { EditAction, Screen, Settings } from '../entry/src/main/ets/engine/settings';
import { parseSettings, recentDays } from '../entry/src/main/ets/engine/settings';
import type { Palette } from '../entry/src/main/ets/engine/theme';
import { textsFor } from '../entry/src/main/ets/engine/texts/all';
import { movedCursor } from './cursor';
import { click, vibrate } from './feel';
import { EmojiGrid, iconOf, Panel } from './panels';
import { photoOf } from './photo';
import { wasmEngine } from './wasm-engine';

const field = document.querySelector('#text') as HTMLTextAreaElement;
const keyboard = document.querySelector('#keyboard') as HTMLDivElement;
const board = document.querySelector('#keys') as HTMLDivElement;
const strip = document.querySelector('#strip') as HTMLDivElement;
const finder = document.querySelector('#finder') as HTMLDivElement;
const action = document.querySelector('#action') as HTMLDivElement;
const top = document.querySelector('#top') as HTMLDivElement;
const timing = document.querySelector('#timing') as HTMLParagraphElement;
const fold = document.querySelector('#fold') as HTMLInputElement;
const picture = document.querySelector('#picture') as HTMLInputElement;
const kind = document.querySelector('#kind') as HTMLSelectElement;
const LEARNED = 'flicky.learned';
const SETTINGS = 'flicky.settings';

async function bytes(path: string): Promise<ArrayBuffer> {
  return (await fetch(path)).arrayBuffer();
}

function stored(key: string): string {
  return localStorage.getItem(key) ?? '';
}

/** The page is as wide as the keyboard, and has a width while the keyboard is hidden too. */
function keyboardWidth(): number {
  return document.body.clientWidth;
}

/** What this tab last read or stored. */
let kept = parseSettings(stored(SETTINGS));

/** The settings as the controller stores them today: it drops old days by itself. */
function asStored(settings: Settings): string {
  return JSON.stringify({ ...settings, days: recentDays(settings.days, new Date()) });
}

/** Another tab may have stored newer settings, which stay when this one has nothing new. */
function store(settings: Settings): void {
  const text = asStored(settings);
  if (text === asStored(kept)) return;
  localStorage.setItem(SETTINGS, text);
  kept = settings;
}

function replaceBefore(count: number, insert: string): void {
  field.setRangeText(insert, Math.max(0, field.selectionStart - count), field.selectionEnd, 'end');
}

function readClipboard(use: (text: string) => void): void {
  navigator.clipboard.readText().then(use, () => controller.say('The browser did not allow pasting'));
}

function act(action: EditAction): void {
  field.focus();
  if (action === 'selectAll') field.select();
  else if (action === 'paste') readClipboard((text) => replaceBefore(0, text));
  else document.execCommand(action);
}

function element(name: string, text: string): HTMLElement {
  const made = document.createElement(name);
  made.textContent = text;
  return made;
}

const popUp = element('div', '');
popUp.id = 'pop';

/** Moves the letter above the finger; it fades out where it was. */
function drawPopUp(view: View): void {
  popUp.classList.toggle('on', view.popUp !== null);
  if (view.popUp === null) return;
  const { label, left, top, width, height } = view.popUp;
  popUp.textContent = label;
  Object.assign(popUp.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
}

function backdropOf({ backdrop, shade, board: [top, bottom] }: Palette, photo: string): string {
  const cover = `rgb(0 0 0 / ${shade})`;
  if (backdrop === 'photo') return `linear-gradient(${cover}, ${cover}), url("${photo}") center / cover`;
  return backdrop.length > 0 ? `url("/${backdrop}.svg") bottom / cover` : `linear-gradient(${top}, ${bottom})`;
}

function paint({ palette, photo, sheet }: View): void {
  const { style } = keyboard;
  style.background = backdropOf(palette, photo);
  const values: Record<string, string> = {
    band: palette.band || 'transparent', pressed: palette.pressed, ink: palette.ink, quiet: palette.quiet,
    edge: palette.edge || 'transparent', radius: `${palette.radius}px`, depth: `${palette.depth}px`,
  };
  Object.entries(values).forEach(([name, value]) => style.setProperty(`--${name}`, value));
  const { isDark, ...colors } = sheet;
  Object.entries(colors).forEach(([name, value]) => panel.place.style.setProperty(`--${name}`, value));
  panel.place.style.colorScheme = isDark ? 'dark' : 'light';
}

/** The keys of a view, placed for this unit width and row height. */
function keysOf(view: View, unit: number, row: number): HTMLElement[] {
  const { gap } = view.palette;
  return view.layout.keys.map((key, i) => {
    const { label, icon, size, ink, color } = view.faces[i];
    const face = element('div', icon.length > 0 ? '' : label);
    if (icon !== '') {
      face.append(iconOf(icon));
      face.setAttribute('role', 'button');
      face.setAttribute('aria-label', label);
    }
    face.className = 'key';
    Object.assign(face.dataset, { kind: key.kind, label: key.label });
    face.style.cssText = `left:${view.left + key.x * unit + gap}px;top:${key.y * row + gap}px;`
      + `width:${key.w * unit - 2 * gap}px;height:${row - 2 * gap}px;font-size:${size}px;`
      + `color:${ink};--key:${color || 'transparent'}`;
    return face;
  });
}

function drawBoard(view: View, unit: number, row: number): void {
  const { palette, bandRow, boardHeight, lift, layout } = view;
  const hasBand = palette.band.length > 0 && layout.rows > 2 && bandRow >= 0;
  board.style.height = `${boardHeight}px`;
  keyboard.style.paddingBottom = `${lift}px`;
  board.style.setProperty('--row', hasBand ? `${row}px` : '0px');
  board.style.setProperty('--band-top', `${row * bandRow}px`);
  paint(view);
  board.replaceChildren(...keysOf(view, unit, row), popUp);
}

function drawAction(view: View): void {
  action.hidden = view.action === null;
  if (view.action === null) return;
  const { face: { icon, label, size, ink, color }, width, isPressed } = view.action;
  action.replaceChildren(icon.length > 0 ? iconOf(icon) : label);
  action.classList.toggle('pressed', isPressed);
  action.style.cssText = `width:${width}px;font-size:${size}px;color:${ink};--key:${color || 'transparent'}`;
}

/** A word with the arrow of its swipe; the moving finger fills the shape behind it. */
function placeOf({ text, icon, size, ink, isChosen, hasRoom, color, share, fill }: Place): HTMLElement {
  const [place, pill] = [element('div', ''), element('span', text)];
  if (icon !== '') pill.prepend(iconOf(icon));
  pill.style.cssText = `font-size:${size}px;color:${ink}`;
  pill.classList.toggle('chosen', isChosen);
  pill.classList.toggle('roomy', hasRoom);
  if (color !== '') {
    const end = `calc(100% * ${share})`;
    pill.style.background = `linear-gradient(to right, ${fill} ${end}, ${color} ${end})`;
  }
  place.append(pill);
  return place;
}

const SMALLEST_LETTER = 10;

/** Makes the letters of a long word smaller until it fits, like the phones. */
function fit(place: Element): void {
  const word = place.firstElementChild as HTMLElement;
  for (let size = parseFloat(word.style.fontSize); word.scrollWidth > word.clientWidth && size > SMALLEST_LETTER; size--) word.style.fontSize = `${size - 1}px`;
}

function drawStrip({ stripHeight, bar, search, labels }: View): void {
  finder.hidden = search === null;
  finder.style.height = `${search?.height ?? 0}px`;
  finder.textContent = `🔍 ${search === null || search.text.length === 0 ? labels.search : search.text}`;
  top.classList.toggle('finding', search !== null);
  top.style.height = `${stripHeight}px`;
  strip.replaceChildren(...bar.map(placeOf));
  [...strip.children].forEach(fit);
}

const panel = new Panel(document.querySelector('#panel') as HTMLElement, (row, option) => controller.choose(row, option));
const emojiGrid = new EmojiGrid(document.querySelector('#emoji') as HTMLElement, {
  pick: (emoji) => controller.pickEmoji(emoji), scrolledTo: (group) => controller.scrolledTo(group),
});
let drawn = '';
function draw(view: View): void {
  const isCovered = panel.draw(view);
  emojiGrid.draw(view);
  top.hidden = isCovered;
  board.hidden = isCovered;
  if (isCovered) {
    paint(view);
    drawn = '';
    return;
  }
  const { columns, rows, keys } = view.layout;
  const unit = (keyboardWidth() - view.left - view.right) / columns;
  const row = view.boardHeight / rows;
  const faces = JSON.stringify([view.faces, unit, row, view.left, view.lift, view.bandRow, view.palette, view.photo]);
  if (faces !== drawn) {
    drawn = faces;
    drawBoard(view, unit, row);
  }
  keys.forEach((key, i) => board.children[i].classList.toggle('pressed', view.pressed === key));
  drawPopUp(view);
  drawStrip(view);
  drawAction(view);
}

const engine = wasmEngine(await WebAssembly.compile(await bytes('/engine.wasm')));
const names = LANGUAGE_CODES.flatMap(filesOf).filter(isBundled);
const files = new Map(await Promise.all(names.map(async (name) => [name, await bytes(`/${name}`)] as const)));
const library: Library = {
  has: (name) => files.has(name),
  dictionary: (language) => files.get(`${language}.dict`) as ArrayBuffer,
  pairs: (language) => files.get(`${language}.pairs`) as ArrayBuffer,
  characters: (language) => files.get(`${language}.words`) as ArrayBuffer,
};
const learned = JSON.parse(stored(LEARNED) || '[]') as string[];
const session = new Session(engine, library, learned, {
  learned: (words) => localStorage.setItem(LEARNED, JSON.stringify(words)),
  committed: (commit) => controller.wordFinished(commit),
});
session.start('', TEXT_FIELD);
const controller = new Controller(
  session,
  {
    edit: ({ deleteBefore, insert }) => replaceBefore(deleteBefore, insert),
    act,
    moveCursor: (steps) => {
      const at = movedCursor(field.value, field.selectionStart, field.selectionEnd, steps);
      field.setSelectionRange(at, at);
    },
    enter: () => replaceBefore(0, '\n'),
    hide: () => keyboard.classList.add('hidden'),
    switchKeyboard: () => controller.say('The phone would show the next keyboard now'),
    save: store,
    now: () => new Date(),
    phoneLanguage: phoneLanguage(navigator.language),
    choosePhoto: () => picture.click(),
    fetchWords: (downloads) => {
      const wanted = downloads.map(({ name }) => name);
      Promise.all(wanted.map(async (name) => files.set(name, await bytes(`/${name}`)))).then(
        () => controller.wordsArrived(wanted), () => controller.wordsFailed(wanted, 'wordsMissing'),
      );
    },
    vibrate,
    click,
    paste: () => readClipboard((text) => controller.pasted(text, kind.value === 'text')),
  },
  textsFor(navigator.language),
  kept,
  (callback, milliseconds) => {
    const timer = setTimeout(callback, milliseconds);
    return () => clearTimeout(timer);
  },
  draw,
);

const samples: number[] = [];
function timed(run: () => void): void {
  const start = performance.now();
  run();
  samples.push(performance.now() - start);
  const recent = samples.slice(-200).sort((a, b) => a - b);
  timing.textContent = `Touch handling: median ${recent[recent.length >> 1].toFixed(2)} ms, slowest ${recent[recent.length - 1].toFixed(2)} ms`;
}

function local(event: PointerEvent): [number, number] {
  const box = board.getBoundingClientRect();
  return [event.clientX - box.left, event.clientY - box.top];
}

function screen(): Screen {
  return { width: keyboardWidth(), height: innerHeight, halfFolded: fold.checked };
}

new ResizeObserver(() => controller.setScreen(screen())).observe(document.body);
picture.addEventListener('change', () => {
  const [file] = picture.files ?? [];
  if (file === undefined) return;
  photoOf(file).then((photo) => controller.photoChosen(photo), () => controller.tell('photoFailed'));
});
finder.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  controller.choose('emoji', 0);
});
strip.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const at = [...strip.children].findIndex((word) => word.contains(event.target as Node));
  if (at >= 0) controller.tapBar(at);
});
kind.addEventListener('change', () => {
  field.value = '';
  field.className = kind.value === 'password' ? 'secret' : '';
  session.start('', kind.value === 'text' ? TEXT_FIELD : PLAIN_FIELD);
  controller.open(kind.value === 'number' ? 'symbols' : 'letters');
});
field.addEventListener('pointerdown', () => keyboard.classList.remove('hidden'));
fold.addEventListener('change', () => controller.setScreen(screen()));
for (const place of [board, action]) {
  place.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    place.setPointerCapture(event.pointerId);
    timed(() => controller.down(event.pointerId, ...local(event), event.timeStamp));
  });
  place.addEventListener('pointermove', (event) => controller.move(event.pointerId, ...local(event)));
  place.addEventListener('pointerup', (event) => timed(() => controller.up(event.pointerId)));
  place.addEventListener('pointercancel', () => controller.cancel());
}
const systemDark = matchMedia('(prefers-color-scheme: dark)');
systemDark.addEventListener('change', () => controller.setSystemDark(systemDark.matches));
controller.setSystemDark(systemDark.matches);
document.addEventListener('selectionchange', () => {
  session.sync(field.value.slice(0, field.selectionStart), field.value.length > field.selectionStart);
  controller.refresh();
});
addEventListener('pagehide', () => controller.save());
controller.setScreen(screen());
controller.open('letters');
