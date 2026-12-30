import { noTouches } from './hotspots';
import type { TouchModel } from './hotspots';
import type { Language, Letters } from './languages';
import { chosenLanguages, LANGUAGE_CODES, LANGUAGES } from './languages';
import { arrangementsOf } from './layout';
import type { Icon } from './icons';
import { actionIcon, ICON_SETS, iconIn, SETTING_ICONS } from './icons';
import type { Counts, Day, Settings } from './settings';
import {
  ACTION_NAMES, BAR_NAMES, dayName, DELETE_NAMES, HAND_NAMES, HOLD_NAMES, LIFT_NAMES, recentDays, SIZE_NAMES, SPLIT_NAMES, SWIPE_NAMES, TONES, toned, VIBRATION_NAMES,
} from './settings';
import type { SettingName, SettingText, Texts } from './texts/texts';
import { themeTitle } from './texts/titles';
import type { ThemeName } from './theme';
import { KEY_LAYOUTS, paletteFor, SCHEME_NAMES, THEME_GROUPS, THEME_NAMES } from './theme';

/**
 * switch and choice: one of the options is chosen; open: a tap goes somewhere; info: only shown; word: a tap removes it.
 */
export type RowKind = 'switch' | 'choice' | 'open' | 'info' | 'word';

export interface Row {
  id: string;
  title: string;
  kind: RowKind;
  /** The chosen option, or what an info row says. */
  value: string;
  options: string[];
  /** What the row does, in a small line below it, or an empty text. */
  hint: string;
  icon: Icon | '';
  /** One for each option, or nothing where the options are only words. */
  pictures: Icon[];
}

export interface DayBar {
  label: string;
  value: number;
}

/** A theme as a small picture of its keys; an empty colour is not drawn. */
export interface Tile {
  id: string;
  title: string;
  isChosen: boolean;
  /** From the top to the bottom. */
  board: string[];
  key: string;
  special: string;
  accent: string;
  ink: string;
  radius: number;
}

export interface Section {
  title: string;
  /** A small chart above the rows, or nothing. */
  bars: DayBar[];
  rows: Row[];
  /** Pictures below the rows, side by side. */
  tiles?: Tile[];
}

/** The parts of a page that shows one of them at a time. */
export interface Tabs {
  names: string[];
  chosen: number;
}

/** A scrolling page in place of the keys. */
export interface Page {
  title: string;
  /** The row that the button at the top chooses. */
  back: string;
  sections: Section[];
  /** They stand in the place of the title. */
  tabs?: Tabs;
}

export const DONE = 'done';
export const OPEN_THEMES = 'themes';
export const OPEN_WORDS = 'words';
export const OPEN_STATISTICS = 'statistics';
export const OPEN_CLIPS = 'clips';
export const OPEN_PHRASES = 'phrases';
export const PIN_TEXT = 'pin text';
export const OPEN_LANGUAGES = 'languages';
export const OPEN_APP = 'app';
export const ADD_WORD = 'add word';
export const NEW_SHORTCUT = 'shortcut';
export const BACK_TO_SETTINGS = 'settings';
export const BACK_TO_EMOJI = 'emoji';
const WORD = 'word ';
const PHRASE = 'phrase ';
const THEME = 'theme ';
/** The row whose options are the tabs of the page. */
export const CHOOSE_TAB = 'tab';
const START = 'start ';

interface Choice {
  id: string;
  kind: 'switch' | 'choice';
  /** How many options there are. */
  count: number;
  title: (texts: Texts) => string;
  hint: (texts: Texts) => string;
  options: (texts: Texts) => string[];
  icon: Icon | '';
  pictures: (settings: Settings) => Icon[];
  chosen: (settings: Settings) => number;
  change: (settings: Settings, option: number) => Partial<Settings>;
}

type Switch = 'corrects' | 'capitalizes' | 'learnsWords' | 'readsPrevious' | 'numberRow' | 'periodKey' | 'touchZones' | 'highlightsRow' | 'popUps'
  | 'sound' | 'holdsShortcut' | 'suggestsNext';
