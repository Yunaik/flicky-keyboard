import type { Direction, Gesture, Schedule } from './gesture';
import { GestureReader } from './gesture';
import type { Face, FaceSettings } from './faces';
import { actionFace, facesOf, shorten, shortcutLabel } from './faces';
import type { Scene } from './faces';
import type { MeantTouch } from './hotspots';
import { meantPoint, withTouches } from './hotspots';
import { shifted } from './casing';
import type { Download } from './downloads';
import { downloadsOf, megabytes } from './downloads';
import type { Language } from './languages';
import { chosenLanguages, LANGUAGES } from './languages';
import { actionIcon, EMOJI_ICONS } from './icons';
import type { Bar, Lean, Place, Tool } from './bar';
import { placesOf } from './bar';
import { kept } from './kept';
import { canCount, hasPhrase, isPhrase, stopsOf, withPhrase } from './phrases';
import { hashOf, hasMost, timesOf, withMost, withPair } from './ownPairs';
import type { Key, KeyKind, Layout, Point } from './layout';
import { aimedKey, centerOf, emojiLayout, gridLayout, keyAt, letterLayout, moreSymbolLayout, symbolLayout } from './layout';
import type { Page } from './page';
import {
  ADD_WORD, BACK_TO_EMOJI, BACK_TO_SETTINGS, changed, CHOOSE_TAB, DONE, languagesPage, NEW_SHORTCUT, OPEN_APP, OPEN_CLIPS, OPEN_LANGUAGES, OPEN_PHRASES, PIN_TEXT, phraseOf, phrasesPage, OPEN_STATISTICS, OPEN_THEMES, OPEN_WORDS, settingsPage, settingsTab, startLanguageOf, startPage, statisticsPage, themeOf, themesPage, wordOf, wordsPage,
} from './page';
import type { OwnPair } from './ownPairs';
import type { Commit, DictionaryChange, Edit, Session } from './session';
import { isWord } from './session';
import type { Choice, Options } from './written';
import { chosenWord } from './written';
import type { ActionName, Counts, EditAction, PanelShape, Screen, Settings, Shortcut, Vibration } from './settings';
import {
  ACTION_NAMES, feelOf, isSameScreen, letterRows, liftHeight, NAVIGATION_SPACE, panelShape, recentDays, startedIn, stripHeight, TALLEST_PANEL, tallestRow, toned, WIDE, withChosenLanguage, withClip, withRecentEmoji, withWord,
} from './settings';
import { findEmoji } from './emojiSearch';
import type { FetchProblem, Labels, NoticeName, Texts } from './texts/texts';
import { filled } from './texts/texts';
import { themeTitle } from './texts/titles';
import type { Palette, Sheet, ThemeName } from './theme';
import { barColors, groupOf, HUE_STEP, paletteFor, sheetOf } from './theme';

/** The app side of the keyboard: a HarmonyOS input client or a test field. */
export interface Host {
  edit(edit: Edit): void;
  act(action: EditAction): void;
  /** Negative steps move the cursor left. */
  moveCursor(steps: number): void;
  enter(): void;
  hide(): void;
  switchKeyboard(): void;
  save(settings: Settings): void;
  now(): Date;
  /** Lets the user pick a background; the shell answers with photoChosen. */
  choosePhoto(): void;
  /** Opens the app of the keyboard. Absent on iOS and HarmonyOS, which may refuse that. */
  openApp?(): void;
  /** Reads the clipboard after a touch on Paste; the shell answers with pasted. */
  paste(): void;
  vibrate(strength: Strength): void;
  click(sound: Click): void;
  /** The first text field asks for this language or English; without it nothing is asked. */
  readonly phoneLanguage?: Language;
  /** Fetches and stores files with words; the shell answers with wordsArrived or wordsFailed. */
  fetchWords(downloads: Download[]): void;
}

export type Strength = Exclude<Vibration, 'off'>;
/** The sounds that a key can make. */
export type Click = 'letter' | 'delete' | 'other';

/** The keys on which a swipe to the left goes on deleting. */
const SWEPT: Key['kind'][] = ['letter', 'space', 'extra'];

export type Layer = 'letters' | 'symbols' | 'moreSymbols' | 'emoji' | 'settings' | 'themes' | 'clips' | 'words' | 'phrases' | 'statistics' | 'languages' | 'characters' | 'start';

/** What the emoji panel shows besides the groups of emoji. */
export interface EmojiPanel {
  /** The last used emoji without their skin tone. */
  recent: string[];
  skinTone: number;
  /** The group at the top of the grid: 0 for the last used emoji, then those of emoji.ts. */
  group: number;
  /** Grows with each tap on the key of a group, which scrolls the grid to it. */
  jumps: number;
  grid: Grid;
}

/** The place for the emoji among the keys, in vp from the left end and the first row of the board. */
export interface Grid {
  left: number;
  width: number;
  height: number;
}

/** The action button at the right end of the bar; touches on it have a negative y. */
export interface ActionButton {
  face: Face;
  width: number;
  isPressed: boolean;
}

