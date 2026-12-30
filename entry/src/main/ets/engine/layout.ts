import type { Language, Letters } from './languages';
import { LANGUAGES } from './languages';

export type KeyKind = 'letter' | 'shift' | 'page' | 'back' | 'layer' | 'space' | 'action' | 'setting' | 'clip' | 'paste'
  | 'digit' | 'extra' | 'period' | 'character' | 'emojiGroup' | 'search';

/** A key rectangle; one unit is a letter key wide in x and a row high in y. */
export interface Key {
  kind: KeyKind;
  label: string;
  x: number;
  y: number;
  w: number;
}

export interface Layout {
  columns: number;
  rows: number;
  keys: Key[];
}

export interface Point {
  x: number;
  y: number;
}

/** The letters of one script. */
type Script = 'russian' | 'kazakh' | 'arabic' | 'uyghur' | 'mongolian' | 'tibetan' | 'thai' | 'lao' | 'khmer' | 'burmese' | 'korean' | 'zhuyin';
export type Arrangement = 'qwerty' | 'qwertz' | 'azerty' | 'dvorak' | 'colemak' | 'turkish' | 'spanish' | Script;
/** The orders of Latin letters that the user can choose from. */
export const ARRANGEMENTS: Arrangement[] = ['qwerty', 'qwertz', 'azerty', 'dvorak', 'colemak', 'turkish', 'spanish'];

/** columns is 0 for one block of keys, or the width of the whole board when it is split. */
export interface Shape {
  columns: number;
  bottomRow: boolean;
  numberRow: boolean;
  /** A full stop key beside the space bar. */
  periodKey: boolean;
  letters: Letters;
}

/** The left and right half of each row; a letter at the inner end of both halves is on both when split. */
type Halves = [string, string][];

const LETTERS: Record<Arrangement, Halves> = {
  qwerty: [['qwert', 'yuiop'], ['asdfg', 'ghjkl'], ['zxcv', 'vbnm']],
  qwertz: [['qwert', 'zuiop'], ['asdfg', 'ghjkl'], ['yxcv', 'vbnm']],
  azerty: [['azert', 'yuiop'], ['qsdfg', 'ghjklm'], ['wxcv', 'vbn']],
  dvorak: [['pyf', 'gcrl'], ['aoeui', 'dhtns'], ['qjkx', 'bmwvz']],
  colemak: [['qwfpg', 'jluy'], ['arstd', 'dhneio'], ['zxcv', 'vbkm']],
  spanish: [['qwert', 'yuiop'], ['asdfg', 'ghjklñ'], ['zxcv', 'vbnm']],
  turkish: [['qwert', 'yuıopğü'], ['asdfg', 'ghjklşi'], ['zxcv', 'vbnmöç']],
  russian: [['йцукен', 'гшщзх'], ['фывап', 'ролджэ'], ['ячсм', 'итьбю']],
  kazakh: [['әіңғ', 'үұқөһ'], ['йцукен', 'гшщзх'], ['фывап', 'ролджэ'], ['ячсм', 'итьбю']],
  arabic: [['ضصثقف', 'غعهخحج'], ['شسيبل', 'اتنمكط'], ['ءؤرى', 'ةوزظد']],
  uyghur: [['چۋېرت', 'يۇڭوپ'], ['ھسداە', 'ىقكل'], ['زشغۈ', 'بنمئ']],
  mongolian: [['ᠴᠸᠡᠷᠲ', 'ᠶᠦᠢᠥᠫ'], ['ᠠᠰᠳᠹᠭ', 'ᠬᠵᠺᠯᠩ'], ['ᠽᠱᠣᠤ', 'ᠪᠨᠮ']],
  tibetan: [['ཀཁགངཅ', 'ཆཇཉཏཐ'], ['དནཔཕབ', 'མཙཚཛཝ'], ['ཞཟའཡར', 'ལཤསཧཨ'], ['ིེུ', 'ོ་།']],
  thai: [['ๅ/_ภถุ', 'ึคตจขช'], ['ๆไำพะั', 'ีรนยบล'], ['ฟหกดเ', '้่าสวง'], ['ผปแอิ', 'ืทมใฝ']],
  lao: [['ຢຟໂຖຸູ', 'ຄຕຈຂຊໍ'], ['ົໄຳພະິ', 'ີຮນຍບລ'], ['ັຫກດເ້', '່າສວງ“'], ['ຜປແອຶ', 'ືທມໃຝ']],
  khmer: [['១២៣៤៥៦', '៧៨៩០ឥឲ'], ['ឆឹេរតយ', 'ុិោផៀឪ'], ['ាសដថងហ', '្កលើ់ឮ'], ['ឋខចវប', 'នមំ។៊']],
  burmese: [['ဆတနမအ', 'ပကငသစ'], ['ေျိ်ါ', '့ြုူး'], ['ဖထခလ', 'ဘညာရဟ']],
  zhuyin: [['ㄅㄉˇˋㄓ', 'ˊ˙ㄚㄞㄢㄦ'], ['ㄆㄊㄍㄐㄔ', 'ㄗㄧㄛㄟㄣ'], ['ㄇㄋㄎㄑㄕ', 'ㄘㄨㄜㄠㄤ'], ['ㄈㄌㄏㄒㄖ', 'ㄙㄩㄝㄡㄥ']],
  korean: [['ㅂㅈㄷㄱㅅ', 'ㅛㅕㅑㅐㅔ'], ['ㅁㄴㅇㄹㅎ', 'ㅗㅓㅏㅣ'], ['ㅋㅌㅊㅍ', 'ㅠㅜㅡ']],
};
const SYMBOLS: Halves = [['12345', '67890'], ['-/:;(', ')€&@"'], ['.,?!', "'+#"]];
const MORE_SYMBOLS: Halves = [['[]{}%', '^*=<>'], ['_\\|~`', '$£¥§°'], ['•…–—', '×÷±']];
/** The least width of shift and backspace beside the last row of one block. */
const LEAST_SIDE = 1.25;
const LETTERS_LABEL = 'ABC';
const DIGITS_LABEL = '123';
const DIGITS = '1234567890';