type Level = 'swipeReach' | 'holdTime' | 'deleteSpeed' | 'size' | 'lift' | 'skinTone';
type Named = 'icons' | 'scheme' | 'keyLayout' | 'split' | 'hand' | 'bar' | 'vibration' | 'action';

function choiceOf(id: SettingName, count: number, chosen: Choice['chosen'], change: Choice['change']): Choice {
  return {
    id, count, kind: 'choice', chosen, change, icon: SETTING_ICONS[id], pictures: () => [],
    title: ({ settings }) => settings[id].title, hint: ({ settings }) => settings[id].hint, options: ({ settings }) => settings[id].options,
  };
}

function switchOf(id: Switch | 'learnsTouch' | 'pinsPhrases', change: (isOn: boolean) => Partial<Settings>): Choice {
  return { ...choiceOf(id, 2, (s) => (s[id] ? 1 : 0), (_s, option) => change(option === 1)), kind: 'switch', options: ({ offOn }) => offOn };
}

function flag(field: Switch): Choice {
  return switchOf(field, (isOn) => ({ [field]: isOn }));
}

/** A setting that is stored as the index of its option. */
function levelOf(field: Level, count: number): Choice {
  return choiceOf(field, count, (s) => s[field], (_s, option) => ({ [field]: option }));
}

/** A setting that is stored as one of these names. */
function nameOf<K extends Named>(field: K, names: Settings[K][]): Choice {
  return choiceOf(field, names.length, (s) => names.indexOf(s[field]), (_s, option) => ({ [field]: names[option] }));
}

/** Turns a language on with a letter layout, or off; the last language stays on. */
function languageOf(language: Language): Choice {
  const arrangements = arrangementsOf(language);
  return {
    id: `letters ${language}`, kind: 'choice', count: arrangements.length + 1, title: () => LANGUAGES[language].name, hint: () => '', icon: '', pictures: () => [],
    options: ({ offOn }) => [offOn[0], ...arrangements.map((name) => name.toUpperCase())],
    chosen: ({ letters }) => {
      const current = letters[language];
      return current === undefined ? 0 : arrangements.indexOf(current) + 1;
    },
    change: (s, option) => {
      const letters: Letters = { ...s.letters };
      if (option > 0) letters[language] = arrangements[option - 1];
      else delete letters[language];
      return chosenLanguages(letters).length > 0 ? { letters, hasChosenLanguage: true } : {};
    },
  };
}

/** Shown, or hidden with or without the action button in the bar. */
const BOTTOM_ROW: Choice = choiceOf(
  'bottomRow', 3, ({ bottomRow, barAction }) => (bottomRow ? 0 : barAction ? 1 : 2), (_s, option) => ({ bottomRow: option === 0, barAction: option < 2 }),
);

const LOOK: Choice[] = [
  { ...nameOf('icons', ICON_SETS), pictures: () => ICON_SETS.map((set) => iconIn(set, 'backspace')) },
  nameOf('keyLayout', KEY_LAYOUTS), nameOf('scheme', SCHEME_NAMES), levelOf('size', SIZE_NAMES.length), levelOf('lift', LIFT_NAMES.length),
  nameOf('hand', HAND_NAMES), flag('highlightsRow'), flag('popUps'),
];
const KEYS: Choice[] = [
  BOTTOM_ROW, { ...nameOf('action', ACTION_NAMES), pictures: ({ icons }) => ACTION_NAMES.map((action) => actionIcon(action, icons)) },
  flag('numberRow'), flag('periodKey'), nameOf('bar', BAR_NAMES), nameOf('split', SPLIT_NAMES),
];
const FEEL: Choice[] = [
  flag('sound'), nameOf('vibration', VIBRATION_NAMES), levelOf('swipeReach', SWIPE_NAMES.length), levelOf('holdTime', HOLD_NAMES.length),
  levelOf('deleteSpeed', DELETE_NAMES.length), flag('holdsShortcut'),
];
const TYPING: Choice[] = [
  flag('corrects'), flag('capitalizes'), flag('learnsWords'), flag('readsPrevious'), flag('touchZones'),
  switchOf('learnsTouch', (isOn) => ({ learnsTouch: isOn, touch: noTouches() })),
];
const EMOJI: Choice[] = [{ ...levelOf('skinTone', TONES.length), options: () => TONES.map((_, tone) => toned('👍', tone)) }];
const EXPERIMENTAL: Choice[] = [flag('suggestsNext'), switchOf('pinsPhrases', (isOn) => ({ pinsPhrases: isOn, sentences: [] }))];
const LANGUAGE_CHOICES: Choice[] = LANGUAGE_CODES.map(languageOf);
const CHOICES: Choice[] = [...LANGUAGE_CHOICES, ...LOOK, ...KEYS, ...FEEL, ...TYPING, ...EMOJI, ...EXPERIMENTAL];

