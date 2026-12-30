import type { Language, Letters } from './languages';
import { chosenLanguages, LANGUAGE_CODES, LANGUAGES, USUAL_LETTERS } from './languages';
import type { Shape } from './layout';
import { arrangementsOf } from './layout';
import type { Feel } from './gesture';
import { NORMAL_FEEL } from './gesture';
import { TONED } from './emoji';
import type { TouchModel } from './hotspots';
import { noTouches } from './hotspots';
import type { OwnPair } from './ownPairs';
import type { Habits } from './session';
import type { Look } from './theme';
import type { IconSet } from './icons';
import { ICON_SETS } from './icons';
import { KEY_LAYOUTS, SCHEME_NAMES, THEME_NAMES } from './theme';

export type EditAction = 'selectAll' | 'cut' | 'copy' | 'paste';
const EDIT_ACTIONS: EditAction[] = ['selectAll', 'cut', 'copy', 'paste'];
export type Shortcut =
  | { kind: 'text'; text: string }
  | { kind: 'action'; action: EditAction }
  | { kind: 'undo' };
/** What the bar above the keys shows. */
export type Bar = 'suggestions' | 'shortcuts' | 'off';
export const BAR_NAMES: Bar[] = ['suggestions', 'shortcuts', 'off'];
export type Split = 'auto' | 'on' | 'off';
export const SPLIT_NAMES: Split[] = ['auto', 'on', 'off'];
export type Hand = 'both' | 'left' | 'right';
export const HAND_NAMES: Hand[] = ['left', 'both', 'right'];
export type Vibration = 'off' | 'light' | 'medium' | 'strong';
export const VIBRATION_NAMES: Vibration[] = ['off', 'light', 'medium', 'strong'];
/** What the action button does. */
export type ActionName = 'agent' | 'enter' | 'emoji' | 'symbols' | 'undo' | 'language' | 'clipboard' | 'dictionary' | 'settings' | 'hide';
export const ACTION_NAMES: ActionName[] = ['agent', 'enter', 'emoji', 'symbols', 'undo', 'language', 'clipboard', 'dictionary', 'settings', 'hide'];

/** The words of one day, named as in "2026-12-28". */
export interface Day {
  day: string;
  words: number;
}

/** What the statistics count; no text is kept. */
export interface Counts {
  letters: number;
  words: number;
  corrected: number;
  deletedWords: number;
  shortcuts: number;
  emoji: number;
}

export interface Settings extends Look, Habits {
  icons: IconSet;
  /** Indexes into SWIPE_LENGTHS, HOLD_TIMES and DELETE_SPEEDS. */
  swipeReach: number;
  holdTime: number;
  deleteSpeed: number;
  /** Where the shell keeps the user's own background picture, or empty. */
  photo: string;
  /** Pasted texts, newest first. */
  clips: string[];
  letters: Letters;
  /** The language that is written now, one of those in letters. */
  language: Language;
  /** False until a swipe to the right or the space bar corrected a word. */
  hasSwiped: boolean;
  /** False until the user chooses a language, in the first question or in the settings. */
  hasChosenLanguage: boolean;
  /** The row with 123, the space bar and the action button. */
  bottomRow: boolean;
  /** Without the bottom row the action button is in the bar. */
  barAction: boolean;
  action: ActionName;
  sound: boolean;
  vibration: Vibration;
  numberRow: boolean;
  periodKey: boolean;
  /** Holding a key with a shortcut uses it; other keys still move the cursor. */
  holdsShortcut: boolean;
  split: Split;
  hand: Hand;
  bar: Bar;
  touchZones: boolean;
  /** Learns where this person touches the keys. */
  learnsTouch: boolean;
  touch: TouchModel;
  /** An index into SIZES. */
  size: number;
  highlightsRow: boolean;
  popUps: boolean;
  /** 0 is the yellow default, 1 to 5 are the skin tones from light to dark. */
  skinTone: number;
  /** Extra space under the keys: 0, 1 or 2 steps. */
  lift: number;
  shortcuts: Record<string, Shortcut>;
  /** The last used emoji without their skin tone, newest first. */
  emojis: string[];
  counts: Counts;
  /** The last days with words, oldest first. */
  days: Day[];
  /** What the session learned about the user's next words. */
  ownPairs: OwnPair[];
  /** How often the user kept words that the keyboard did not know. */
  ownUses: OwnPair[];
  /** Offers phrases that the user pinned, and to pin a sentence that is sent often. */
  pinsPhrases: boolean;
  /** Pinned phrases, newest first. */
  phrases: string[];
  /** The hashes of sentences that were sent, and how often. */
  sentences: OwnPair[];
}