/** The enlarged letter above the finger, in vp from the top left of the board; it may reach into the bar. */
export interface PopUp {
  label: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The field at the top of the strip that shows what the user looks for; the strip has the found emoji below it. */
export interface SearchField {
  text: string;
  height: number;
}

/** Everything the screen draws; sizes are in vp, left and right are free space beside the keys. */
export interface View {
  palette: Palette;
  sheet: Sheet;
  /** The user's background picture, for palettes with the "photo" backdrop. */
  photo: string;
  layout: Layout;
  /** One face for each key of the layout. */
  faces: Face[];
  pressed: Key | null;
  /** Words to choose from, or the labels of shortcuts with no chosen one. */
  options: Options;
  notice: string;
  /** What the bar above the keys shows, from the options, the notice and the finger. */
  bar: Place[];
  popUp: PopUp | null;
  left: number;
  right: number;
  stripHeight: number;
  boardHeight: number;
  /** The row with the darker strip behind it, or -1. */
  bandRow: number;
  lift: number;
  /** Only without a bottom row, which otherwise has this button. */
  action: ActionButton | null;
  /** A scrolling page; it covers the bar and the keys, whose layout is empty then, unless it has a height above them. */
  page: Page | null;
  pageHeight: number;
  /** The emoji beside the keys of their panel; the bar has the name of their group. */
  emoji: EmojiPanel | null;
  search: SearchField | null;
  labels: Labels;
}

const REPEAT_MILLISECONDS = 55;
/** Slower than letters, because an emoji is harder to write again. */
const DELETE_MILLISECONDS = 90;
/** How often the keyboard looks whether a search has ended. */
const SEARCH_MILLISECONDS = 4;
const ONE_HAND_SPACE = 0.2;
const BOX_ROW_HEIGHT = 44;
const BOX_GAP = 3;
/** Pages and boxes may cover this much of the screen. */
const TALLEST_BOARD = 0.58;
const BOX_LAYERS: Layer[] = ['clips', 'characters'];
/** The layers with places that belong to no key. */
const GAP_LAYERS: Layer[] = [...BOX_LAYERS, 'emoji'];
/** The height that the pages take when the screen has room. */
const PANEL_HEIGHTS: Partial<Record<Layer, number>> = { settings: 460, words: 460, phrases: 460, statistics: 460, languages: 460, themes: 460, start: 360 };
/** Pages whose settings change the keys; they stand above the keys on a screen with room for them. */
const PREVIEW_LAYERS: Layer[] = ['settings', 'languages', 'themes', 'start'];
const TALLEST_PAGE = 360;
/** Has two rows. */
const TALLEST_START_PAGE = 230;
const SHORTEST_PAGE = 180;
const LOWEST_PREVIEW_ROW = 28;
const SEARCH_FIELD_HEIGHT = 40;
const FOUND_HEIGHT = 46;
const MOST_FOUND = 8;
const EMPTY: Layout = { columns: 1, rows: 1, keys: [] };
const ACTION_WIDTH = 52;
const ACTION_KEY: Key = { kind: 'action', label: 'action', x: 0, y: 0, w: 1 };
const MARKS = ['.', ',', '?', '!', ':', ';', '-', '…'];
const POP_UP_HEIGHT = 44;
const POP_UP_WIDTH = 44;
const MOST_BAR_SHORTCUTS = 6;
/** The layers that write into the text field, in the order of swipes to the right on shift. */
const TYPING_LAYERS: Layer[] = ['letters', 'symbols', 'moreSymbols'];
/** The keys that change what the other keys write. */
const TURNS_KEYS: KeyKind[] = ['layer', 'page'];
const NEEDS_KEY: Gesture['type'][] = ['press', 'tap', 'swipe', 'hold'];
const ENDS_PRESS: Gesture['type'][] = ['swipe', 'twoFingers', 'release'];
/** The gestures that mean the key aimed at; the others mean the key under the finger. */
const TOUCHES: Gesture['type'][] = ['press', 'tap'];
/** What another finger does with these comes after the mark of the held full stop key. */
const EDITS_TEXT: KeyKind[] = ['letter', 'digit', 'extra', 'period', 'space', 'back'];
/** The gestures that vibrate when they take effect; every touch vibrates when it goes down. */
const FELT: Gesture['type'][] = ['press', 'swipe', 'twoFingers', 'hold', 'raise'];
const CLICKS: Partial<Record<KeyKind, Click>> = { letter: 'letter', digit: 'letter', period: 'letter', back: 'delete' };
/** The rows of the settings that open another panel. */
const PANELS: Partial<Record<string, Layer>> = {
  [OPEN_THEMES]: 'themes', [OPEN_WORDS]: 'words', [OPEN_STATISTICS]: 'statistics', [OPEN_CLIPS]: 'clips', [OPEN_PHRASES]: 'phrases', [OPEN_LANGUAGES]: 'languages', [BACK_TO_SETTINGS]: 'settings',
  [BACK_TO_EMOJI]: 'emoji', [DONE]: 'letters',
};
const PASTE = 'Paste';
const DONE_BOX: { kind: KeyKind; label: string } = { kind: 'setting', label: 'Done' };
/** The actions that work while a new shortcut waits for its key. */
const KEEPS_TEXT: ActionName[] = ['emoji', 'symbols', 'language', 'clipboard', 'dictionary', 'settings', 'hide'];
const THEME_HINTS: Partial<Record<ThemeName, NoticeName>> = { color: 'nextColour', photo: 'nextPhoto' };
/** What the bar offers without a word; none of these has a key of its own. */
const TOOLS: ActionName[] = ['emoji', 'undo', 'clipboard', 'settings'];
const SHOWN_OPTIONS = 3;
const NO_OPTIONS: Options = { words: [], index: 0 };
/** After these a file is asked for again when the user chooses its language or the keyboard starts anew. */
const MOST_FAILURES = 3;
const FLASH_MILLISECONDS = 1500;
const CORRECTION_MILLISECONDS = 900;
/** The width of a letter at the smallest size that is easy to read. */
const NAME_LETTER_WIDTH = 7;

/** Something the bar offers in the place of the options, with what a tap does. */
interface Offer {
  label: string;
  use: () => void;
}

const SHOWN_OFFERS = 3;
/** How often a sentence is sent before the bar offers to pin it. */
const SENT_BEFORE_ASKING = 3;
const PHRASE_LABEL_LENGTH = 16;
const QUESTION_LABEL_LENGTH = 22;

function labelsOf(offers: Offer[]): string[] {
  return offers.map(({ label }) => label);
}

/** The options that fit in the bar, moved so that the chosen one is among them. */
function shown({ words, index }: Options): Options {
  const start = Math.max(0, index - SHOWN_OPTIONS + 1);
  return { words: words.slice(start, start + SHOWN_OPTIONS), index: index - start };
}

/** Connects touches to session actions, sends the edits to the host and reports what to draw. */
export class Controller {
  private readonly session: Session;
  private readonly host: Host;
  private readonly schedule: Schedule;
  private readonly draw: (view: View) => void;
  private readonly gestures: GestureReader;
  private readonly texts: Texts;
  private settings: Settings;
  private screen: Screen = { width: 360, height: 780, halfFolded: false };
  /** The first reported screen is drawn even when it equals the assumed one. */
  private hasScreen = false;
  private shape: PanelShape;
  private isSystemDark = false;
  private layer: Layer = 'letters';
  private layout: Layout;
  private pressed: Key | null = null;
  private options: Options = NO_OPTIONS;
  /** The finished word whose options are in the bar, or null while the word is not written yet. */
  private drawnWord: Choice | null = null;
  /** The finger that moves towards a swipe. */
  private lean: Lean | null = null;
  /** The word that the last swipe up or down chose; the next one goes on from every key. */
  private cycled: Choice | null = null;
  /** Next words and phrases; they take the place of the options. */
  private offers: Offer[] = [];
  /** A sentence that the bar offers to pin. */
  private asked: string | null = null;
  private notice = '';
  private isPeeking = false;
  private page: Page | null = null;
  /** The chosen tab of the pages that have tabs. */
  private tabs: Partial<Record<Layer, number>> & { settings: number } = { settings: 0 };
  private emoji: Omit<EmojiPanel, 'grid'> | null = null;
  /** The other letter of the held key, written when the finger lifts. */
  private heldLetter: string | null = null;
  /** The chosen mark while the full stop key is held. */
  private mark: number | null = null;
  private isShortcutHeld = false;
  /** The words that the current sweep deleted after its first one. */
  private swept = 0;
  /** The text that waits for the key of its new shortcut. */
  private assigning: string | null = null;
  /** A word for the dictionary that is written in the bar and never in the text. */
  private spelling: { word: string; isUpper: boolean } | null = null;
  /** What the user looks for among the emoji, and the emoji that fit. */
  private search: { text: string; found: string[] } | null = null;
  /** The files with words that are on their way. */
  private readonly fetching = new Set<string>();
  /** How often a file did not arrive since the keyboard started, and why it did not the last time. */
  private readonly failures = new Map<string, { count: number; reason: FetchProblem }>();
  private cancelFlash = (): void => {};
  /** Says for a short time what the last correction replaced and by what. */
  private correctionName: { choice: Choice; text: string } | null = null;
  private cancelRepeat = (): void => {};
  private cancelRank = (): void => {};
  private readonly faceSettings = kept((
    theme: ThemeName, scheme: Settings['scheme'], hue: number, keyLayout: Settings['keyLayout'], action: ActionName, shortcuts: Settings['shortcuts'],
    icons: Settings['icons'],
  ): FaceSettings => ({ theme, scheme, hue, keyLayout, action, shortcuts, icons }));
  private readonly palette = kept((settings: FaceSettings, isSystemDark: boolean, hasBoxes: boolean): Palette => {
    const look = paletteFor(settings, isSystemDark);
    return hasBoxes ? { ...look, gap: Math.max(BOX_GAP, look.gap) } : look;
  });
  private readonly sheet = kept(sheetOf);
  private readonly barColors = kept(barColors);
  private readonly scene = kept((
    texts: Texts, settings: FaceSettings, isSystemDark: boolean, language: Language, hasLetters: boolean, showsShortcuts: boolean,
    isUpper: boolean, isLocked: boolean, isCorrecting: boolean, emojiGroup: number, isPrivate: boolean,
  ): Scene => ({ texts, settings, isSystemDark, language, hasLetters, showsShortcuts, isUpper, isLocked, isCorrecting, emojiGroup, isPrivate }));
  private readonly faces = kept(facesOf);
  private readonly layouts: Record<Layer, () => Layout> = {
    letters: () => letterLayout(this.session.currentLanguage(), this.shape),
    symbols: () => symbolLayout(this.session.currentLanguage(), this.shape),
    moreSymbols: () => moreSymbolLayout(this.shape),
    emoji: () => emojiLayout(letterLayout(this.session.currentLanguage(), this.shape), EMOJI_ICONS.length),
    settings: () => this.keysUnderPage(),
    themes: () => this.keysUnderPage(),
    clips: () => this.clipBoxes(),
    characters: () => this.characterBoxes(),
    words: () => EMPTY,
    phrases: () => EMPTY,
    statistics: () => EMPTY,
    languages: () => this.keysUnderPage(),
    start: () => this.keysUnderPage(),
  };
  private readonly pages: Partial<Record<Layer, () => Page>> = {
    settings: () => this.settingsPage(),
    themes: () => themesPage(this.settings, this.tabs.themes ?? 0, this.isSystemDark, this.texts),
    statistics: () => statisticsPage(this.settings, this.session.learnedWords().length, this.host.now(), this.texts),
    words: () => wordsPage(this.session.learnedWords(), this.texts),
    phrases: () => phrasesPage(this.settings.phrases, this.texts),
    languages: () => languagesPage(this.settings, this.texts),
    start: () => this.startPage(),
  };
  private readonly notices: Partial<Record<Layer, () => string>> = {
    themes: () => this.themeNotice(this.settings.theme),
    clips: () => this.texts.notices.clips,
  };
  private readonly taps: Record<KeyKind, (key: Key, at: Point) => void> = {
    letter: (key, at) => this.tapLetter(key, at),
    back: () => this.host.edit(this.session.backspace()),
    shift: () => this.session.tapShift(),
    page: () => this.turnSymbols(),
    space: () => this.pressSpace(),
    layer: () => this.show(this.showsLetters() ? 'symbols' : 'letters'),
    action: () => this.actions[this.settings.action](),
    clip: (key) => this.host.edit(this.session.insert(key.label)),
    character: (key) => this.pickCharacters(this.layout.keys.indexOf(key)),
    paste: () => this.host.paste(),
    setting: () => this.leave(),
    digit: (key) => this.host.edit(this.session.typeSymbol(key.label)),
    period: () => this.host.edit(this.session.typeSymbol('.')),
    extra: (key) => this.tapExtra(key.label),
    emojiGroup: (key) => this.jumpTo(Number(key.label)),
    search: () => this.startSearch(),
  };
  /** The rows of pages that start something. */
  private readonly starts: Partial<Record<string, () => void>> = {
    [NEW_SHORTCUT]: () => this.startShortcut(),
    [ADD_WORD]: () => this.startSpelling(),
    [OPEN_APP]: () => this.host.openApp?.(),
    [PIN_TEXT]: () => this.pinText(),
  };
  private readonly actions: Record<ActionName, () => void> = {
    agent: () => { this.notice = this.texts.notices.agent; },
    enter: () => this.enter(),
    emoji: () => this.show('emoji'),
    symbols: () => this.show(this.showsLetters() ? 'symbols' : 'letters'),
    undo: () => this.undo(),
    language: () => this.changeLanguage(),
    clipboard: () => this.show('clips'),
    dictionary: () => this.show('words'),
    settings: () => this.show('settings'),
    hide: () => this.host.hide(),
  };
  private readonly swipes: Partial<Record<KeyKind, (key: Key, direction: Direction) => void>> = {
    letter: (key, direction) => this.swipeKeys(key, direction),
    space: (key, direction) => this.swipeKeys(key, direction),
    extra: (key, direction) => this.swipeKeys(key, direction),
    back: (_key, direction) => this.swipeBack(direction),
    shift: (_key, direction) => this.swipeShift(direction),
    page: (_key, direction) => this.swipeShift(direction),
    layer: (_key, direction) => this.swipeLayer(direction),
    action: (_key, direction) => { if (direction === 'up') this.show('clips'); },
  };
  private readonly holds: Partial<Record<KeyKind, () => void>> = {
    shift: () => this.toggleCorrection(),
    page: () => this.toggleCorrection(),
    back: () => {
      if (this.emoji !== null) this.repeatDelete();
      else this.isPeeking = this.showsLetters();
    },
    space: () => { this.notice = this.texts.notices.talk; },
    layer: () => this.show('settings'),
    action: () => this.show('settings'),
    period: () => { this.mark = 0; },
  };

