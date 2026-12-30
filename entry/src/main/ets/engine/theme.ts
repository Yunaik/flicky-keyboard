import type { GalleryGroupName, GalleryName, Shape } from './gallery';
import { CRISP, GALLERY, GALLERY_GROUPS, PILL, ROUND, SOFT } from './gallery';
import { contrast, mix, READABLE } from './tint';

type ClassicName =
  | 'lagoon' | 'sunset' | 'flat' | 'keys' | 'glass' | 'black' | 'contrast' | 'mechanical' | 'cobalt' | 'chalkboard'
  | 'snow' | 'slate' | 'coral' | 'navy' | 'mint' | 'mountains' | 'dunes' | 'color' | 'photo';
/** A picture behind the keys; "photo" is the user's own. */
export type Backdrop = '' | 'mountains' | 'dunes' | 'photo';
export type Scheme = 'auto' | 'light' | 'dark';
export type ThemeName = ClassicName | GalleryName;
/** The shape of the keys: the theme's own, letters without key shapes, or one of the others in the theme's colours. */
export type KeyLayout = 'theme' | 'flat' | 'square' | 'soft' | 'round' | 'pill';
export const SCHEME_NAMES: Scheme[] = ['auto', 'light', 'dark'];
export const KEY_LAYOUTS: KeyLayout[] = ['theme', 'flat', 'square', 'soft', 'round', 'pill'];

/** The colours and shapes of one look; an empty colour is not drawn. */
export interface Palette {
  /** The board runs from the first colour at the top to the second at the bottom. */
  board: [string, string];
  backdrop: Backdrop;
  /** How much black lies over the picture, from 0 to 1, so that white letters stay readable. */
  shade: number;
  /** The strip behind the middle row. */
  band: string;
  key: string;
  /** Shift, backspace and the layer key. */
  special: string;
  specialInk: string;
  agent: string;
  agentInk: string;
  pressed: string;
  ink: string;
  quiet: string;
  edge: string;
  /** Free space around each key. */
  gap: number;
  radius: number;
  /** The height of the lower edge, for keys that look raised. */
  depth: number;
}

const PLAIN = { backdrop: '' as Backdrop, shade: 0 };
const FLAT_SHAPE = { ...PLAIN, key: '', special: '', agent: '', edge: '', gap: 0, radius: 8, depth: 0 };
const KEY_SHAPE = { ...PLAIN, band: '', gap: 3, radius: 6, depth: 1 };