function rowOf(settings: Settings, choice: Choice, texts: Texts): Row {
  const options = choice.options(texts);
  return {
    id: choice.id, title: choice.title(texts), hint: choice.hint(texts), kind: choice.kind, value: options[choice.chosen(settings)], options,
    icon: choice.icon, pictures: choice.pictures(settings),
  };
}

function open(id: string, { title, hint }: SettingText, value: string): Row {
  return { id, title, hint, kind: 'open', value, options: [], icon: '', pictures: [] };
}

/** A row of the settings that leads somewhere. */
function leads(id: string, name: SettingName, { settings }: Texts, value: string): Row {
  return { ...open(id, settings[name], value), icon: SETTING_ICONS[name] };
}

function bare(title: string): SettingText {
  return { title, hint: '', options: [] };
}

function info(title: string, value: string | number): Row {
  return { id: title, title, hint: '', kind: 'info', value: String(value), options: [], icon: '', pictures: [] };
}

const WEEK = 7;

/** The last seven days with their words, also those without any. */
function week(days: Day[], now: Date, { weekdays }: Texts): DayBar[] {
  const words = new Map(days.map((day) => [day.day, day.words]));
  return Array.from({ length: WEEK }, (_, at) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (WEEK - 1 - at));
    return { label: weekdays[date.getDay()], value: words.get(dayName(date)) ?? 0 };
  });
}

function share({ corrected, words }: Counts): string {
  return `${corrected} (${words === 0 ? 0 : Math.round((100 * corrected) / words)}%)`;
}

/** Where the user touches compared with the middle of the keys, in percent of a key. */
function aim({ all }: TouchModel, { statistics }: Texts): string {
  const percent = (value: number): number => Math.round(100 * Math.abs(value));
  return `${percent(all.x)}% ${all.x < 0 ? statistics.left : statistics.right}, ${percent(all.y)}% ${all.y < 0 ? statistics.high : statistics.low}`;
}

function summary(settings: Settings, now: Date, texts: Texts): Section {
  const { statistics } = texts;
  const bars = week(settings.days, now, texts);
  return {
    title: statistics.week, bars,
    rows: [
      info(statistics.today, bars[WEEK - 1].value), info(statistics.allWords, settings.counts.words), info(statistics.corrected, share(settings.counts)),
      open(OPEN_STATISTICS, bare(statistics.all), ''),
    ],
  };
}

function experiments(settings: Settings, texts: Texts): Section {
  const list = leads(OPEN_PHRASES, 'phrases', texts, String(settings.phrases.length));
  const rows = EXPERIMENTAL.map((choice) => rowOf(settings, choice, texts));
  return { title: texts.sections.experimental, bars: [], rows: settings.pinsPhrases || settings.phrases.length > 0 ? [...rows, list] : rows };
}