  constructor(session: Session, host: Host, texts: Texts, settings: Settings, schedule: Schedule, draw: (view: View) => void) {
    this.session = session;
    this.host = host;
    this.texts = texts;
    this.settings = withChosenLanguage(settings);
    this.schedule = schedule;
    this.draw = draw;
    session.setLanguage(this.settings.language);
    session.knowPairs(this.settings.ownPairs);
    session.knowUses(this.settings.ownUses);
    this.shape = panelShape(settings, this.screen);
    this.layout = letterLayout(session.currentLanguage(), this.shape);
    const canRaise = (at: Point): boolean => this.showsLetters() && this.keyUnder(at).kind === 'letter';
    this.gestures = new GestureReader(schedule, canRaise, (gesture) => this.onGesture(gesture));
  }

  /** Phones often report the same screen again during a touch, which must go on. */
  setScreen(screen: Screen): void {
    if (this.hasScreen && isSameScreen(screen, this.screen)) return;
    this.hasScreen = true;
    this.dropTouches();
    this.screen = screen;
    this.rebuild();
    this.refresh();
  }

  setSystemDark(isDark: boolean): void {
    if (isDark === this.isSystemDark) return;
    this.isSystemDark = isDark;
    if (this.layer === 'themes') this.show(this.layer);
    this.refresh();
  }

  /** Shows the keys that fit a new text field. */
  open(layer: Layer): void {
    this.dropTouches();
    this.assigning = null;
    this.spelling = null;
    this.search = null;
    this.notice = '';
    this.correctionName = null;
    // A message that was sent just before still counts, but the question belongs to its field.
    this.countSent();
    this.asked = null;
    this.drawOptions(NO_OPTIONS);
    if (layer === 'themes') this.tabs.themes = groupOf(this.settings.theme);
    if (this.session.hasNewWords()) this.session.reload();
    this.show(layer === 'letters' && this.asksLanguage() ? 'start' : layer);
    if (this.pageHeight() > 0) this.drawOptions(this.session.options());
    this.needWords(this.session.currentLanguage());
    this.refresh();
  }

  down(id: number, x: number, y: number, time: number): void {
    this.gestures.down(id, { x, y }, time);
  }

  move(id: number, x: number, y: number): void {
    this.gestures.move(id, { x, y });
  }

  up(id: number): void {
    this.gestures.up(id);
  }

  cancel(): void {
    this.dropTouches();
  }

  /** A tap on a page: an option of a setting, or 0 for a row without options. */
  choose(row: string, option: number): void {
    this.feedback('other');
    const word = wordOf(row);
    const phrase = phraseOf(row);
    const panel = PANELS[row];
    const first = startLanguageOf(row);
    const start = this.starts[row];
    const theme = themeOf(row);
    if (word !== undefined) {
      this.session.forget(word);
      this.show('words');
    } else if (row === CHOOSE_TAB) {
      this.tabs[this.layer] = option;
      this.show(this.layer);
    } else if (theme !== undefined) this.tapTheme(theme);
    else if (phrase !== undefined) this.changeSettings({ ...this.settings, phrases: this.settings.phrases.filter((other) => other !== phrase) });
    else if (panel !== undefined) this.open(panel);
    else if (first !== undefined) this.startIn(first);
    else if (start !== undefined) start();
    else this.changeSettings(changed(this.settings, row, option) ?? this.settings);
    this.refresh();
  }

  /** A tap in the emoji panel. */
  pickEmoji(emoji: string): void {
    this.feedback('letter');
    this.count('emoji');
    // The open panel keeps its order, so that the next tap hits what it aims at.
    if (!this.session.isPrivate()) this.settings = withRecentEmoji(this.settings, emoji);
    this.host.edit(this.session.insert(toned(emoji, this.settings.skinTone)));
  }

  /** The user scrolled the grid of emoji, which now starts in this group. */
  scrolledTo(group: number): void {
    if (this.emoji === null || this.emoji.group === group) return;
    this.emoji = { ...this.emoji, group };
    this.refresh();
  }

  private jumpTo(group: number): void {
    const isEmpty = group === 0 && this.emoji?.recent.length === 0;
    if (this.emoji !== null && !isEmpty) this.emoji = { ...this.emoji, group, jumps: this.emoji.jumps + 1 };
  }

  photoChosen(path: string): void {
    this.changeSettings({ ...this.withTheme('photo'), photo: path });
    this.refresh();
  }

  /** Inserts a text from the clipboard; keep is false for fields whose content must not be stored. */
  pasted(text: string, keep: boolean): void {
    this.host.edit(this.session.insert(text));
    if (keep) this.changeSettings(withClip(this.settings, text));
    this.refresh();
  }

  /** The files are stored; the language in use may have been waiting for them. */
  wordsArrived(names: string[]): void {
    names.forEach((name) => this.fetching.delete(name));
    this.session.reload();
    this.tell('wordsReady');
  }

  wordsFailed(names: string[], reason: FetchProblem): void {
    for (const name of names) {
      this.fetching.delete(name);
      const last = this.failures.get(name);
      this.failures.set(name, { count: last === undefined ? 1 : last.count + 1, reason });
    }
    this.tell(reason);
  }

  private asksLanguage(): boolean {
    return !this.settings.hasChosenLanguage && this.phoneLanguage() !== 'en' && !this.session.isPrivate();
  }

  private phoneLanguage(): Language {
    return this.host.phoneLanguage ?? 'en';
  }

  private startPage(): Page {
    const language = this.phoneLanguage();
    const missing = this.session.missingFiles(language);
    return startPage(language, missing.length > 0 ? megabytes(downloadsOf(missing)) : '', this.texts);
  }

  private startIn(language: Language): void {
    this.changeSettings(startedIn(this.settings, language));
    this.askAgain(language);
    this.show('letters');
  }

  /** The user chose the language, perhaps after allowing access or finding a network. */
  private askAgain(language: Language): void {
    this.session.missingFiles(language).forEach((name) => this.failures.delete(name));
    this.needWords(language);
  }

  /** Fetches the words of a language once; until they arrive its keys work without correction. */
  private needWords(language: Language): void {
    const names = this.session.missingFiles(language).filter((name) => !this.fetching.has(name) && this.canRetry(name));
    if (names.length === 0) return;
    names.forEach((name) => this.fetching.add(name));
    this.notice = this.fetchingNotice(language);
    this.host.fetchWords(downloadsOf(names));
  }

  private canRetry(name: string): boolean {
    const last = this.failures.get(name);
    return last === undefined || last.count < MOST_FAILURES;
  }

  private fetchingNotice(language: Language): string {
    return filled(this.texts.notices.fetching, LANGUAGES[language].name);
  }

  /** What happens with the words that the language in use lacks. */
  private missingNotice(): string {
    const language = this.session.currentLanguage();
    const missing = this.session.missingFiles(language);
    if (missing.some((name) => this.fetching.has(name))) return this.fetchingNotice(language);
    const failure = missing.map((name) => this.failures.get(name)).find((found) => found !== undefined);
    return failure === undefined ? '' : this.texts.notices[failure.reason];
  }

  /** What a bar for suggestions says while the keyboard cannot correct and has no choice of words to show. */
  private idleNotice({ words }: Options): string {
    if (this.settings.bar !== 'suggestions' || this.search !== null || !this.showsLetters()) return '';
    const isIdle = words.length === 0 || (words.length === 1 && this.session.finished() !== null);
    return isIdle && this.session.lacksWords() ? this.missingNotice() : '';
  }

