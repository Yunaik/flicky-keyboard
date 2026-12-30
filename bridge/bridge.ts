import type { Click, Host, Layer, Strength, View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import { lastGrapheme } from '../entry/src/main/ets/engine/grapheme';
import { storedName } from '../entry/src/main/ets/engine/downloads';
import type { Library } from '../entry/src/main/ets/engine/languages';
import { phoneLanguage } from '../entry/src/main/ets/engine/languages';
import type { Edit } from '../entry/src/main/ets/engine/session';
import { CONTEXT_LENGTH, PLAIN_FIELD, Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { EditAction, Screen } from '../entry/src/main/ets/engine/settings';
import { parseSettings, toned } from '../entry/src/main/ets/engine/settings';
import { textsFor } from '../entry/src/main/ets/engine/texts/all';
import type { FetchProblem, NoticeName } from '../entry/src/main/ets/engine/texts/texts';
import type { NativeEngine } from '../entry/src/main/ets/engine/wordbook';

/** What the app offers; every value that crosses is text, a number, a boolean or a file. */
export interface Phone extends NativeEngine {
  /** Gives a file of the app by its name. */
  read(name: string): ArrayBuffer;
  has(name: string): boolean;
  /** Fetches the files of a list of `Download` as JSON; the app answers with wordsArrived or wordsFailed. */
  fetchWords(downloads: string): void;
  edit(deleteBefore: number, insert: string): void;
  act(action: EditAction): void;
  moveCursor(steps: number): void;
  enter(): void;
  hide(): void;
  switchKeyboard(): void;
  paste(): void;
  vibrate(strength: Strength): void;
  click(sound: Click): void;
  keep(key: 'settings' | 'learned', value: string): void;
  /** A View as JSON with the number of the pressed key; palette, layout and faces are left out while they stay the same. */
  draw(view: string): void;
  /** Lets the user pick a background; the app answers with photoChosen. Absent where the app has no such picker. */
  choosePhoto?(): void;
  /** Opens the app of the keyboard. Absent on iOS, which allows a keyboard to open only the settings of the phone. */
  openApp?(): void;
  /** sync gets all the text before the cursor, up to CONTEXT_LENGTH; iOS gives less. */
  readonly givesAllText?: boolean;
  startTimer(callback: () => void, milliseconds: number): number;
  stopTimer(timer: number): void;
}

/** What the app calls. */
export interface Keyboard {
  /** capitalizes is false for a field that asks for no capitals. */
  enterField(isText: boolean, capitalizes: boolean, layer: Layer): void;
  /** hasOther says whether the field has text beside this one, such as after the cursor; without it that is unknown. */
  sync(text: string, hasOther?: boolean): void;
  /** The app does not give the text of its field. */
  loseText(): void;
  setScreen(width: number, height: number, isDark: boolean, isHalfFolded?: boolean): void;
  down(id: number, x: number, y: number, time: number): void;
  move(id: number, x: number, y: number): void;
  up(id: number): void;
  cancel(): void;
  tapBar(index: number): void;
  choose(row: string, option: number): void;
  /** The groups of emoji as JSON, each with the emoji in the user's skin tone; the first group has the last used ones. */
  emojiGroups(): string;
  pickEmoji(emoji: string): void;
  /** The grid of emoji now starts in this group. */
  scrolledTo(group: number): void;
  /** isSecret is true for a text that must not be stored, such as one from a password manager. */
  pasted(text: string, isSecret?: boolean): void;
  photoChosen(path: string): void;
  /** names are separated by spaces. */
  wordsArrived(names: string): void;
  wordsFailed(names: string, reason: FetchProblem): void;
  tell(notice: NoticeName): void;
  stop(): void;
  close(): void;
}

/** iOS may give only the current line or sentence before the cursor; known is what this keyboard wrote before it. */
export function wholeContext(known: string, given: string): string {
  const isPart = given.length > 0 ? known.endsWith(given) : known.endsWith('\n');
  return isPart ? known : given;
}

/** Gives the session the text that the app reports and returns all the text that is known now. */
function report(session: Session, known: string, given: string, givesAllText: boolean, hasOther?: boolean): string {
  const isEmpty = given === '' && hasOther === false;
  const text = givesAllText || isEmpty ? given : wholeContext(known, given);
  // iOS shows the text before a line only when the cursor gets there.
  if (!givesAllText) session.reveal(text);
  session.sync(text, hasOther);
  return text;
}

/** How many characters an edit may delete; certain counts those at the end of known that iOS showed. */
function allowedOf({ insert }: Edit, known: string, certain: number): number {
  if (insert.length > 0 || certain > 0) return certain;
  // iOS may give no text on a blank line; one character is then the line break before it. An emoji waits until iOS shows it.
  return lastGrapheme(known).length > 1 ? 0 : 1;
}

/** The parts of a view that take the longest to read and that most touches leave alone. */
const STEADY = ['palette', 'layout', 'faces'] as const;

/** Writes views as JSON without the steady parts that the app already has. */
function drawer(): (view: View) => string {
  let sent: Partial<View> = {};
  return (view) => {
    const known = STEADY.filter((part) => sent[part] === view[part]);
    sent = view;
    const pressed = view.pressed === null ? -1 : view.layout.keys.indexOf(view.pressed);
    return JSON.stringify({ ...view, pressed, ...Object.fromEntries(known.map((part) => [part, undefined])) });
  };
}

function groupsOf({ emoji, labels }: View): string {
  const { recent, skinTone } = emoji ?? { recent: [], skinTone: 0 };
  const groups = [{ icon: '🕘', emojis: recent }, ...EMOJI_GROUPS];
  return JSON.stringify(groups.map(({ icon, emojis }, at) => ({ name: labels.emojiGroups[at], icon, emojis, shown: emojis.map((one) => toned(one, skinTone)) })));
}

/** The settings show whether a tap opens the app, so the host has openApp only where the phone does. */
function appOpener(phone: Phone): Pick<Host, 'openApp'> {
  return phone.openApp === undefined ? {} : { openApp: () => phone.openApp?.() };
}

/** locale is the language of the texts, and phoneLocale the first one of the phone, for which there may be no texts. */
export function start(phone: Phone, settings: string, learned: string, locale: string, phoneLocale: string): Keyboard {
  let known = '';
  /** The end of known that iOS showed or that was written since; the cursor may have left the rest. */
  let certain = 0;
  let isTextField = true;
  let shown: View;
  const drawable = drawer();
  const apply = ({ deleteBefore, insert }: Edit): void => {
    known = (known.slice(0, Math.max(0, known.length - deleteBefore)) + insert).slice(-2 * CONTEXT_LENGTH);
    certain = Math.max(0, certain - deleteBefore) + insert.length;
    if (deleteBefore > 0 || insert.length > 0) phone.edit(deleteBefore, insert);
  };
  const write = (edit: Edit): void => {
    const allowed = allowedOf(edit, known, certain);
    if (edit.deleteBefore <= allowed) {
      apply(edit);
      return;
    }
    if (edit.insert.length === 0) {
      apply({ deleteBefore: allowed, insert: '' });
      session.shorten(allowed);
    }
    session.sync(known);
  };
  const host: Host = {
    edit: write,
    act: (action) => phone.act(action),
    moveCursor: (steps) => { known = ''; certain = 0; phone.moveCursor(steps); },
    enter: () => { known += '\n'; certain++; phone.enter(); },
    hide: () => phone.hide(),
    switchKeyboard: () => phone.switchKeyboard(),
    save: (saved) => phone.keep('settings', JSON.stringify(saved)),
    now: () => new Date(),
    choosePhoto: () => {
      if (phone.choosePhoto === undefined) controller.tell('noPhoto');
      else phone.choosePhoto();
    },
    ...appOpener(phone),
    paste: () => phone.paste(),
    fetchWords: (downloads) => phone.fetchWords(JSON.stringify(downloads)),
    phoneLanguage: phoneLanguage(phoneLocale),
    vibrate: (strength) => phone.vibrate(strength),
    click: (sound) => phone.click(sound),
  };
  const library: Library = {
    has: (name) => phone.has(storedName(name)),
    dictionary: (language) => phone.read(storedName(`${language}.dict`)),
    pairs: (language) => phone.read(storedName(`${language}.pairs`)),
    characters: (language) => phone.read(storedName(`${language}.words`)),
  };
  const session: Session = new Session(phone, library, learned.length === 0 ? [] : JSON.parse(learned) as string[], {
    learned: (words) => phone.keep('learned', JSON.stringify(words)),
    committed: (commit) => controller.wordFinished(commit),
  });
  const schedule = (callback: () => void, milliseconds: number): (() => void) => {
    const timer = phone.startTimer(callback, milliseconds);
    return () => phone.stopTimer(timer);
  };
  const controller: Controller = new Controller(session, host, textsFor(locale), parseSettings(settings), schedule, (view) => {
    shown = view;
    phone.draw(drawable(view));
  });
  return {
    enterField: (isText, capitalizes, layer) => {
      known = '';
      certain = 0;
      isTextField = isText;
      session.start('', isText ? { ...TEXT_FIELD, capitalize: capitalizes } : PLAIN_FIELD);
      controller.open(layer);
    },
    sync: (text, hasOther) => {
      known = report(session, known, text, phone.givesAllText === true, hasOther);
      certain = text.length;
      controller.refresh();
    },
    loseText: () => {
      known = '';
      certain = 0;
      session.loseContext();
      controller.refresh();
    },
    setScreen: (width, height, isDark, isHalfFolded) => {
      const screen: Screen = { width, height, halfFolded: isHalfFolded === true };
      controller.setSystemDark(isDark);
      controller.setScreen(screen);
    },
    down: (id, x, y, time) => controller.down(id, x, y, time),
    move: (id, x, y) => controller.move(id, x, y),
    up: (id) => controller.up(id),
    cancel: () => controller.cancel(),
    tapBar: (index) => controller.tapBar(index),
    choose: (row, option) => controller.choose(row, option),
    emojiGroups: () => groupsOf(shown),
    pickEmoji: (emoji) => controller.pickEmoji(emoji),
    scrolledTo: (group) => controller.scrolledTo(group),
    pasted: (text, isSecret) => controller.pasted(text, isTextField && isSecret !== true),
    photoChosen: (path) => controller.photoChosen(path),
    wordsArrived: (names) => controller.wordsArrived(names.split(' ')),
    wordsFailed: (names, reason) => controller.wordsFailed(names.split(' '), reason),
    tell: (notice) => controller.tell(notice),
    stop: () => {
      controller.cancel();
      controller.save();
    },
    close: () => {
      controller.close();
      session.close();
    },
  };
}