export interface Screen {
  width: number;
  height: number;
  halfFolded: boolean;
}

export function isSameScreen(a: Screen, b: Screen): boolean {
  return a.width === b.width && a.height === b.height && a.halfFolded === b.halfFolded;
}

export interface PanelShape extends Shape {
  rowHeight: number;
}

const EMOJIS = '😂 ❤️ 😊 👍 🙏 😍 😭 🎉 🔥 😅 👏 💪 🤔 😘 🙌 👋 ✨ 😎 🥰 👌 🙈 ☕ 🚀 ✅'.split(' ');
export const TONES = ['', '🏻', '🏼', '🏽', '🏾', '🏿'];
const MOST_RECENT_EMOJI = 32;
const MOST_DAYS = 30;
const LIFT_STEP = 24;
/** Screens from this width in vp have room for two halves and more columns. */
export const WIDE = 600;
/** The height of the bar above the keys, which is lower where it is turned off or the screen has little room. */
const STRIP_HEIGHT = 48;
const LOW_STRIP_HEIGHT = 30;
const SHORT_SCREEN = 480;
/** The letters may cover this much of a low screen, such as a phone on its side or a small cover screen. */
const TALLEST_LETTERS = 0.55;
/** HarmonyOS allows a keyboard this much of the screen height. */
export const TALLEST_PANEL = 0.7;
/** Space below the keys for the system's navigation bar, in vp. */
export const NAVIGATION_SPACE = 28;
const SIZES: { name: string; scale: number }[] = [
  { name: 'tiny', scale: 0.8 }, { name: 'small', scale: 0.9 }, { name: 'normal', scale: 1 }, { name: 'large', scale: 1.12 }, { name: 'huge', scale: 1.25 },
];
const SWIPE_LENGTHS = [
  { name: 'normal', distance: NORMAL_FEEL.swipeDistance }, { name: 'long', distance: 36 }, { name: 'very long', distance: 44 },
];
const HOLD_TIMES = [
  { name: 'short', time: 220 }, { name: 'normal', time: NORMAL_FEEL.holdMilliseconds }, { name: 'long', time: 480 },
];
const DELETE_SPEEDS = [
  { name: 'slow', firstPause: 400, shortestPause: 400 },
  { name: 'normal', firstPause: NORMAL_FEEL.firstPause, shortestPause: NORMAL_FEEL.shortestPause },
  { name: 'fast', firstPause: 240, shortestPause: 70 },
];
export const SIZE_NAMES: string[] = SIZES.map(({ name }) => name);
export const SWIPE_NAMES: string[] = SWIPE_LENGTHS.map(({ name }) => name);
export const HOLD_NAMES: string[] = HOLD_TIMES.map(({ name }) => name);
export const DELETE_NAMES: string[] = DELETE_SPEEDS.map(({ name }) => name);
export const LIFT_NAMES = ['low', 'middle', 'high'];
const LETTER_ROWS = 3;
const SPLIT_KEY_WIDTH = 62;

