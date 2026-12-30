import type { Language } from './languages';
import { shifted } from './casing';
import { graphemes } from './grapheme';
import type { Icon } from './icons';
import { actionIcon, EMOJI_ICONS, iconIn } from './icons';
import { LANGUAGES } from './languages';
import type { Key, KeyKind, Layout } from './layout';
import type { Settings, Shortcut } from './settings';
import { ACTION_NAMES } from './settings';
import type { Texts } from './texts/texts';
import { themeTitle } from './texts/titles';
import type { GroupName, Palette, ThemeName } from './theme';
import { paletteFor, themeNamed } from './theme';
import { parts } from './tint';

/** How one key looks; an empty colour is not drawn. */
export interface Face {
  /** Names the key for a screen reader when it has an icon. */
  label: string;
  /** Drawn in place of the label when it is not empty. */
  icon: Icon | '';
  size: number;
  ink: string;
  color: string;
}

/** The settings that labels and colours depend on; the others can change without a new face. */
export type FaceSettings = Pick<Settings, 'theme' | 'scheme' | 'hue' | 'keyLayout' | 'icons' | 'action' | 'shortcuts'>;

/** What the labels and colours of the keys depend on. */
export interface Scene {
  texts: Texts;
  settings: FaceSettings;
  isSystemDark: boolean;
  language: Language;
  /** The letter keys show letters, not symbols. */
  hasLetters: boolean;
  /** The letter keys show their shortcuts. */
  showsShortcuts: boolean;
  isUpper: boolean;
  isLocked: boolean;
  isCorrecting: boolean;
  /** The marked group of the emoji panel, or -1. */
  emojiGroup: number;
}

const WIDE_SPACE = 5;
const SHORTCUT_LABEL_LENGTH = 4;
const CLIP_LABEL_LENGTH = 20;
/** Follows the name of a group that a tap opens. */
const GROUP_MARK = ' ›';
const SPECIAL: KeyKind[] = ['shift', 'page', 'back', 'layer', 'emojiGroup', 'search'];
const BOXES: KeyKind[] = ['theme', 'group', 'setting'];
const PANEL_KINDS: KeyKind[] = [...BOXES, 'clip', 'paste', 'character'];
/** How much of the letter colour fills a box in themes without key shapes. */
const BOX_FILL = 0.1;

/** A text on one line, cut after so many characters. */
export function shorten(text: string, length: number): string {
  const letters = graphemes(text.replace(/\s+/g, ' '));
  return letters.length > length ? `${letters.slice(0, length - 1).join('')}…` : letters.join('');
}

export function shortcutLabel(shortcut: Shortcut | undefined, { keys }: Texts): string {
  switch (shortcut?.kind) {
    case 'action':
      return shortcut.action === 'selectAll' ? keys.all : keys[shortcut.action];
    case 'undo':
      return keys.undo;
    case 'text':
      return shorten(shortcut.text, SHORTCUT_LABEL_LENGTH);
    default:
      return '·';
  }
}

function letterLabel(letter: string, scene: Scene): string {
  if (scene.showsShortcuts) return shortcutLabel(scene.settings.shortcuts[letter], scene.texts);
  const name = scene.hasLetters ? LANGUAGES[scene.language].keyNames[letter] : undefined;
  if (name !== undefined && !scene.isUpper) return name;
  return scene.hasLetters && scene.isUpper ? shifted(letter, scene.language) : letter;
}

/** The action button leads from the symbols to the letters, which has no picture. */
function leadsBack({ settings, hasLetters }: Scene): boolean {
  return settings.action === 'symbols' && !hasLetters;
}

