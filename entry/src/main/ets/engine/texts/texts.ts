import type { GroupName } from '../theme';

/** The settings that have a title and an explanation, by the names of their rows. */
export type SettingName = 'icons' | 'keyLayout' | 'scheme' | 'size' | 'lift' | 'hand' | 'highlightsRow' | 'popUps' | 'bottomRow' | 'action' | 'numberRow'
  | 'periodKey' | 'bar' | 'split' | 'sound' | 'vibration' | 'swipeReach' | 'holdTime' | 'deleteSpeed' | 'holdsShortcut' | 'corrects' | 'capitalizes' | 'learnsWords'
  | 'readsPrevious' | 'touchZones' | 'learnsTouch' | 'suggestsNext' | 'pinsPhrases' | 'phrases' | 'skinTone' | 'theme' | 'languages' | 'shortcut' | 'words' | 'clips' | 'feedback';

export type SectionName = 'look' | 'keys' | 'touch' | 'typing' | 'emoji' | 'own' | 'experimental';

export type StatisticName = 'week' | 'today' | 'allWords' | 'corrected' | 'all' | 'lastWeek' | 'best' | 'start' | 'words' | 'letters' | 'deleted' | 'shortcuts'
  | 'emoji' | 'learned' | 'aim' | 'left' | 'right' | 'high' | 'low' | 'onlyNumbers';

/** Why the words of a language did not come. */
export type FetchProblem = 'wordsNeedAccess' | 'wordsOffline' | 'wordsNotFound' | 'wordsMissing' | 'wordsDamaged';

/** What the bar above the keys says; {} stands for a word, a key or a theme. */
export type NoticeName = 'theme' | 'nextColour' | 'nextPhoto' | 'clips' | 'talk' | 'agent' | 'spell' | 'newWord' | 'tapKey' | 'tapToRemove' | 'noShortcut'
  | 'backTo' | 'added' | 'forgot' | 'correctionOn' | 'correctionOff' | 'noPhoto' | 'needsAccess' | 'cannotSelect' | 'selectFirst' | 'emptyClipboard'
  | 'pasteDenied' | 'pasteFailed' | 'pasteTooLate' | 'photoFailed' | 'fetching' | 'wordsReady' | 'pinned' | 'writePhrase' | FetchProblem;

export type KeyLabel = 'all' | 'cut' | 'copy' | 'paste' | 'undo' | 'done' | 'pasteButton';

export interface SettingText {
  title: string;
  hint: string;
  /** In the order of the stored values; empty for a switch. */
  options: string[];
}

/** What the shells write on their own views. */
export interface Labels {
  done: string;
  search: string;
  backToEmoji: string;
  /** Backspace. */
  remove: string;
  forget: string;
  needsAccess: string;
  /** The groups of emoji, with the last used ones first. */
  emojiGroups: string[];
}

/** Every text of the keyboard in one language. */
export interface Texts {
  /** The first question: which language the user writes. */
  start: { title: string; hint: string };
  settingsTitle: string;
  statisticsTitle: string;
  /** Explains the first swipe in the bar. */
  lesson: string;
  offOn: string[];
  settings: Record<SettingName, SettingText>;
  sections: Record<SectionName, string>;
  statistics: Record<StatisticName, string>;
  /** From Sunday to Saturday. */
  weekdays: string[];
  nextLanguage: string;
  tapToForget: string;
  noWords: string;
  addWord: string;
  /** {} stands for the sentence. */
  phrases: { ask: string; refuse: string; add: string; addHint: string; tapToRemove: string; none: string };
  myColour: string;
  myPhoto: string;
  themeGroups: Record<GroupName, string>;
  shortcutSet: (key: string, text: string) => string;
  notices: Record<NoticeName, string>;
  keys: Record<KeyLabel, string>;
  labels: Labels;
}

export function filled(text: string, value: string): string {
  return text.split('{}').join(value);
}