  tell(name: NoticeName): void {
    this.say(this.texts.notices[name]);
  }

  say(notice: string): void {
    this.correctionName = null;
    this.notice = notice;
    this.refresh();
  }

  wordFinished({ corrected, touches }: Commit): void {
    if (this.settings.learnsTouch) {
      const meant = touches.flatMap(({ letter, touched }) => this.meantTouch(letter, touched));
      this.settings = { ...this.settings, touch: withTouches(this.settings.touch, meant) };
    }
    this.count('words');
    if (!this.session.isPrivate()) this.settings = { ...this.settings, days: withWord(this.settings.days, this.host.now()) };
    if (corrected) this.count('corrected');
  }

  private meantTouch(letter: string, touched: Point): MeantTouch[] {
    const gap = ({ x, y }: Point): number => (x - touched.x) ** 2 + (y - touched.y) ** 2;
    const centers = this.layout.keys.filter((key) => key.kind === 'letter' && key.label === letter).map(centerOf);
    const [center] = centers.sort((a, b) => gap(a) - gap(b));
    return center === undefined ? [] : [{ letter, touched, center }];
  }

  /** Counts nothing in private fields, because the number of letters says how long a password is. */
  private count(name: keyof Counts): void {
    if (this.session.isPrivate()) return;
    const counts = { ...this.settings.counts, [name]: this.settings.counts[name] + 1 };
    this.settings = { ...this.settings, counts };
  }

  /** Stops everything that waits; the session is closed after this. */
  close(): void {
    this.dropTouches();
    this.cancelRepeat();
    this.cancelRank();
    this.cancelFlash();
  }

  /** Stores the statistics; the shell calls this when the keyboard closes. */
  save(): void {
    this.session.countUses();
    this.settings = { ...this.settings, days: recentDays(this.settings.days, this.host.now()), ownPairs: this.session.ownPairs(), ownUses: this.keptUses(this.settings) };
    this.host.save(this.settings);
  }

  refresh(): void {
    const free = this.screen.width * ONE_HAND_SPACE;
    const { theme, scheme, hue, keyLayout, action, shortcuts, icons } = this.settings;
    const settings = this.faceSettings(theme, scheme, hue, keyLayout, action, shortcuts, icons);
    const palette = this.palette(settings, this.isSystemDark, BOX_LAYERS.includes(this.layer));
    const scene = this.scene(
      this.texts, settings, this.isSystemDark, this.session.currentLanguage(), this.showsLetters(), this.isPeeking || this.assigning !== null,
      this.looksUpper(), this.session.isLocked(), this.session.isCorrecting(), this.markedGroup(), this.session.isPrivate(),
    );
    const options = this.barOptions();
    this.draw({
      palette,
      sheet: this.sheet(palette),
      photo: this.settings.photo,
      layout: this.layout,
      faces: this.faces(this.layout, palette, scene),
      pressed: this.pressed === ACTION_KEY ? null : this.pressed,
      options,
      notice: this.shownNotice(options),
      bar: placesOf(this.barOf(options), this.barColors(palette)),
      popUp: this.popUp(),
      left: this.settings.hand === 'right' ? free : 0,
      right: this.settings.hand === 'left' ? free : 0,
      stripHeight: this.search === null ? this.stripHeight() : SEARCH_FIELD_HEIGHT + FOUND_HEIGHT,
      boardHeight: this.boardHeight(),
      bandRow: this.bandRow(),
      lift: liftHeight(this.settings, this.screen, this.boardHeight()),
      action: this.hasActionInBar() ? { face: actionFace(palette, scene), width: ACTION_WIDTH, isPressed: this.pressed === ACTION_KEY } : null,
      page: this.page,
      pageHeight: this.pageHeight(),
      emoji: this.shownEmoji(),
      search: this.search === null ? null : { text: this.search.text, height: SEARCH_FIELD_HEIGHT },
      labels: this.texts.labels,
    });
    this.cancelRank();
    this.cancelRank = this.schedule(() => this.rank(), 0);
  }

  private settingsPage(): Page {
    const page = settingsPage(this.settings, this.session.learnedWords().length, this.host.now(), this.texts, this.host.openApp !== undefined);
    return settingsTab(page, this.tabs.settings, this.texts);
  }

  private stripHeight(): number {
    return stripHeight(this.settings, this.screen);
  }

  private barOf(options: Options): Bar {
    return {
      lean: this.lean, notice: this.shownNotice(options), options, isWritten: this.drawnWord !== null || !this.session.isWriting(),
      hasArrows: this.showsSwipes(), isSearch: this.search !== null, lesson: this.lesson(), tools: this.tools(), isPrivate: this.session.isPrivate(),
    };
  }

  /** True while the bar has nothing to say about a word. */
  private isIdle(): boolean {
    return this.showsSwipes() && this.layer === 'letters' && !this.session.isPrivate();
  }

  private lesson(): string {
    return this.isIdle() && this.settings.corrects && !this.settings.hasSwiped ? this.texts.lesson : '';
  }

  private tools(): Tool[] {
    if (!this.isIdle()) return [];
    const { settings: { action }, keys } = this.texts;
    // The clipboard opens with its Paste button, whose name is short enough for a quarter of the bar in every language.
    const labelOf = (name: ActionName): string => (name === 'clipboard' ? keys.pasteButton : action.options[ACTION_NAMES.indexOf(name)]);
    return TOOLS.map((name) => ({ label: labelOf(name), icon: actionIcon(name, this.settings.icons) }));
  }

  private shownNotice(options: Options): string {
    if (this.emoji !== null) return this.texts.labels.emojiGroups[this.emoji.group];
    return this.request() ?? (this.notice || this.idleNotice(options));
  }

  /** What the bar asks for or spells; it wins over messages, because nothing else shows it. */
  private request(): string | null {
    const { notices } = this.texts;
    if (this.spelling !== null) return this.spelling.word.length > 0 ? filled(notices.newWord, this.spelling.word) : notices.spell;
    if (this.assigning !== null) return this.assigning.length > 0 ? filled(notices.tapKey, this.assigning) : notices.tapToRemove;
    return null;
  }

  /** Passwords show no pop-ups, because people nearby can read them. */
  private popUp(): PopUp | null {
    const key = this.pressed;
    if (key?.kind !== 'letter' || !this.showsLetters() || !this.settings.popUps || this.session.isPrivate()) return null;
    const unit = this.keysWidth() / this.layout.columns;
    const width = Math.max(POP_UP_WIDTH, key.w * unit);
    const middle = this.keysLeft() + (key.x + key.w / 2) * unit;
    const above = key.y * (this.boardHeight() / this.layout.rows) - POP_UP_HEIGHT;
    return {
      label: this.looksUpper() ? shifted(this.heldLetter ?? key.label, this.session.currentLanguage()) : this.heldLetter ?? key.label,
      left: Math.min(this.screen.width - width, Math.max(0, middle - width / 2)),
      top: Math.max(-this.stripHeight(), above),
      width,
      height: POP_UP_HEIGHT,
    };
  }

  private bandRow(): number {
    if (!this.settings.highlightsRow || this.emoji !== null) return -1;
    return this.layout.keys.some(({ kind }) => kind === 'digit' || kind === 'extra') ? 2 : 1;
  }

  /** True while the words of the bar are those that a swipe writes. */
  private showsSwipes(): boolean {
    return this.search === null && this.mark === null && this.showsWords() && !this.showsOffers();
  }

  private barOptions(): Options {
    if (this.search !== null) return { words: this.search.found.map((emoji) => toned(emoji, this.settings.skinTone)), index: -1 };
    if (this.mark !== null) return { words: MARKS, index: this.mark };
    if (this.showsShortcutBar()) return { words: this.barShortcuts().map(([, shortcut]) => shortcutLabel(shortcut, this.texts)), index: -1 };
    if (this.showsOffers()) return { words: labelsOf(this.offers), index: -1 };
    return this.showsWords() ? this.named(shown(this.options)) : NO_OPTIONS;
  }

  /** The name of a correction goes first. */
  private showsOffers(): boolean {
    return this.offers.length > 0 && this.correctionName === null && this.showsWords();
  }

  private showsWords(): boolean {
    return this.settings.bar === 'suggestions' && this.writesText();
  }

  /** The name of a correction stands in the place of its word, so that a tap can still choose the others. */
  private named({ words, index }: Options): Options {
    const name = this.correctionName;
    if (name === null || this.session.finished() !== name.choice) return { words, index };
    return { words: words.map((word, i) => (i === index ? name.text : word)), index };
  }

  private showsShortcutBar(): boolean {
    return this.settings.bar === 'shortcuts' && this.writesText() && this.mark === null;
  }

  /** Undo and the user's texts first, because the edit actions are easy to remember. */
  private barShortcuts(): [string, Shortcut][] {
    const all = Object.entries(this.settings.shortcuts);
    const rank = ([, { kind }]: [string, Shortcut]): number => ['undo', 'text', 'action'].indexOf(kind);
    return all.sort((a, b) => rank(a) - rank(b)).slice(0, MOST_BAR_SHORTCUTS);
  }