function widest(rows: string[]): number {
  return Math.max(...rows.map((row) => row.length));
}

function lettersIn(row: string, x: number, y: number): Key[] {
  return row.split('').map((label, i) => ({ kind: 'letter', label, x: x + i, y, w: 1 }));
}

function joined([left, right]: [string, string]): string {
  return left.charAt(left.length - 1) === right.charAt(0) ? left + right.slice(1) : left + right;
}

/** The keys of a row above the others; without labels there is no such row. */
interface TopRow {
  kind: KeyKind;
  labels: string;
}

/** Puts a row above the other rows and shares its keys between the parts of the board. */
function withTopRow(layout: Layout, { kind, labels }: TopRow, parts: { x: number; width: number }[]): Layout {
  if (labels.length === 0) return layout;
  const each = Math.ceil(labels.length / parts.length);
  const top = labels.split('').map((label, i): Key => {
    const { x, width } = parts[Math.floor(i / each)];
    const w = width / each;
    return { kind, label, x: x + (i % each) * w, y: 0, w };
  });
  return { ...layout, rows: layout.rows + 1, keys: [...top, ...layout.keys.map((key) => ({ ...key, y: key.y + 1 }))] };
}

/** The keys that change what the others write: beside the last letters and beside the space bar. */
interface Switches {
  corner: { kind: KeyKind; label: string };
  layer: string;
}

const SHIFT: Switches['corner'] = { kind: 'shift', label: 'shift' };

/** Without a bottom row the corner leads back to the letters. */
function symbolSwitches({ bottomRow }: Shape, corner: Switches['corner']): Switches {
  return { corner: bottomRow ? corner : { kind: 'layer', label: LETTERS_LABEL }, layer: LETTERS_LABEL };
}

function oneBlock(halves: Halves, shape: Shape, switches: Switches, top: TopRow): Layout {
  const rows = halves.map(joined);
  const last = rows.length - 1;
  const columns = Math.max(widest(rows), rows[last].length + 2 * LEAST_SIDE);
  const side = (columns - rows[last].length) / 2;
  const keys = rows.flatMap((row, y) => lettersIn(row, (columns - row.length) / 2, y));
  keys.push({ ...switches.corner, x: 0, y: last, w: side });
  keys.push({ kind: 'back', label: 'back', x: columns - side, y: last, w: side });
  if (shape.bottomRow) keys.push(...bottomKeys(columns, last + 1, switches.layer, shape.periodKey));
  const layout = { columns, rows: rows.length + (shape.bottomRow ? 1 : 0), keys };
  return withTopRow(layout, top, [{ x: 0, width: columns }]);
}