/** The labels that differ from the key's own. */
const LABELS: Partial<Record<KeyKind, (key: Key, scene: Scene) => string>> = {
  letter: (key, scene) => letterLabel(key.label, scene),
  extra: (key, scene) => LANGUAGES[scene.language].keyNames[key.label] ?? (scene.isUpper ? shifted(key.label, scene.language) : key.label),
  space: (key, scene) => LANGUAGES[scene.language].name + (key.w >= WIDE_SPACE ? `  ·  ${scene.texts.keys.holdToTalk}` : ''),
  action: (_key, scene) => (leadsBack(scene) ? 'ABC' : scene.texts.settings.action.options[ACTION_NAMES.indexOf(scene.settings.action)]),
  back: (_key, { texts }) => texts.labels.remove,
  emojiGroup: (key, { texts }) => texts.labels.emojiGroups[Number(key.label)],
  search: (_key, { texts }) => texts.labels.search,
  character: (key) => shorten(key.label, CLIP_LABEL_LENGTH),
  clip: (key) => shorten(key.label, CLIP_LABEL_LENGTH),
  paste: (_key, { texts }) => texts.keys.pasteButton,
  setting: (_key, { texts }) => texts.keys.done,
  theme: (key, { texts }) => themeTitle(themeNamed(key.label), texts),
  group: (key, { texts }) => texts.themeGroups[key.label as GroupName] + GROUP_MARK,
};

function shiftIcon(scene: Scene): 'shift' | 'shift_on' | 'shift_lock' | 'shift_exact' {
  if (!scene.isCorrecting) return 'shift_exact';
  if (scene.isLocked) return 'shift_lock';
  return scene.isUpper ? 'shift_on' : 'shift';
}

const ICONS: Partial<Record<KeyKind, (scene: Scene, key: Key) => Icon | ''>> = {
  shift: (scene) => iconIn(scene.settings.icons, shiftIcon(scene)),
  back: ({ settings }) => iconIn(settings.icons, 'backspace'),
  action: (scene) => (leadsBack(scene) ? '' : actionIcon(scene.settings.action, scene.settings.icons)),
  emojiGroup: (_scene, key) => EMOJI_ICONS[Number(key.label)],
  search: () => 'search',
};

/** Words on a letter key, such as "paste", must fit its width. */
function sizeOf(kind: KeyKind, label: string): number {
  switch (kind) {
    case 'action':
      return label.length > 2 ? 14 : 20;
    case 'letter':
      return label.length > 2 ? 12 : 22;
    case 'period':
    case 'extra':
      return 22;
    default:
      return BOXES.includes(kind) ? 13 : 15;
  }
}

/** A see-through form of a "#RRGGBB" colour that both the browser and ArkUI read. */
function faint(color: string): string {
  const [red, green, blue] = parts(color);
  return `rgba(${red}, ${green}, ${blue}, ${BOX_FILL})`;
}

function colorsOf({ kind, label }: Key, palette: Palette, { emojiGroup }: Scene): { ink: string; color: string } {
  if (kind === 'emojiGroup' && Number(label) === emojiGroup) return { ink: palette.ink, color: palette.pressed };
  if (kind === 'action') return { ink: palette.agentInk, color: palette.agent };
  if (SPECIAL.includes(kind)) return { ink: palette.specialInk, color: palette.special };
  const isBareBox = palette.key.length === 0 && PANEL_KINDS.includes(kind);
  return { ink: palette.ink, color: isBareBox ? faint(palette.ink) : palette.key };
}

/** A theme's accent, or its board when it has none, for its box in the picker. */
function sampleOf(theme: ThemeName, scene: Scene): { ink: string; color: string } {
  const { ink, agent, agentInk, board } = paletteFor({ ...scene.settings, theme, keyLayout: 'theme' }, scene.isSystemDark);
  return agent.length > 0 ? { ink: agentInk, color: agent } : { ink, color: board[0] };
}

/** The action button when it is in the bar and not on the board. */
export function actionFace(palette: Palette, scene: Scene): Face {
  const [face] = facesOf({ columns: 1, rows: 1, keys: [{ kind: 'action', label: 'action', x: 0, y: 0, w: 1 }] }, palette, scene);
  return face;
}

/** One face for each key of a layout. */
export function facesOf(layout: Layout, palette: Palette, scene: Scene): Face[] {
  return layout.keys.map((key) => {
    const label = LABELS[key.kind]?.(key, scene) ?? key.label;
    const colors = key.kind === 'theme' ? sampleOf(themeNamed(key.label), scene) : colorsOf(key, palette, scene);
    return { label, icon: ICONS[key.kind]?.(scene, key) ?? '', size: sizeOf(key.kind, label), ...colors };
  });
}