  /** A tap on the bar: writes the suggestion or uses the shortcut that is drawn there, after the keys touched before. */
  tapBar(index: number): void {
    if (this.spelling !== null || this.assigning !== null || this.mark !== null || this.emoji !== null) return;
    const use = this.barOptions().words.length > 0 ? this.drawnInBar(index) : this.toolAt(index);
    this.gestures.completeOpen();
    this.writeHeldLetter();
    use();
    this.refresh();
  }

  private toolAt(index: number): () => void {
    const isShown = this.isIdle() && this.lesson() === '' && this.shownNotice(NO_OPTIONS) === '';
    const tool = isShown ? TOOLS[index] : undefined;
    return () => { if (tool !== undefined) this.actions[tool](); };
  }

  private drawnInBar(index: number): () => void {
    if (this.search !== null) {
      const emoji = this.search.found[index];
      return () => { if (emoji !== undefined) this.pickEmoji(emoji); };
    }
    if (this.showsShortcutBar()) {
      const shortcut = this.barShortcuts()[index]?.[1];
      return () => this.useShortcut(shortcut);
    }
    const offer = this.offers[index];
    return this.showsOffers() ? () => offer?.use() : this.drawnOption(index);
  }

  private drawnOption(index: number): () => void {
    const { drawnWord } = this;
    const drawn = shown(this.options);
    const word = drawn.words[index];
    if (word === undefined) return () => {};
    if (drawnWord === null || index !== drawn.index) return () => this.pickWord(word);
    return () => { if (this.session.finished() === drawnWord) this.teachWord(); };
  }

  /** The words can have changed since they were drawn. */
  private pickWord(word: string): void {
    const index = this.session.options().words.indexOf(word);
    if (index >= 0 && !this.session.isWritten(index)) this.writeWord(() => this.session.pick(index));
  }

  /** Ranks after the key is drawn, so the correction is ready before the swipe that uses it; the keys never wait for it. */
  private rank(): void {
    this.session.prepare();
    if (!this.session.isPrepared()) {
      this.cancelRank = this.schedule(() => this.rank(), SEARCH_MILLISECONDS);
      return;
    }
    this.countSent();
    const [options, offers] = [this.session.options(), this.findOffers()];
    const isSame = options.index === this.options.index && options.words.join(' ') === this.options.words.join(' ')
      && labelsOf(offers).join('\n') === labelsOf(this.offers).join('\n');
    this.drawOptions(options);
    this.offers = offers;
    if (!isSame) this.refresh();
  }

  /** Counts a sentence that was sent, and asks once whether to pin it. */
  private countSent(): void {
    const sent = this.session.takeSent();
    const { pinsPhrases, phrases } = this.settings;
    if (sent === null || !pinsPhrases || !canCount(sent) || hasPhrase(phrases, sent)) return;
    const hash = hashOf(sent.toLowerCase());
    const sentences = withPair(this.settings.sentences, hash);
    this.settings = { ...this.settings, sentences };
    if (timesOf(sentences, hash) >= SENT_BEFORE_ASKING && !hasMost(sentences, hash)) this.asked = sent;
  }

  /** What the bar offers now, the most useful first. */
  private findOffers(): Offer[] {
    const next = this.session.nextWords().map((word): Offer => ({ label: word, use: () => this.writeWord(() => this.session.writeNext(word)) }));
    const text = this.settings.pinsPhrases ? this.session.wholeText() : null;
    if (text !== '') this.asked = null;
    if (text === null) return next;
    if (text === '') return this.asked === null ? [...this.pinned(), ...next].slice(0, SHOWN_OFFERS) : this.question(this.asked);
    const stops = this.settings.phrases.map((phrase) => stopsOf(phrase, text)).find(([first]) => first !== undefined);
    return stops === undefined ? next : stops.map((stop) => this.phraseOffer(stop.label, stop.text, text));
  }

  private pinned(): Offer[] {
    return this.settings.phrases.map((phrase) => this.phraseOffer(shorten(phrase, PHRASE_LABEL_LENGTH), phrase, ''));
  }

  private phraseOffer(label: string, phrase: string, beginning: string): Offer {
    return { label, use: () => this.host.edit(this.session.writePhrase(phrase, beginning)) };
  }

  private question(sentence: string): Offer[] {
    const { ask, refuse } = this.texts.phrases;
    // A question that is drawn is not asked again.
    if (this.showsWords()) this.settings = { ...this.settings, sentences: withMost(this.settings.sentences, hashOf(sentence.toLowerCase())) };
    return [
      { label: filled(ask, shorten(sentence, QUESTION_LABEL_LENGTH)), use: () => this.pin(sentence) },
      { label: refuse, use: () => { this.asked = null; } },
    ];
  }

  private pin(phrase: string): void {
    this.asked = null;
    this.changeSettings({ ...this.settings, phrases: withPhrase(this.settings.phrases, phrase) });
    this.flash(filled(this.texts.notices.pinned, shorten(phrase, QUESTION_LABEL_LENGTH)), FLASH_MILLISECONDS);
  }

  /** Pins the text before the cursor. */
  private pinText(): void {
    const text = this.session.wholeText();
    this.show('letters');
    if (text !== null && isPhrase(text.trim())) this.pin(text.trim());
    else this.flash(this.texts.notices.writePhrase, FLASH_MILLISECONDS);
  }

  private drawOptions(options: Options): void {
    this.options = options;
    this.offers = [];
    this.drawnWord = this.session.finished();
  }

  private hasActionInBar(): boolean {
    return !this.settings.bottomRow && this.settings.barAction && this.search === null && this.writesText();
  }

  /** True while the keys write into the text field, also below a page. */
  private writesText(): boolean {
    return TYPING_LAYERS.includes(this.layer) || this.pageHeight() > 0;
  }

  private showsLetters(): boolean {
    return this.layer === 'letters' || this.pageHeight() > 0;
  }

  private keysUnderPage(): Layout {
    return this.pageHeight() > 0 ? letterLayout(this.session.currentLanguage(), this.shape) : EMPTY;
  }

  /** The height of the page above the keys, or 0 when it covers them. */
  private pageHeight(): number {
    const preview = this.preview();
    return preview === null ? 0 : preview.page;
  }

  /** Shares the panel between a page of settings and the keys, whose rows get lower where the screen is short; null without room for both. */
  private preview(): { page: number; keys: number } | null {
    if (!PREVIEW_LAYERS.includes(this.layer)) return null;
    const letters = this.lettersHeight();
    const around = this.stripHeight() + liftHeight(this.settings, this.screen, letters) + NAVIGATION_SPACE;
    const room = Math.floor(this.screen.height * TALLEST_PANEL - around);
    const rows = letterRows(this.shape);
    const [lowest, highest] = [rows * LOWEST_PREVIEW_ROW, room - SHORTEST_PAGE];
    if (highest < lowest) return null;
    // Every key height shrinks by the same factor, so that a change of it shows.
    const tallest = rows * tallestRow(this.settings, this.screen);
    const keys = Math.max(Math.min(lowest, letters), letters * Math.min(1, highest / tallest));
    return { page: Math.min(this.layer === 'start' ? TALLEST_START_PAGE : TALLEST_PAGE, Math.max(SHORTEST_PAGE, Math.floor(room - keys))), keys };
  }

  private boardHeight(): number {
    const preview = this.preview();
    if (preview !== null) return preview.keys;
    const wanted = PANEL_HEIGHTS[this.layer];
    if (wanted !== undefined) {
      return Math.max(this.lettersHeight(), Math.min(wanted, this.screen.height * TALLEST_BOARD - this.stripHeight()));
    }
    if (BOX_LAYERS.includes(this.layer)) {
      const room = this.screen.height * TALLEST_BOARD - this.stripHeight();
      return Math.max(this.lettersHeight(), Math.min(this.layout.rows * BOX_ROW_HEIGHT, room));
    }
    return this.lettersHeight();
  }

  private rebuild(): void {
    this.shape = panelShape(this.settings, this.screen);
    this.session.setLanguage(this.settings.language);
    this.session.setShape(this.shape);
    this.session.setHabits(this.settings);
    this.gestures.setFeel(feelOf(this.settings));
    this.show(this.layer);
  }

  private show(layer: Layer): void {
    this.layer = layer;
    // A panel over the keys leaves none to choose.
    if (!TYPING_LAYERS.includes(layer)) this.assigning = null;
    this.layout = this.layouts[layer]();
    this.page = this.pages[layer]?.() ?? null;
    if (layer !== 'emoji') this.emoji = null;
    else this.emoji ??= this.emojiPanel();
    const notice = this.notices[layer]?.();
    if (notice !== undefined) this.notice = notice;
    // A page moves or covers the keys under fingers that are still down.
    if (this.page !== null) this.dropTouches();
  }

  /** A panel is at least as high as the letters, so that opening a short one does not move the keyboard. */
  private panelOf(columns: number, boxes: { kind: KeyKind; label: string }[]): Layout {
    const layout = gridLayout(columns, boxes);
    return { ...layout, rows: Math.max(layout.rows, Math.floor(this.lettersHeight() / BOX_ROW_HEIGHT)) };
  }