const FLAT_LIGHT: Palette = {
  ...FLAT_SHAPE, board: ['#F6F7F9', '#F6F7F9'], band: '#E4E7EC', agentInk: '#15181E', pressed: '#BFC7D4',
  ink: '#15181E', specialInk: '#15181E', quiet: '#565E6C',
};
const FLAT_DARK: Palette = {
  ...FLAT_SHAPE, board: ['#17191D', '#17191D'], band: '#24272D', agentInk: '#F2F4F7', pressed: '#4A515E',
  ink: '#F2F4F7', specialInk: '#F2F4F7', quiet: '#A3ABB9',
};
const KEYS_LIGHT: Palette = {
  ...KEY_SHAPE, board: ['#D3D7DE', '#D3D7DE'], key: '#FFFFFF', special: '#AEB5C1', agent: '#1C5FD6', agentInk: '#FFFFFF',
  pressed: '#8F99A9', ink: '#111318', specialInk: '#111318', quiet: '#474E5B', edge: '#8D94A0',
};
const KEYS_DARK: Palette = {
  ...KEY_SHAPE, board: ['#202226', '#202226'], key: '#4B4F57', special: '#33363C', agent: '#1C5FD6', agentInk: '#FFFFFF',
  pressed: '#6A717D', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#B9BFCA', edge: '#0F1012',
};
const GLASS_LIGHT: Palette = {
  ...PLAIN, board: ['#EEF2F7', '#DCE3EC'], band: '', key: '#FAFCFE', special: '#E6ECF3', agent: '#0A66D8', agentInk: '#FFFFFF',
  pressed: '#BCC9DA', ink: '#12161C', specialInk: '#12161C', quiet: '#4C5766', edge: '#FFFFFF', gap: 3, radius: 12, depth: 0,
};
const GLASS_DARK: Palette = {
  ...PLAIN, board: ['#2A2F37', '#1B1F25'], band: '', key: '#434A55', special: '#353B45', agent: '#0A66D8', agentInk: '#FFFFFF',
  pressed: '#6B7687', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#B7C0CD', edge: '#59626F', gap: 3, radius: 12, depth: 0,
};
const BLACK: Palette = {
  ...FLAT_SHAPE, board: ['#000000', '#000000'], band: '', agentInk: '#7FB2FF', pressed: '#3A3F48', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#A7AEBA',
};
const CONTRAST_LIGHT: Palette = {
  ...PLAIN, board: ['#FFFFFF', '#FFFFFF'], band: '', key: '#FFFFFF', special: '#FFE45C', agent: '#000000', agentInk: '#FFFFFF',
  pressed: '#FFC400', ink: '#000000', specialInk: '#000000', quiet: '#000000', edge: '#000000', gap: 2, radius: 4, depth: 1,
};
const CONTRAST_DARK: Palette = {
  ...PLAIN, board: ['#000000', '#000000'], band: '', key: '#000000', special: '#4A3F00', agent: '#FFE45C', agentInk: '#000000',
  pressed: '#8A6D00', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#FFFFFF', edge: '#FFFFFF', gap: 2, radius: 4, depth: 1,
};
const MECHANICAL_LIGHT: Palette = {
  ...PLAIN, board: ['#B9BDC4', '#A9AEB6'], band: '', key: '#F2F0EA', special: '#D6D3CA', agent: '#C8501E', agentInk: '#FFFFFF',
  pressed: '#CFCBC0', ink: '#24262B', specialInk: '#24262B', quiet: '#2F333A', edge: '#8A877E', gap: 2, radius: 5, depth: 5,
};
const MECHANICAL_DARK: Palette = {
  ...PLAIN, board: ['#1A1C20', '#121317'], band: '', key: '#3A3D44', special: '#2A2D33', agent: '#B8481A', agentInk: '#FFFFFF',
  pressed: '#555A64', ink: '#F4F2EC', specialInk: '#F4F2EC', quiet: '#B5BAC4', edge: '#0A0B0D', gap: 2, radius: 5, depth: 5,
};
const SUNSET: Palette = {
  ...FLAT_SHAPE, board: ['#5B2A6E', '#A23B4E'], band: '', agentInk: '#FFE3B8', pressed: '#7D3560', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#F3DDE6',
};
const MINT_LIGHT: Palette = {
  ...KEY_SHAPE, board: ['#CFE9DF', '#CFE9DF'], key: '#F5FCF9', special: '#A9D3C3', agent: '#136B50', agentInk: '#FFFFFF',
  pressed: '#8CC0AD', ink: '#0E2B22', specialInk: '#0E2B22', quiet: '#2B5143', edge: '#A0C9B9', depth: 0, radius: 10,
};
const MINT_DARK: Palette = {
  ...KEY_SHAPE, board: ['#12241E', '#12241E'], key: '#28473C', special: '#1C352C', agent: '#8FD9BE', agentInk: '#0E2B22',
  pressed: '#437262', ink: '#EAF8F2', specialInk: '#EAF8F2', quiet: '#A4CDBD', edge: '#12241E', depth: 0, radius: 10,
};

/** White letters straight on a colour gradient. */
function gradient(top: string, bottom: string, pressed: string, agentInk: string): Palette {
  return {
    ...FLAT_SHAPE, board: [top, bottom], band: '', agentInk, pressed, ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#F1F3F8',
  };
}