export function settingsPage(settings: Settings, learned: number, now: Date, texts: Texts, opensApp: boolean): Page {
  const { sections, settings: rows } = texts;
  const section = (title: string, choices: Choice[], more: Row[]): Section =>
    ({ title, bars: [], rows: [...more, ...choices.map((choice) => rowOf(settings, choice, texts))] });
  return {
    title: texts.settingsTitle, back: DONE,
    sections: [
      summary(settings, now, texts),
      section(sections.look, LOOK, [leads(OPEN_THEMES, 'theme', texts, themeTitle(settings.theme, texts))]),
      section(sections.keys, KEYS, [leads(OPEN_LANGUAGES, 'languages', texts, chosenLanguages(settings.letters).map((code) => LANGUAGES[code].name).join(', '))]),
      section(sections.touch, FEEL, []),
      section(sections.typing, TYPING, []),
      section(sections.emoji, EMOJI, []),
      section(sections.own, [], [
        leads(NEW_SHORTCUT, 'shortcut', texts, ''), leads(OPEN_WORDS, 'words', texts, String(learned)), leads(OPEN_CLIPS, 'clips', texts, String(settings.clips.length)),
        opensApp ? leads(OPEN_APP, 'feedback', texts, '') : { ...info(rows.feedback.title, ''), hint: rows.feedback.hint, icon: SETTING_ICONS.feedback },
      ]),
      experiments(settings, texts),
    ],
  };
}

/** The sections of settingsPage on each tab, the most used first. */
const SETTING_TABS = [[1], [2], [3], [4], [6, 5, 7], [0]];

/** One part of the settings; a part of one section has its name on the tab. */
export function settingsTab(page: Page, chosen: number, { sections, statistics, statisticsTitle }: Texts): Page {
  const names = [sections.look, sections.keys, sections.touch, sections.typing, statistics.words, statisticsTitle];
  const shown = SETTING_TABS[chosen].map((at) => page.sections[at]);
  return { ...page, tabs: { names, chosen }, sections: shown.length > 1 ? shown : [{ ...shown[0], title: '' }] };
}

/** One group of themes, each in its own colours. */
export function themesPage(settings: Settings, chosen: number, isSystemDark: boolean, texts: Texts): Page {
  const names = THEME_GROUPS.map(({ title }) => texts.themeGroups[title]);
  const tiles = THEME_GROUPS[chosen].names.map((theme): Tile => {
    const { board, key, special, agent, agentInk, ink, radius } = paletteFor({ ...settings, theme, keyLayout: 'theme' }, isSystemDark);
    return { id: THEME + theme, title: themeTitle(theme, texts), isChosen: theme === settings.theme, board, key, special, accent: agent === '' ? agentInk : agent, ink, radius };
  });
  return { title: texts.settings.theme.title, back: DONE, tabs: { names, chosen }, sections: [{ title: '', bars: [], rows: [], tiles }] };
}

/** The theme of a picture on the page of themes. */
export function themeOf(id: string): ThemeName | undefined {
  return THEME_NAMES.find((name) => id === THEME + name);
}

export function statisticsPage(settings: Settings, learned: number, now: Date, texts: Texts): Page {
  const { counts, days, touch } = settings;
  const { statistics } = texts;
  const bars = week(days, now, texts);
  const best = Math.max(0, ...recentDays(days, now).map(({ words }) => words));
  return {
    title: texts.statisticsTitle, back: BACK_TO_SETTINGS,
    sections: [
      { title: statistics.week, bars, rows: [info(statistics.lastWeek, bars.reduce((sum, { value }) => sum + value, 0)), info(statistics.best, best)] },
      {
        title: statistics.start, bars: [],
        rows: [
          info(statistics.words, counts.words), info(statistics.corrected, share(counts)), info(statistics.letters, counts.letters),
          info(statistics.deleted, counts.deletedWords), info(statistics.shortcuts, counts.shortcuts), info(statistics.emoji, counts.emoji),
          info(statistics.learned, learned), info(statistics.aim, aim(touch, texts)),
        ],
      },
      { title: statistics.onlyNumbers, bars: [], rows: [] },
    ],
  };
}