  private lettersHeight(): number {
    return letterRows(this.shape) * this.shape.rowHeight;
  }

  private clipBoxes(): Layout {
    const clips = this.settings.clips.map((label) => ({ kind: 'clip' as const, label }));
    return this.panelOf(this.isWide() ? 3 : 2, [{ kind: 'paste', label: PASTE }, ...clips, DONE_BOX]);
  }

  /** Everything that the typed pinyin can mean, in the order of the bar. */
  private characterBoxes(): Layout {
    const words = this.session.options().words.map((label) => ({ kind: 'character' as const, label }));
    return this.panelOf(this.isWide() ? 9 : 5, [...words, DONE_BOX]);
  }

  /** Stays open while pinyin is left. */
  private pickCharacters(index: number): void {
    this.host.edit(this.session.pick(index));
    this.show(this.session.hasUnconverted() ? 'characters' : 'letters');
  }

  private emojiPanel(): Omit<EmojiPanel, 'grid'> {
    const { emojis, skinTone } = this.settings;
    return { recent: emojis, skinTone, group: emojis.length > 0 ? 0 : 1, jumps: 0 };
  }

  private markedGroup(): number {
    return this.emoji === null ? -1 : this.emoji.group;
  }

  private shownEmoji(): EmojiPanel | null {
    return this.emoji === null ? null : { ...this.emoji, grid: this.emojiGrid() };
  }

  /** From the first row down to the keys of the groups, and beside backspace. */
  private emojiGrid(): Grid {
    const { columns, rows, keys } = this.layout;
    const [back, groups] = (['back', 'emojiGroup'] as const).map((wanted) => keys.find(({ kind }) => kind === wanted) as Key);
    return { left: this.keysLeft(), width: (back.x / columns) * this.keysWidth(), height: (groups.y / rows) * this.boardHeight() };
  }

  private isWide(): boolean {
    return this.screen.width >= WIDE;
  }

  /** Nothing about words is stored while they are not learned. */
  private keptUses({ learnsWords }: Settings): OwnPair[] {
    return learnsWords ? this.session.ownUses() : [];
  }

  private changeSettings(settings: Settings): void {
    const added = chosenLanguages(settings.letters).filter((language) => this.settings.letters[language] === undefined);
    const ownPairs = settings.suggestsNext ? this.session.ownPairs() : [];
    this.settings = { ...withChosenLanguage(settings), ownPairs, ownUses: this.keptUses(settings) };
    this.host.save(this.settings);
    this.rebuild();
    added.forEach((language) => this.askAgain(language));
  }

  private keysWidth(): number {
    return this.settings.hand === 'both' ? this.screen.width : this.screen.width * (1 - ONE_HAND_SPACE);
  }

  private keysLeft(): number {
    return this.settings.hand === 'right' ? this.screen.width * ONE_HAND_SPACE : 0;
  }

  private unitPoint(point: Point): Point {
    const x = ((point.x - this.keysLeft()) / this.keysWidth()) * this.layout.columns;
    return { x, y: (point.y / this.boardHeight()) * this.layout.rows };
  }

  /** Above the keys is only the action button. */
  private isOnAction(point: Point): boolean {
    return point.y < 0 && this.hasActionInBar() && point.x >= this.screen.width - ACTION_WIDTH;
  }

  private keyUnder(point: Point): Key {
    if (this.isOnAction(point)) return ACTION_KEY;
    return keyAt(this.layout, this.unitPoint(point));
  }

  /** Where a touch was meant, once the keyboard knows this person's aim. */
  private meant(at: Point): Point {
    if (!this.showsLetters() || !this.settings.learnsTouch) return at;
    return meantPoint(this.settings.touch, at, (point) => keyAt(this.layout, point).label);
  }

  /** The key for a touch, with likely letters and the person's aim taken into account. */
  private touchedKey(point: Point): Key {
    if (this.isOnAction(point)) return ACTION_KEY;
    const at = this.meant(this.unitPoint(point));
    const isTyping = this.showsLetters() && this.assigning === null && !this.isComposing() && this.settings.touchZones && !this.session.isPrivate();
    return isTyping ? aimedKey(this.layout, at, this.session.nextLetters(), this.session.isFinished()) : keyAt(this.layout, at);
  }

  /** True for a point in the empty part of a panel. */
  private isBesideBoxes(point: Point): boolean {
    const { x, y } = this.unitPoint(point);
    if (!GAP_LAYERS.includes(this.layer) || x < 0 || x > this.layout.columns) return false;
    return !this.layout.keys.some((key) => x >= key.x && x <= key.x + key.w && y >= key.y && y <= key.y + 1);
  }

  /** False while a page covers the keys. */
  private takesTouches(): boolean {
    return this.layout !== EMPTY;
  }

  private onGesture(gesture: Gesture): void {
    this.lean = null;
    if (gesture.type === 'lean') this.leanTo(gesture.at, gesture.direction, gesture.share);
    else this.follow(gesture);
  }

  private follow(gesture: Exclude<Gesture, { type: 'lean' }>): void {
    if (!this.takesTouches()) {
      this.dropHeld();
      this.pressed = null;
      this.release();
      this.refresh();
      return;
    }
    if (NEEDS_KEY.includes(gesture.type) && this.isBesideBoxes(gesture.at)) return;
    const key = TOUCHES.includes(gesture.type) ? this.touchedKey(gesture.at) : this.keyUnder(gesture.at);
    if (gesture.type === 'drag') {
      if (!this.isComposing() && this.assigning === null) this.drag(key, gesture.steps);
      return;
    }
    if (ENDS_PRESS.includes(gesture.type)) this.pressed = null;
    this.feel(gesture, key);
    this.answer(gesture, key);
    this.refresh();
  }

  /** The bar shows where a finger moves over a key that writes words. */
  private leanTo(at: Point, direction: Direction, share: number): void {
    const isWriting = this.takesTouches() && this.showsWords() && !this.isComposing() && this.assigning === null;
    const key = isWriting ? this.keyUnder(at) : ACTION_KEY;
    if (share > 0 && SWEPT.includes(key.kind)) this.lean = { direction, share, label: this.effectOf(key, direction) };
    this.refresh();
  }

  /** What a swipe does when no word of the bar says it. */
  private effectOf(key: Key, direction: Direction): string {
    if (direction === 'left') {
      const word = this.session.lastRun();
      return word === '' ? '' : `${this.texts.labels.remove}: ${word}`;
    }
    const shortcut = direction === 'down' ? this.downShortcut(key) : undefined;
    return shortcut === undefined ? '' : shortcutLabel(shortcut, this.texts);
  }

  /** What a gesture does depends on where the letters go now. */
  private answer(gesture: Gesture, key: Key): void {
    if (gesture.type === 'tap' && this.isInFreeSpace(key, gesture.at)) this.changeSettings({ ...this.settings, hand: 'both' });
    else if (this.isComposing()) this.spell(gesture, key);
    else if (this.assigning !== null) this.chooseKey(gesture, key, this.assigning);
    else this.react(gesture, key);
  }

  private feel({ type }: Gesture, key: Key): void {
    if (FELT.includes(type)) this.feedback(type === 'press' ? CLICKS[key.kind] ?? 'other' : null);
  }

  private feedback(sound: Click | null): void {
    const { vibration } = this.settings;
    if (vibration !== 'off') this.host.vibrate(vibration);
    if (this.settings.sound && sound !== null) this.host.click(sound);
  }

  private react(gesture: Gesture, key: Key): void {
    switch (gesture.type) {
      case 'press':
        this.press(key);
        return;
      case 'tap':
        this.taps[key.kind](key, this.unitPoint(gesture.at));
        return;
      case 'swipe':
        this.swipe(key, gesture.direction);
        return;
      case 'sweep':
        this.sweep(key, gesture.steps);
        return;
      case 'twoFingers':
        this.swipeTwoFingers(gesture.direction);
        return;
      case 'hold':
        this.hold(key);
        return;
      case 'raise':
        this.repeatLetter(key);
        return;
      default:
        this.release();
    }
  }

  /** The next letter gets the new shortcut; until then nothing changes the text. */
  private chooseKey(gesture: Gesture, key: Key, text: string): void {
    switch (gesture.type) {
      case 'press':
        this.press(key);
        return;
      case 'tap':
        this.chooseKeyByTap(key, gesture.at, text);
        return;
      case 'twoFingers':
        this.swipeTwoFingers(gesture.direction);
        return;
      case 'hold':
        if (key.kind === 'layer' || key.kind === 'action') this.show('settings');
        return;
      default:
        this.release();
    }
  }

  /** Symbols get no shortcuts, because swipes on them mean other things. */
  private chooseKeyByTap(key: Key, at: Point, text: string): void {
    if (key.kind === 'letter' && this.showsLetters()) this.assign(key.label, text);
    if (key.kind === 'back') this.assigning = null;
    if (TURNS_KEYS.includes(key.kind) || (key.kind === 'action' && KEEPS_TEXT.includes(this.settings.action))) this.taps[key.kind](key, at);
  }