export function defaultSettings(): Settings {
  return {
    theme: 'teal',
    keyLayout: 'theme',
    icons: 'line',
    scheme: 'auto',
    hue: 180,
    photo: '',
    corrects: true,
    capitalizes: true,
    learnsWords: true,
    readsPrevious: true,
    suggestsNext: false,
    swipeReach: 0,
    holdTime: 1,
    deleteSpeed: 1,
    clips: [],
    letters: USUAL_LETTERS,
    language: 'en',
    hasChosenLanguage: false,
    hasSwiped: false,
    bottomRow: true,
    barAction: true,
    action: 'enter',
    sound: true,
    vibration: 'light',
    numberRow: false,
    periodKey: false,
    holdsShortcut: false,
    split: 'auto',
    hand: 'both',
    bar: 'suggestions',
    touchZones: true,
    learnsTouch: true,
    touch: noTouches(),
    size: 2,
    highlightsRow: true,
    popUps: true,
    skinTone: 0,
    lift: 0,
    shortcuts: {
      a: { kind: 'action', action: 'selectAll' },
      x: { kind: 'action', action: 'cut' },
      c: { kind: 'action', action: 'copy' },
      v: { kind: 'action', action: 'paste' },
      z: { kind: 'undo' },
      l: { kind: 'text', text: '😂' },
      h: { kind: 'text', text: '❤️' },
    },
    emojis: EMOJIS,
    counts: { letters: 0, words: 0, corrected: 0, deletedWords: 0, shortcuts: 0, emoji: 0 },
    days: [],
    ownPairs: [],
    ownUses: [],
    pinsPhrases: false,
    phrases: [],
    sentences: [],
  };
}

function isKnown(shortcut: Shortcut): boolean {
  return shortcut.kind === 'action' ? EDIT_ACTIONS.includes(shortcut.action) : ['undo', 'text'].includes(shortcut.kind);
}

function known<T>(value: T, values: T[], usual: T): T {
  return values.includes(value) ? value : usual;
}

function knownIndex(index: number, names: string[], usual: number): number {
  return known(index, names.map((_, i) => i), usual);
}

/** A language keeps its place with its usual letters when its arrangement is unknown. */
function knownLetters(letters: Letters): Letters {
  const read: Letters = {};
  for (const code of LANGUAGE_CODES) {
    const stored = letters[code];
    if (stored !== undefined) read[code] = known(stored, arrangementsOf(code), LANGUAGES[code].letters);
  }
  return chosenLanguages(read).length > 0 ? read : USUAL_LETTERS;
}

/** Reads stored settings, also of a later version: missing and unknown choices get their defaults. A record without hasSwiped has the agent only because it was the default. */
export function parseSettings(stored: string): Settings {
  if (stored.length === 0) return defaultSettings();
  const usual = defaultSettings();
  const read = JSON.parse(stored) as Partial<Settings> | null;
  if (read === null) return usual;
  const settings: Settings = { ...usual, hasChosenLanguage: true, hasSwiped: true, ...read };
  const shortcuts = Object.entries(settings.shortcuts).filter(([, shortcut]) => isKnown(shortcut));
  return withChosenLanguage({
    ...settings,
    theme: known(settings.theme, THEME_NAMES, usual.theme),
    keyLayout: known(settings.keyLayout, KEY_LAYOUTS, 'theme'),
    icons: known(settings.icons, ICON_SETS, usual.icons),
    scheme: known(settings.scheme, SCHEME_NAMES, usual.scheme),
    split: known(settings.split, SPLIT_NAMES, usual.split),
    hand: known(settings.hand, HAND_NAMES, usual.hand),
    bar: known(settings.bar, BAR_NAMES, usual.bar),
    lift: knownIndex(settings.lift, LIFT_NAMES, usual.lift),
    action: known(settings.action, ACTION_NAMES.filter((name) => name !== 'agent' || read.hasSwiped !== undefined), usual.action),
    vibration: known(settings.vibration, VIBRATION_NAMES, usual.vibration),
    skinTone: knownIndex(settings.skinTone, TONES, usual.skinTone),
    size: knownIndex(settings.size, SIZE_NAMES, usual.size),
    swipeReach: knownIndex(settings.swipeReach, SWIPE_NAMES, usual.swipeReach),
    holdTime: knownIndex(settings.holdTime, HOLD_NAMES, usual.holdTime),
    deleteSpeed: knownIndex(settings.deleteSpeed, DELETE_NAMES, usual.deleteSpeed),
    letters: knownLetters(settings.letters),
    shortcuts: Object.fromEntries(shortcuts),
  });
}

/** The settings after the user chose the first language, which is on beside English. */
export function startedIn(settings: Settings, language: Language): Settings {
  const letters = { [language]: LANGUAGES[language].letters, ...settings.letters };
  return { ...settings, hasChosenLanguage: true, language, letters };
}

/** A language that is unknown or turned off gives way to the first one that is on. */
export function withChosenLanguage(settings: Settings): Settings {
  const chosen = chosenLanguages(settings.letters);
  return chosen.includes(settings.language) ? settings : { ...settings, language: chosen[0] };
}