export function languagesPage(settings: Settings, texts: Texts): Page {
  const rows = LANGUAGE_CHOICES.map((choice) => rowOf(settings, choice, texts));
  return { title: texts.settings.languages.title, back: BACK_TO_SETTINGS, sections: [{ title: texts.nextLanguage, bars: [], rows }] };
}

/** The first question of the keyboard; size says how much the language of the phone has to fetch. */
export function startPage(language: Language, size: string, { start }: Texts): Page {
  const row = (code: Language, value: string): Row => open(START + code, bare(LANGUAGES[code].name), value);
  return { title: start.title, back: `${START}en`, sections: [{ title: start.hint, bars: [], rows: [row(language, size), row('en', '')] }] };
}

/** The language of a row on the first page. */
export function startLanguageOf(id: string): Language | undefined {
  return LANGUAGE_CODES.find((code) => id === START + code);
}

const MARKS = /[\u0300-\u036f]/g;
/** Letters that Unicode does not take apart into a plain letter and a mark. */
const PLAIN_LETTERS: Record<string, string> = { ł: 'l', ø: 'o', œ: 'oe', æ: 'ae', ı: 'i', ß: 'ss', đ: 'd' };

/** Words by their letters, whatever their accents and capitals; the JavaScript of the Android app has no Intl. */
function alphabetical(words: string[]): string[] {
  const lettersOf = (word: string): string => word.normalize('NFD').replace(MARKS, '').toLowerCase().replace(/[łøœæıßđ]/g, (letter) => PLAIN_LETTERS[letter]);
  const plain = words.map((word) => ({ word, letters: lettersOf(word) }));
  const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return plain.sort((a, b) => order(a.letters, b.letters) || order(a.word, b.word)).map(({ word }) => word);
}

/** A row whose tap removes what it shows. */
function removable(prefix: string, title: string): Row {
  return { id: prefix + title, title, kind: 'word', value: '', options: [], hint: '', icon: '', pictures: [] };
}

/** The pinned phrases, newest first. */
export function phrasesPage(phrases: string[], { settings, phrases: texts }: Texts): Page {
  const list: Section = { title: phrases.length > 0 ? texts.tapToRemove : texts.none, bars: [], rows: phrases.map((phrase) => removable(PHRASE, phrase)) };
  return { title: settings.phrases.title, back: BACK_TO_SETTINGS, sections: [{ title: '', bars: [], rows: [open(PIN_TEXT, { ...bare(texts.add), hint: texts.addHint }, '')] }, list] };
}

/** The phrase of a row on the page of phrases. */
export function phraseOf(id: string): string | undefined {
  return id.startsWith(PHRASE) ? id.slice(PHRASE.length) : undefined;
}

/** The user's dictionary by first letter. */
export function wordsPage(words: string[], texts: Texts): Page {
  const title = words.length > 0 ? texts.tapToForget : texts.noWords;
  const groups = new Map<string, Row[]>();
  for (const word of alphabetical(words)) {
    const letter = word.charAt(0).toUpperCase();
    const row = removable(WORD, word);
    const group = groups.get(letter);
    if (group === undefined) groups.set(letter, [row]);
    else group.push(row);
  }
  const letters = [...groups].map(([letter, rows]): Section => ({ title: letter, bars: [], rows }));
  return { title: texts.settings.words.title, back: BACK_TO_SETTINGS, sections: [{ title, bars: [], rows: [open(ADD_WORD, bare(texts.addWord), '')] }, ...letters] };
}

/** The word of a row on the page of the dictionary. */
export function wordOf(id: string): string | undefined {
  return id.startsWith(WORD) ? id.slice(WORD.length) : undefined;
}

/** The settings after an option of a row was chosen, or undefined for a row that is no setting. */
export function changed(settings: Settings, id: string, option: number): Settings | undefined {
  const choice = CHOICES.find((candidate) => candidate.id === id);
  if (choice === undefined || option < 0 || option >= choice.count) return undefined;
  return { ...settings, ...choice.change(settings, option) };
}