const LAGOON = gradient('#0C6B68', '#4A3A8C', '#2C5178', '#B8F5E2');
const NAVY = gradient('#14264D', '#14264D', '#3A5288', '#9CC2FF');
const SLATE = gradient('#3E4853', '#3E4853', '#5F6C7A', '#A9D3FF');
const PHOTO: Palette = { ...gradient('#30343B', '#30343B', '#5A616D', '#FFFFFF'), backdrop: 'photo', shade: 0.6 };
const MOUNTAINS: Palette = { ...gradient('#23415E', '#16302F', '#4A6C86', '#BFE6FF'), backdrop: 'mountains' };
const DUNES: Palette = { ...gradient('#6B3B4A', '#5E3A22', '#8A5648', '#FFE2B5'), backdrop: 'dunes' };
const CORAL: Palette = {
  ...KEY_SHAPE, board: ['#F7B5A6', '#F7B5A6'], key: '#FFF5F2', special: '#EE9A88', agent: '#A3321C', agentInk: '#FFFFFF',
  pressed: '#E58C79', ink: '#3A120A', specialInk: '#3A120A', quiet: '#5C2417', edge: '#DE8B79', depth: 0, radius: 10,
};
const COBALT: Palette = {
  ...KEY_SHAPE, board: ['#000000', '#000000'], key: '#565656', special: '#1F1F1F', agent: '#1F1F1F', agentInk: '#35C3FF',
  pressed: '#0B6C96', ink: '#FFFFFF', specialInk: '#35C3FF', quiet: '#C4C4C4', edge: '#2B2B2B', gap: 1, radius: 3,
};
const CHALKBOARD: Palette = {
  ...FLAT_SHAPE, board: ['#4A4C4E', '#232526'], band: '', agentInk: '#9ADBE0', pressed: '#4E5D5F', ink: '#CDEBEC',
  specialInk: '#9ADBE0', quiet: '#C6DADB',
};
const SNOW: Palette = {
  ...KEY_SHAPE, board: ['#1B2A49', '#0C4AA8'], key: '#2C4A7E', special: '#1F3A6B', agent: '#1F3A6B', agentInk: '#FFFFFF',
  pressed: '#4C6DA6', ink: '#FFFFFF', specialInk: '#FFFFFF', quiet: '#DCE6F7', edge: '#3B5C94', depth: 0, radius: 2, gap: 2,
};

export const HUE_STEP = 30;