/** The space bar, with the full stop key at its right end when that is on. */
function spaceKeys(x: number, y: number, w: number, hasPeriod: boolean): Key[] {
  const space: Key = { kind: 'space', label: 'space', x, y, w: hasPeriod ? w - 1 : w };
  return hasPeriod ? [space, { kind: 'period', label: '.', x: x + w - 1, y, w: 1 }] : [space];
}

function bottomKeys(columns: number, y: number, layerLabel: string, hasPeriod: boolean): Key[] {
  return [
    { kind: 'layer', label: layerLabel, x: 0, y, w: 1.5 },
    ...spaceKeys(1.5, y, columns - 3.5, hasPeriod),
    { kind: 'action', label: 'action', x: columns - 2, y, w: 2 },
  ];
}

function twoHalves(halves: Halves, shape: Shape, switches: Switches, top: TopRow): Layout {
  const last = halves.length - 1;
  const [lastLeft, lastRight] = halves[last];
  const leftWidth = Math.max(widest(halves.map(([left]) => left)), lastLeft.length + 1);
  const rightWidth = Math.max(widest(halves.map(([, right]) => right)), lastRight.length + 1);
  const columns = Math.max(shape.columns, leftWidth + rightWidth + 2);
  const rightX = columns - rightWidth;
  // Short rows sit at the inner ends, where both hands start.
  const keys = halves.flatMap(([left, right], y) => [
    ...lettersIn(left, leftWidth - left.length, y), ...lettersIn(right, rightX, y),
  ]);
  const backX = rightX + lastRight.length;
  keys.push({ ...switches.corner, x: 0, y: last, w: leftWidth - lastLeft.length });
  keys.push({ kind: 'back', label: 'back', x: backX, y: last, w: columns - backX });
  if (shape.bottomRow) keys.push(...splitBottomKeys(columns, last + 1, leftWidth, rightWidth, switches.layer, shape.periodKey));
  const layout = { columns, rows: halves.length + (shape.bottomRow ? 1 : 0), keys };
  return withTopRow(layout, top, [{ x: 0, width: leftWidth }, { x: rightX, width: rightWidth }]);
}

function splitBottomKeys(
  columns: number, y: number, left: number, right: number, layerLabel: string, hasPeriod: boolean,
): Key[] {
  return [
    { kind: 'layer', label: layerLabel, x: 0, y, w: 1 },
    { kind: 'space', label: 'space', x: 1, y, w: left - 1 },
    ...spaceKeys(columns - right, y, right - 2, hasPeriod),
    { kind: 'action', label: 'action', x: columns - 2, y, w: 2 },
  ];
}

function board(halves: Halves, shape: Shape, switches: Switches, top: TopRow): Layout {
  return shape.columns > 0 ? twoHalves(halves, shape, switches, top) : oneBlock(halves, shape, switches, top);
}

/** The letter orders that fit a language; other scripts have one each. */
export function arrangementsOf(language: Language): Arrangement[] {
  const own = LANGUAGES[language].letters;
  return ARRANGEMENTS.includes(own) ? ARRANGEMENTS : [own];
}

export function letterLayout(language: Language, shape: Shape): Layout {
  const chosen = shape.letters[language];
  const arrangement = chosen === undefined ? LANGUAGES[language].letters : chosen;
  return board(LETTERS[arrangement], shape, { corner: SHIFT, layer: DIGITS_LABEL }, { kind: 'digit', labels: shape.numberRow ? DIGITS : '' });
}

/** Backspace, and ABC in the place of 123 or shift, stay where the letters have them; a key for each group of emoji fills the row beside ABC. */
export function emojiLayout(letters: Layout, groups: number): Layout {
  const placeOf = (wanted: KeyKind): Key | undefined => letters.keys.find(({ kind }) => kind === wanted);
  const [back, under, shift] = [placeOf('back') as Key, placeOf('layer'), placeOf('shift') as Key];
  const { x, y, w } = under ?? shift;
  const end = under === undefined ? back.x : letters.columns;
  const width = (end - x - w) / groups;
  const tabs = Array.from({ length: groups }, (_, i): Key => ({ kind: 'emojiGroup', label: String(i), x: x + w + i * width, y, w: width }));
  return {
    ...letters,
    keys: [back, { kind: 'layer', label: LETTERS_LABEL, x, y, w }, { kind: 'search', label: 'search', x: back.x, y: 0, w: back.w }, ...tabs],
  };
}

