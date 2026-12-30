import type { ActionName } from './settings';
import type { SettingName } from './texts/texts';

/** The keys whose picture depends on the set that the user chose. */
type KeyIcon = 'shift' | 'shift_on' | 'shift_lock' | 'shift_exact' | 'backspace' | 'agent';
type EmojiIcon = 'clock' | 'smile' | 'paw' | 'food' | 'ball' | 'car' | 'bulb' | 'heart' | 'flag' | 'search';
type RowIcon = 'palette' | 'shapes' | 'keys' | 'moon' | 'height' | 'lift' | 'hand' | 'band' | 'popup' | 'row' | 'button' | 'dot' | 'bar' | 'split' | 'sound'
  | 'vibrate' | 'swipe' | 'timer' | 'speed' | 'bolt' | 'check' | 'cap' | 'learn' | 'read' | 'zones' | 'aim' | 'pin' | 'quote' | 'plus' | 'mail';

/** The pictures in resources/base/media. */
export type Icon = KeyIcon | EmojiIcon | RowIcon | 'enter' | 'hash' | 'undo' | 'globe' | 'clip' | 'book' | 'sliders' | 'hide'
  | 'shift_tone' | 'shift_exact_tone' | 'backspace_tone' | 'agent_tone'
  | 'shift_arrow' | 'shift_on_arrow' | 'shift_lock_arrow' | 'shift_exact_arrow' | 'backspace_arrow';

export type IconSet = 'line' | 'tone' | 'arrow';
export const ICON_SETS: IconSet[] = ['line', 'tone', 'arrow'];

/** The pictures of a set that differ from the rounded lines. */
const OWN: Record<IconSet, Partial<Record<KeyIcon, Icon>>> = {
  line: {},
  tone: { shift: 'shift_tone', shift_exact: 'shift_exact_tone', backspace: 'backspace_tone', agent: 'agent_tone' },
  arrow: {
    shift: 'shift_arrow', shift_on: 'shift_on_arrow', shift_lock: 'shift_lock_arrow', shift_exact: 'shift_exact_arrow', backspace: 'backspace_arrow',
  },
};

export function iconIn(set: IconSet, icon: KeyIcon): Icon {
  return OWN[set][icon] ?? icon;
}

/** For the last used emoji and then for each group of emoji.ts. */
export const EMOJI_ICONS: Icon[] = ['clock', 'smile', 'paw', 'food', 'ball', 'car', 'bulb', 'heart', 'flag'];

const ACTION_ICONS: Record<Exclude<ActionName, 'agent'>, Icon> = {
  enter: 'enter', emoji: 'smile', symbols: 'hash', undo: 'undo', language: 'globe', clipboard: 'clip', dictionary: 'book', settings: 'sliders', hide: 'hide',
};

export function actionIcon(action: ActionName, set: IconSet): Icon {
  return action === 'agent' ? iconIn(set, 'agent') : ACTION_ICONS[action];
}

export const SETTING_ICONS: Record<SettingName, Icon> = {
  theme: 'palette', icons: 'shapes', keyLayout: 'keys', scheme: 'moon', size: 'height', lift: 'lift', hand: 'hand', highlightsRow: 'band', popUps: 'popup',
  languages: 'globe', bottomRow: 'row', action: 'button', numberRow: 'hash', periodKey: 'dot', bar: 'bar', split: 'split',
  sound: 'sound', vibration: 'vibrate', swipeReach: 'swipe', holdTime: 'timer', deleteSpeed: 'speed', holdsShortcut: 'bolt',
  corrects: 'check', capitalizes: 'cap', learnsWords: 'learn', readsPrevious: 'read', touchZones: 'zones', learnsTouch: 'aim',
  skinTone: 'smile', shortcut: 'plus', words: 'book', clips: 'clip', feedback: 'mail', suggestsNext: 'bulb', pinsPhrases: 'pin', phrases: 'quote',
};