  /** Letters go into the bar and not into the text: a word for the dictionary or what to look for. */
  private isComposing(): boolean {
    return this.spelling !== null || this.search !== null;
  }

  /** Writes in the bar. */
  private spell(gesture: Gesture, key: Key): void {
    switch (gesture.type) {
      case 'press':
        this.press(key);
        return;
      case 'tap':
        if (this.search === null) this.spellKey(key);
        else this.searchKey(key, this.search.text);
        return;
      case 'swipe':
        if (this.search === null) this.spellSwipe(key, gesture.direction);
        else this.searchSwipe(key, gesture.direction, this.search.text);
        return;
      case 'hold':
        if (key.kind === 'letter') this.heldLetter = this.otherLetter(key.label);
        return;
      default:
        this.release();
    }
  }

  private spellSwipe(key: Key, direction: Direction): void {
    if (key.kind === 'shift' || key.kind === 'page') this.swipe(key, direction);
    else if (key.kind === 'letter' || key.kind === 'space') this.endSpelling(direction !== 'left');
  }

  private spellBack(word: string): void {
    if (word.length === 0) this.endSpelling(false);
    else this.setSpelling([...word].slice(0, -1).join(''));
  }

  private spellKey(key: Key): void {
    if (this.spelling === null) return;
    const { word, isUpper } = this.spelling;
    switch (key.kind) {
      case 'letter':
        this.spellLetter(key.label);
        return;
      case 'extra':
        this.spellLetter(key.label);
        this.show('letters');
        return;
      case 'shift':
        this.spelling = { word, isUpper: !isUpper };
        return;
      case 'back':
        this.spellBack(word);
        return;
      case 'space':
        this.endSpelling(true);
        return;
      default:
        if (TURNS_KEYS.includes(key.kind)) this.taps[key.kind](key, centerOf(key));
    }
  }

  private spellLetter(letter: string): void {
    if (this.spelling === null) return;
    const word = this.spelling.word + (this.spelling.isUpper ? shifted(letter, this.session.currentLanguage()) : letter);
    if (isWord(word)) this.setSpelling(word);
  }

  private setSpelling(word: string): void {
    this.spelling = { word, isUpper: false };
  }

  private startSpelling(): void {
    this.show('letters');
    this.setSpelling('');
  }

  private endSpelling(isAdded: boolean): void {
    if (this.spelling === null) return;
    const { word } = this.spelling;
    this.spelling = null;
    this.notice = '';
    if (isAdded && word.length > 0) this.session.add(word);
    this.show('words');
  }

  private startSearch(): void {
    this.show('letters');
    this.notice = '';
    this.lookFor('');
  }

  private lookFor(text: string): void {
    this.search = { text, found: findEmoji(text, this.settings.emojis, MOST_FOUND) };
  }

  private searchKey(key: Key, text: string): void {
    switch (key.kind) {
      case 'letter':
      case 'digit':
        this.lookFor(text + key.label);
        return;
      case 'space':
        this.lookFor(`${text} `);
        return;
      case 'back':
        if (text.length === 0) this.open('emoji');
        else this.lookFor(text.slice(0, -1));
        return;
      case 'layer':
        this.open('emoji');
    }
  }

  /** The swipes mean the same as in a text: a space, away with the word, or the next language. */
  private searchSwipe(key: Key, direction: Direction, text: string): void {
    if (key.kind === 'shift' && direction === 'up') this.changeLanguage();
    if (key.kind !== 'letter' && key.kind !== 'space') return;
    if (direction === 'right') this.lookFor(`${text} `);
    if (direction === 'left' && text.length === 0) this.open('emoji');
    else if (direction === 'left') this.lookFor(text.trimEnd().split(' ').slice(0, -1).map((word) => `${word} `).join(''));
  }

  private looksUpper(): boolean {
    if (this.search !== null) return false;
    return this.spelling === null ? this.session.looksUpper() : this.spelling.isUpper;
  }

  /** Shows a notice for a short time. */
  private flash(notice: string, milliseconds: number): void {
    this.notice = notice;
    this.correctionName = null;
    this.cancelFlash();
    this.cancelFlash = this.schedule(() => {
      if (this.notice === notice) this.say('');
    }, milliseconds);
  }

  private hold(key: Key): void {
    const shortcut = this.showsLetters() ? this.settings.shortcuts[key.label] : undefined;
    this.isShortcutHeld = this.settings.holdsShortcut && shortcut !== undefined;
    if (this.isShortcutHeld) this.useShortcut(shortcut);
    else this.holds[key.kind]?.();
    if (key.kind === 'letter' && !this.isShortcutHeld) this.heldLetter = this.otherLetter(key.label);
  }

  /** There is no capital ß at the start of a word. */
  private otherLetter(letter: string): string | null {
    if (!this.showsLetters()) return null;
    const other = LANGUAGES[this.session.currentLanguage()].heldLetters[letter] ?? null;
    return other === 'ß' && this.looksUpper() ? null : other;
  }

  /** A swipe to the left that goes on deletes further words; going back brings them back. */
  private sweep(key: Key, steps: number): void {
    if (!this.writesText() || !SWEPT.includes(key.kind)) return;
    const before = this.swept;
    if (steps > 0) this.sweepOn(steps);
    else this.sweepBack(-steps);
    if (this.swept !== before) this.feedback(null);
  }

  private sweepOn(steps: number): void {
    for (let i = 0; i < steps && this.session.hasText(); i++) {
      this.deleteWord();
      this.swept++;
    }
  }

  private sweepBack(steps: number): void {
    for (let i = Math.min(steps, this.swept); i > 0; i--) {
      this.host.edit(this.session.undo());
      this.swept--;
    }
  }

  private deleteWord(): void {
    this.count('deletedWords');
    this.host.edit(this.session.deleteWord());
  }

  private drag(key: Key, steps: number): void {
    if (this.mark !== null) {
      this.mark = Math.min(MARKS.length - 1, Math.max(0, this.mark + steps));
      this.refresh();
    } else if ((key.kind === 'letter' || key.kind === 'space') && !this.isShortcutHeld) {
      this.heldLetter = null;
      this.host.moveCursor(steps);
      this.session.loseContext();
      this.refresh();
    }
  }

  /** Ends all touches without writing what they hold. */
  private dropTouches(): void {
    this.dropHeld();
    this.gestures.cancel();
  }

  /** The end of a touch writes the chosen mark and the held letter, unless they are dropped before. */
  private dropHeld(): void {
    this.mark = null;
    this.heldLetter = null;
  }

  /** Ends whatever a held key had started. */
  private release(): void {
    this.writeMark();
    this.writeHeldLetter();
    this.isShortcutHeld = false;
    this.isPeeking = false;
    this.cancelRepeat();
  }

  private writeMark(): void {
    const { mark } = this;
    this.mark = null;
    if (mark !== null) this.host.edit(this.session.typeSymbol(MARKS[mark]));
  }

  private writeHeldLetter(): void {
    const letter = this.heldLetter;
    this.heldLetter = null;
    if (letter === null) return;
    if (this.search !== null) this.lookFor(this.search.text + letter);
    else if (this.spelling === null) this.writeLetter(letter);
    else this.spellLetter(letter);
  }

  private press(key: Key): void {
    if (EDITS_TEXT.includes(key.kind)) this.writeMark();
    this.writeHeldLetter();
    this.swept = 0;
    this.pressed = key;
    this.correctionName = null;
    if (this.writesText()) this.notice = '';
  }

  /** True for a point beside keys that were moved to one side. */
  private isInFreeSpace(key: Key, point: Point): boolean {
    const { x } = this.unitPoint(point);
    return key !== ACTION_KEY && (x < 0 || x > this.layout.columns);
  }

  /** A new theme brings its own key layout. */
  private withTheme(theme: ThemeName): Settings {
    return { ...this.settings, theme, keyLayout: theme === this.settings.theme ? this.settings.keyLayout : 'theme' };
  }

  /** Picks a theme; a second tap changes the colour or the photo of the themes that have one. */
  private tapTheme(theme: ThemeName): void {
    const isAgain = theme === this.settings.theme;
    if (theme === 'photo' && (isAgain || this.settings.photo.length === 0)) {
      this.host.choosePhoto();
      return;
    }
    const hue = theme === 'color' && isAgain ? (this.settings.hue + HUE_STEP) % 360 : this.settings.hue;
    this.changeSettings({ ...this.withTheme(theme), hue });
    const hint = THEME_HINTS[theme];
    this.notice = hint === undefined ? this.themeNotice(theme) : `${this.themeNotice(theme)}. ${this.texts.notices[hint]}`;
  }

  private themeNotice(theme: ThemeName): string {
    return filled(this.texts.notices.theme, themeTitle(theme, this.texts));
  }

  private writeLetter(letter: string): void {
    this.count('letters');
    this.host.edit(this.session.type(letter, null));
  }

  private tapLetter(key: Key, at: Point): void {
    if (!this.showsLetters()) {
      this.host.edit(this.session.typeSymbol(key.label));
      return;
    }
    this.count('letters');
    this.host.edit(this.session.type(key.label, this.meant(at), at));
  }