export function toned(emoji: string, skinTone: number): string {
  if (skinTone === 0 || !TONED.has(emoji)) return emoji;
  const [first, ...rest] = [...emoji];
  // A tone takes the place of the mark that asks for a coloured picture.
  return first + TONES[skinTone] + rest.join('').replace(/^\uFE0F/, '');
}

export function withRecentEmoji(settings: Settings, emoji: string): Settings {
  return { ...settings, emojis: [emoji, ...settings.emojis.filter((other) => other !== emoji)].slice(0, MOST_RECENT_EMOJI) };
}

function two(value: number): string {
  return String(value).padStart(2, '0');
}

export function dayName(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The days among the last 30 calendar days, with today as the last one. */
export function recentDays(days: Day[], now: Date): Day[] {
  const first = dayName(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (MOST_DAYS - 1)));
  return days.filter(({ day }) => day >= first);
}

/** Counts a word for its day; a clock that was wrong can give later days, so the list also has a longest length. */
export function withWord(days: Day[], now: Date): Day[] {
  const day = dayName(now);
  const recent = recentDays(days, now);
  if (recent.some((known) => known.day === day)) return recent.map((known) => (known.day === day ? { day, words: known.words + 1 } : known));
  return [...recent, { day, words: 1 }].slice(-MOST_DAYS);
}

function isSplit(split: Split, screen: Screen): boolean {
  if (split !== 'auto') return split === 'on';
  const standsOnTable = screen.halfFolded && screen.height > screen.width;
  return screen.width >= WIDE && !standsOnTable;
}

/** The rows of the letter board, which all other boards share the height of. */
export function letterRows({ bottomRow, numberRow }: Shape): number {
  return LETTER_ROWS + (bottomRow ? 1 : 0) + (numberRow ? 1 : 0);
}

export function stripHeight({ bar }: Settings, { height }: Screen): number {
  return bar === 'off' || height < SHORT_SCREEN ? LOW_STRIP_HEIGHT : STRIP_HEIGHT;
}

/** Chooses split and row height for the screen: unfolded, folded, half folded or landscape. */
export function panelShape(settings: Settings, screen: Screen): PanelShape {
  const columns = isSplit(settings.split, screen) ? Math.round(screen.width / SPLIT_KEY_WIDTH) : 0;
  const { bottomRow, numberRow, periodKey, letters } = settings;
  const shape = { columns, bottomRow, numberRow, periodKey, letters };
  const rows = letterRows(shape);
  const room = Math.floor((screen.height * TALLEST_LETTERS - stripHeight(settings, screen)) / rows);
  return { ...shape, rowHeight: Math.min((screen.halfFolded ? 64 : 52) * SIZES[settings.size].scale, room) };
}

/** The row height of the largest key height that the user can choose on this screen. */
export function tallestRow(settings: Settings, screen: Screen): number {
  return Math.max(...SIZES.map((_, size) => panelShape({ ...settings, size }, screen).rowHeight));
}

/** The free space under the keys: what the user chose, as far as the screen has room above the board. */
export function liftHeight(settings: Settings, screen: Screen, boardHeight: number): number {
  const room = screen.height * TALLEST_PANEL - NAVIGATION_SPACE - stripHeight(settings, screen) - boardHeight;
  return Math.max(0, Math.min(settings.lift * LIFT_STEP, Math.floor(room)));
}

export function feelOf({ swipeReach, holdTime, deleteSpeed }: Settings): Feel {
  const { firstPause, shortestPause } = DELETE_SPEEDS[deleteSpeed];
  return { swipeDistance: SWIPE_LENGTHS[swipeReach].distance, holdMilliseconds: HOLD_TIMES[holdTime].time, firstPause, shortestPause };
}

const MOST_CLIPS = 7;
const LONGEST_CLIP = 500;

/** Puts a pasted text first; the oldest one leaves a full list. */
export function withClip(settings: Settings, text: string): Settings {
  if (text.trim().length === 0 || text.length > LONGEST_CLIP) return settings;
  return { ...settings, clips: [text, ...settings.clips.filter((clip) => clip !== text)].slice(0, MOST_CLIPS) };
}