/** Accents with capitals need shift, so that only a swipe on it leads to the second page there. */
export function symbolLayout(language: Language, shape: Shape): Layout {
  const { extras } = LANGUAGES[language];
  const corner: Switches['corner'] = extras !== extras.toUpperCase() ? SHIFT : { kind: 'page', label: '#+=' };
  return board(SYMBOLS, shape, symbolSwitches(shape, corner), { kind: 'extra', labels: extras });
}

export function moreSymbolLayout(shape: Shape): Layout {
  return board(MORE_SYMBOLS, shape, symbolSwitches(shape, { kind: 'page', label: DIGITS_LABEL }), { kind: 'extra', labels: '' });
}

/** Equal boxes in rows, for clips and characters. */
export function gridLayout(columns: number, boxes: { kind: KeyKind; label: string }[]): Layout {
  const keys: Key[] = boxes.map(({ kind, label }, i) => ({ kind, label, x: i % columns, y: Math.floor(i / columns), w: 1 }));
  return { columns, rows: Math.ceil(boxes.length / columns), keys };
}

export function centerOf(key: Key): Point {
  return { x: key.x + key.w / 2, y: key.y + 0.5 };
}

function squaredGap(key: Key, point: Point): number {
  const dx = Math.max(key.x - point.x, 0, point.x - key.x - key.w);
  const dy = Math.max(key.y - point.y, 0, point.y - key.y - 1);
  return dx * dx + dy * dy;
}

/** The key under a point; points in margins belong to the nearest key. */
export function keyAt(layout: Layout, point: Point): Key {
  let nearest = layout.keys[0];
  for (const key of layout.keys) {
    if (squaredGap(key, point) < squaredGap(nearest, point)) nearest = key;
  }
  return nearest;
}

const SURE_RADIUS = 0.35;
const PREDICTION_PULL = 0.16;
/** Frequencies are logarithmic; a letter this much rarer than the likeliest one gets no larger zone. */
const PREDICTION_RANGE = 60;

/** How far beyond its own border a key still wins, when it fits the word and the key under the finger does not. */
const OVERSHOOT = 0.3;

function keysNear(layout: Layout, point: Point, fits: (key: Key) => boolean): Key[] {
  return layout.keys.filter((key) => fits(key) && squaredGap(key, point) < OVERSHOOT ** 2);
}

/** The space bar when a tap just missed it: after a complete word, on a letter that cannot continue it. */
function missedSpace(layout: Layout, point: Point, next: Map<string, number>, hit: Key): Key | undefined {
  return next.has(hit.label) ? undefined : keysNear(layout, point, ({ kind }) => kind === 'space')[0];
}

/** Near its border, a likely letter wins over each of these keys. */
const YIELDING: KeyKind[] = ['shift', 'back', 'space', 'layer', 'action'];

/**
 * The key for a tap while a word is typed. Near a border, the likelier next letter gets the larger zone, also against
 * shift, backspace, the space bar, 123 and the action key. After a complete word the space bar has the larger zone.
 */
export function aimedKey(layout: Layout, point: Point, next: Map<string, number>, isFinished: boolean): Key {
  const hit = keyAt(layout, point);
  if (hit.kind === 'letter') return (isFinished ? missedSpace(layout, point, next, hit) : undefined) ?? letterKeyAt(layout, point, next);
  if (!YIELDING.includes(hit.kind) || (hit.kind === 'space' && isFinished)) return hit;
  const letters = keysNear(layout, point, ({ kind, label }) => kind === 'letter' && next.has(label));
  return letters.length === 0 ? hit : letterKeyAt({ ...layout, keys: letters }, point, next);
}

/** The letter key for a tap; near a border, the likelier next letter gets the larger zone. */
export function letterKeyAt(layout: Layout, point: Point, next: Map<string, number>): Key {
  const distance = (key: Key): number => {
    const center = centerOf(key);
    return (center.x - point.x) ** 2 + (center.y - point.y) ** 2;
  };
  const hit = keyAt(layout, point);
  if (hit.kind !== 'letter' || distance(hit) < SURE_RADIUS ** 2) return hit;
  const likeliest = Math.max(0, ...next.values());
  const pull = (key: Key): number => {
    const likelihood = next.get(key.label);
    if (likelihood === undefined) return 0;
    return PREDICTION_PULL * Math.max(0, 1 - (likeliest - likelihood) / PREDICTION_RANGE);
  };
  let winner = hit;
  for (const key of layout.keys) {
    if (key.kind === 'letter' && distance(key) - pull(key) < distance(winner) - pull(winner)) winner = key;
  }
  return winner;
}