/** A "#RRGGBB" colour from hue in degrees and saturation and lightness from 0 to 1. */
function hsl(hue: number, saturation: number, lightness: number): string {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const part = (offset: number): string => {
    const at = (offset + hue / 30) % 12;
    const value = lightness - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0').toUpperCase();
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

/** A whole look from one colour. */
export function paletteFromHue(hue: number, isDark: boolean): Palette {
  const tone = (saturation: number, lightness: number): string => hsl(hue, saturation, lightness);
  const [board, key, special, pressed] = isDark
    ? [tone(0.35, 0.1), tone(0.3, 0.2), tone(0.35, 0.15), tone(0.3, 0.3)]
    : [tone(0.45, 0.85), tone(0.6, 0.97), tone(0.35, 0.75), tone(0.35, 0.67)];
  const ink = isDark ? tone(0.4, 0.95) : tone(0.5, 0.1);
  return {
    ...KEY_SHAPE, board: [board, board], key, special, agent: isDark ? tone(0.6, 0.8) : tone(0.7, 0.22),
    agentInk: isDark ? tone(0.5, 0.1) : '#FFFFFF', pressed, ink, specialInk: ink, quiet: isDark ? tone(0.25, 0.78) : tone(0.4, 0.22),
    edge: special, depth: 0, radius: 10,
  };
}

export interface Theme {
  title: string;
  light: Palette;
  dark: Palette;
}

function same(title: string, palette: Palette): Theme {
  return { title, light: palette, dark: palette };
}

const CLASSICS: Record<ClassicName, Theme> = {
  lagoon: same('Lagoon', LAGOON),
  sunset: same('Sunset', SUNSET),
  flat: { title: 'Flat', light: FLAT_LIGHT, dark: FLAT_DARK },
  keys: { title: 'Keys', light: KEYS_LIGHT, dark: KEYS_DARK },
  glass: { title: 'Glass', light: GLASS_LIGHT, dark: GLASS_DARK },
  black: same('Black', BLACK),
  contrast: { title: 'Contrast', light: CONTRAST_LIGHT, dark: CONTRAST_DARK },
  mechanical: { title: 'Mechanical', light: MECHANICAL_LIGHT, dark: MECHANICAL_DARK },
  cobalt: same('Cobalt', COBALT),
  chalkboard: same('Chalkboard', CHALKBOARD),
  snow: same('Snow', SNOW),
  slate: same('Slate', SLATE),
  coral: same('Coral', CORAL),
  navy: same('Navy', NAVY),
  mint: { title: 'Mint', light: MINT_LIGHT, dark: MINT_DARK },
  mountains: same('Mountains', MOUNTAINS),
  dunes: same('Dunes', DUNES),
  color: { title: 'My colour', light: paletteFromHue(0, false), dark: paletteFromHue(0, true) },
  photo: same('My photo', PHOTO),
};

const THEMES: Record<ThemeName, Theme> = { ...CLASSICS, ...GALLERY };

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

export type GroupName = GalleryGroupName | 'Classic';

/** What the theme picker shows at once. */
export interface ThemeGroup {
  title: GroupName;
  names: ThemeName[];
}

export const THEME_GROUPS: ThemeGroup[] = [...GALLERY_GROUPS, { title: 'Classic', names: Object.keys(CLASSICS) as ClassicName[] }];

/** The place of the group with this theme in THEME_GROUPS. */
export function groupOf(theme: ThemeName): number {
  const group = THEME_GROUPS.findIndex(({ names }) => names.includes(theme));
  if (group < 0) throw new Error(`${theme} is in no group`);
  return group;
}

/** The English name of a theme; the texts have what the user reads. */
export function themeLabel(name: ThemeName): string {
  return THEMES[name].title;
}

/** What decides the colours: the stored choice and the system's light or dark mode. */
export interface Look {
  theme: ThemeName;
  scheme: Scheme;
  hue: number;
  keyLayout: KeyLayout;
}

const LAYOUT_SHAPES: Record<Exclude<KeyLayout, 'theme' | 'flat'>, Shape> = { square: CRISP, soft: SOFT, round: ROUND, pill: PILL };
/** How much of the accent colour the strip behind the middle row gets. */
const STRIP_TINT = 0.07;
/** How far keys move from the board, away from the letters or, where the board is too light or dark for that, towards them. */
const KEY_LIFT = 0.24;
const KEY_TINT = 0.08;
/** The least contrast between a key and the board. */
const VISIBLE = 1.1;
const PRESSED_TINT = 0.2;

/** The two ends of the board; first the one that is closer to the colour of the letters. */
function byInk({ board, ink }: Palette): string[] {
  return [...board].sort((a, b) => contrast(a, ink) - contrast(b, ink));
}

/** Letters straight on the board; colours that were made for a key stay where they are readable without it. */
function withoutKeys(palette: Palette): Palette {
  const { board, ink, specialInk, agent, agentInk } = palette;
  const band = board[0] === board[1] ? mix(board[0], agent, STRIP_TINT) : '';
  const isReadable = (color: string): boolean => [...board, band].every((under) => under.length === 0 || contrast(color, under) >= READABLE);
  const firstReadable = (...colors: string[]): string => colors.find(isReadable) ?? ink;
  return { ...palette, ...FLAT_SHAPE, band, pressed: mix(byInk(palette)[0], ink, PRESSED_TINT), specialInk: firstReadable(specialInk), agentInk: firstReadable(agent, agentInk) };
}

/** Keys for a theme that has none, darker or lighter than the whole gradient so that they show in each row. */
function withKeys(palette: Palette): Palette {
  const { ink } = palette;
  const [nearInk, farFromInk] = byInk(palette);
  const away = contrast(ink, '#000000') > contrast(ink, '#FFFFFF') ? '#000000' : '#FFFFFF';
  const lifted = mix(farFromInk, away, KEY_LIFT);
  const key = contrast(lifted, farFromInk) >= VISIBLE ? lifted : mix(nearInk, ink, KEY_TINT);
  return { ...palette, band: '', key, special: key, agent: key };
}

function shaped(palette: Palette, layout: KeyLayout): Palette {
  const isFlat = palette.key.length === 0;
  switch (layout) {
    case 'theme':
      return palette;
    case 'flat':
      return isFlat ? palette : withoutKeys(palette);
    default:
      return { ...(isFlat ? withKeys(palette) : palette), ...LAYOUT_SHAPES[layout] };
  }
}

function ownPalette({ theme, scheme, hue }: Look, isSystemDark: boolean): Palette {
  const isDark = scheme === 'auto' ? isSystemDark : scheme === 'dark';
  if (theme === 'color') return paletteFromHue(hue, isDark);
  return isDark ? THEMES[theme].dark : THEMES[theme].light;
}

export function paletteFor(look: Look, isSystemDark: boolean): Palette {
  return shaped(ownPalette(look, isSystemDark), look.keyLayout);
}

/** The colours of a word in the bar, and of the part that a moving finger has filled. */
export interface Spot {
  color: string;
  ink: string;
  fill: string;
}

const LEAST_SPOT = 1.5;
const LEAST_FILL = 1.15;
const FILL_SHARES = [0.28, 0.6, 1];
const WRITTEN_TINT = 0.12;

/** The filled part moves away from the letters, or towards them where there is no room. */
function spotOf(color: string, ink: string): Spot {
  const away = contrast(ink, '#000000') > contrast(ink, '#FFFFFF') ? '#000000' : '#FFFFFF';
  const fill = FILL_SHARES.map((share) => mix(color, away, share)).find((candidate) => contrast(candidate, color) >= LEAST_FILL);
  return { color, ink, fill: fill ?? mix(color, ink, WRITTEN_TINT) };
}

/** next: the word that a swipe to the right writes, in the accent colour of the theme; written: the chosen word once it is in the text. */
export function barColors({ board, ink, quiet, agent, agentInk }: Palette): { quiet: string; next: Spot; written: Spot } {
  const shows = (color: string): boolean => board.every((back) => contrast(color, back) >= LEAST_SPOT);
  const [color, letters] = agent === '' ? [agentInk, board[0]] : shows(agent) ? [agent, agentInk] : [agentInk, agent];
  return { quiet, next: spotOf(color, letters), written: spotOf(mix(board[0], ink, WRITTEN_TINT), ink) };
}

/** The colours of the pages that stand above the keys. */
export interface Sheet {
  isDark: boolean;
  ground: string;
  card: string;
  ink: string;
  quiet: string;
  /** Behind an option that is not chosen. */
  chip: string;
  accent: string;
  onAccent: string;
}

const CARD_LIFT = 0.09;
const CHIP_TINT = 0.06;

/** Takes the first colour that is readable on all of these. */
function readableOn(backs: string[], ...colors: string[]): string {
  const found = colors.find((color) => backs.every((back) => contrast(color, back) >= READABLE));
  if (found === undefined) throw new Error(`none of ${colors.join(' ')} is readable on ${backs.join(' and ')}`);
  return found;
}

export function sheetOf({ board: [ground], ink, quiet, agent, agentInk, specialInk }: Palette): Sheet {
  const isDark = contrast(ink, '#000000') > contrast(ink, '#FFFFFF');
  const card = isDark ? mix(ground, '#FFFFFF', CARD_LIFT) : '#FFFFFF';
  const backs = [ground, card];
  const accent = readableOn(backs, ...[agent, agentInk, specialInk].filter((color) => color !== ''), ink);
  return {
    isDark, ground, card, ink, quiet: readableOn(backs, quiet, ink), chip: mix(card, ink, CHIP_TINT), accent, onAccent: readableOn([accent], card, ground, '#FFFFFF', '#000000'),
  };
}