  /** Writes a letter that has no key and returns to the letters; private fields may need more symbols. */
  private tapExtra(letter: string): void {
    this.count('letters');
    this.host.edit(this.session.type(letter, null));
    if (!this.session.isPrivate()) this.show('letters');
  }

  /** Done in a panel of boxes. */
  private leave(): void {
    this.notice = '';
    this.show('letters');
  }

  private startShortcut(): void {
    this.assigning = this.session.lastRun();
    this.show('letters');
  }

  private assign(label: string, text: string): void {
    const shortcuts = { ...this.settings.shortcuts };
    if (text.length > 0) shortcuts[label] = { kind: 'text', text };
    else delete shortcuts[label];
    this.assigning = null;
    this.changeSettings({ ...this.settings, shortcuts });
    this.notice = text.length > 0 ? this.texts.shortcutSet(label, text) : filled(this.texts.notices.noShortcut, label);
  }

  private swipe(key: Key, direction: Direction): void {
    if (this.writesText()) this.swipes[key.kind]?.(key, direction);
    else this.swipePanel(key, direction);
  }

  private swipePanel(key: Key, direction: Direction): void {
    if (key.kind === 'back') this.swipeBack(direction);
    if (key.kind === 'clip' && direction === 'left') {
      this.changeSettings({ ...this.settings, clips: this.settings.clips.filter((clip) => clip !== key.label) });
    }
  }

  private swipeKeys(key: Key, direction: Direction): void {
    switch (direction) {
      case 'right':
        this.swipeOn();
        return;
      case 'left':
        this.deleteWord();
        return;
      case 'up':
        this.swipeBackToWord();
        this.cycled = this.session.finished();
        return;
      case 'down':
        this.swipeDown(key);
    }
  }

  private swipeOn(): void {
    const isCorrecting = this.session.isWriting();
    this.writeWord(() => this.session.swipeRight());
    this.cycled = null;
    if (isCorrecting) this.settings = { ...this.settings, hasSwiped: true };
  }

  private pressSpace(): void {
    const isWriting = this.session.isWriting();
    this.writeWord(() => this.session.swipeRight());
    const written = this.session.finished();
    if (isWriting && written !== null && chosenWord(written) !== written.typed) this.settings = { ...this.settings, hasSwiped: true };
  }

  private isCycling(): boolean {
    return this.cycled !== null && this.cycled === this.session.finished();
  }

  private swipeDown(key: Key): void {
    if (this.session.hasUnconverted()) {
      this.show('characters');
      return;
    }
    const shortcut = this.downShortcut(key);
    this.useShortcut(shortcut);
    if (shortcut === undefined) this.cycled = this.session.finished();
  }

  /** The shortcut of a swipe down, unless the user goes through the suggestions of a word. */
  private downShortcut({ label }: Key): Shortcut | undefined {
    return this.showsLetters() && !this.isCycling() ? this.settings.shortcuts[label] : undefined;
  }

  private writeWord(run: () => Edit): void {
    const before = this.session.finished();
    this.host.edit(run());
    this.nameRevision(before);
  }

  /** Says in the bar which word was replaced and by what. */
  private nameRevision(before: Choice | null): void {
    const choice = this.session.finished();
    if (choice === null || choice === before) return;
    const word = chosenWord(choice);
    // A word that was finished as typed needs no name; one that got its own letters back does.
    if (word === choice.typed && before?.words !== choice.words) return;
    const name = word === choice.typed ? filled(this.texts.notices.backTo, word) : `${choice.typed} → ${word}`;
    this.drawOptions(this.session.options());
    if (this.settings.bar === 'suggestions' && name.length * NAME_LETTER_WIDTH <= this.barPlaceWidth()) this.nameInBar(choice, name);
    else this.flash(name, CORRECTION_MILLISECONDS);
  }

  /** The width of one word in the bar. */
  private barPlaceWidth(): number {
    const bar = this.screen.width - (this.hasActionInBar() ? ACTION_WIDTH : 0);
    return bar / Math.max(1, shown(this.options).words.length);
  }

  private nameInBar(choice: Choice, text: string): void {
    this.notice = '';
    this.correctionName = { choice, text };
    this.cancelFlash();
    this.cancelFlash = this.schedule(() => {
      this.correctionName = null;
      this.refresh();
    }, CORRECTION_MILLISECONDS);
  }

  /** Goes back one suggestion; on the own word, where none is left, it adds that word to the dictionary. */
  private swipeBackToWord(): void {
    const before = this.session.finished();
    this.writeWord(() => this.session.cycle(-1));
    if (before !== null && this.session.finished() === before) this.tellChange(this.session.addWritten());
  }

  private teachWord(): void {
    this.tellChange(this.session.teach());
  }

  private tellChange(change: DictionaryChange | null): void {
    if (change !== null) this.flash(filled(change.isAdded ? this.texts.notices.added : this.texts.notices.forgot, change.word), FLASH_MILLISECONDS);
  }

  private useShortcut(shortcut: Shortcut | undefined): void {
    if (shortcut !== undefined) this.count('shortcuts');
    switch (shortcut?.kind) {
      case 'text':
        this.host.edit(this.session.insert(shortcut.text));
        return;
      case 'undo':
        this.host.edit(this.session.undo());
        return;
      case 'action':
        this.host.act(shortcut.action);
        if (shortcut.action !== 'copy') this.session.loseContext();
        return;
      default:
        this.writeWord(() => this.session.cycle(1));
    }
  }

  private undo(): void {
    this.writeMark();
    this.host.edit(this.session.undo());
  }

  private enter(): void {
    this.writeMark();
    this.host.edit(this.session.finishWord());
    this.host.enter();
    this.session.newLine();
  }

  private changeLanguage(): void {
    this.writeMark();
    const chosen = chosenLanguages(this.settings.letters);
    const next = chosen.indexOf(this.settings.language) + 1;
    this.changeSettings({ ...this.settings, language: chosen[next % chosen.length] });
    if (!this.showsLetters()) this.show('letters');
    this.askAgain(this.session.currentLanguage());
  }

  private swipeLayer(direction: Direction): void {
    if (direction === 'up') this.show('clips');
    if (!this.settings.bottomRow && (direction === 'left' || direction === 'right')) this.turnLayer(direction);
    else if (direction === 'right') this.show(this.showsLetters() ? 'symbols' : 'letters');
  }

  /** Goes through the letters and both pages of symbols. */
  private turnLayer(direction: 'left' | 'right'): void {
    const at = this.showsLetters() ? 0 : TYPING_LAYERS.indexOf(this.layer);
    const step = direction === 'right' ? 1 : TYPING_LAYERS.length - 1;
    this.show(TYPING_LAYERS[(at + step) % TYPING_LAYERS.length]);
  }

  private turnSymbols(): void {
    this.show(this.layer === 'symbols' ? 'moreSymbols' : 'symbols');
  }

  private swipeBack(direction: Direction): void {
    switch (direction) {
      case 'up':
        this.enter();
        return;
      case 'down':
        this.host.hide();
        return;
      case 'left':
        this.show(this.emoji === null ? 'emoji' : 'letters');
        return;
      default:
        return;
    }
  }

  private swipeShift(direction: Direction): void {
    switch (direction) {
      case 'up':
        this.changeLanguage();
        return;
      case 'down':
        this.host.switchKeyboard();
        return;
      default:
        this.turnLayer(direction);
    }
  }

  /** Where no word can be corrected, holding shift would change only the other fields and languages. */
  private toggleCorrection(): void {
    if (this.session.isPrivate() || LANGUAGES[this.session.currentLanguage()].dictionary === null) return;
    this.changeSettings({ ...this.settings, corrects: !this.settings.corrects });
    this.notice = this.correctionNotice();
  }

  private correctionNotice(): string {
    const problem = this.session.lacksWords() ? this.missingNotice() : '';
    if (problem.length > 0) return problem;
    return this.settings.corrects ? this.texts.notices.correctionOn : this.texts.notices.correctionOff;
  }

  private repeatLetter(key: Key): void {
    this.host.edit(this.session.type(key.label, null));
    this.cancelRepeat();
    this.cancelRepeat = this.schedule(() => this.repeatLetter(key), REPEAT_MILLISECONDS);
  }

  /** The hold is felt already, so only the later deletions are felt here. */
  private repeatDelete(): void {
    this.host.edit(this.session.backspace());
    this.cancelRepeat();
    this.cancelRepeat = this.schedule(() => {
      this.feedback('delete');
      this.repeatDelete();
    }, DELETE_MILLISECONDS);
  }

  /** Sideways moves the keys for one hand; down hides the bottom row and up brings it back. */
  private swipeTwoFingers(direction: Direction): void {
    if (direction === 'left' || direction === 'right') this.changeHand(direction);
    else this.changeSettings({ ...this.settings, bottomRow: direction === 'up' });
  }

  /** Moves the keys to the swiped side; from the other side they first return to the full width. */
  private changeHand(direction: 'left' | 'right'): void {
    const opposite = direction === 'left' ? 'right' : 'left';
    this.changeSettings({ ...this.settings, hand: this.settings.hand === opposite ? 'both' : direction });
  }
}
