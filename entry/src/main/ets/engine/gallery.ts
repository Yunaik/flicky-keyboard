import type { Palette, Theme } from './theme';
import { contrast, mix, READABLE } from './tint';

export type GalleryName =
  | 'cupertino' | 'clear' | 'paper' | 'graphite' | 'tuxedo' | 'titanium' | 'fog' | 'bare' | 'hairline' | 'onyx'
  | 'signalBlue' | 'indigo' | 'teal' | 'fern' | 'tangerine' | 'rose' | 'record' | 'violet' | 'highlighter' | 'blueInk'
  | 'sky' | 'blush' | 'sage' | 'lilac' | 'butter' | 'peach' | 'ice' | 'duneSand' | 'pistachio' | 'heather'
  | 'midnight' | 'pine' | 'aubergine' | 'espresso' | 'petrol' | 'bordeaux' | 'storm' | 'moss' | 'deepSea' | 'blackcurrant'
  | 'dawn' | 'dusk' | 'horizon' | 'pearl' | 'glacier' | 'haze' | 'sorbet' | 'meadow' | 'tide' | 'ember';

export type Shape = Pick<Palette, 'gap' | 'radius' | 'depth'>;
type Extra = Partial<Pick<Palette, 'specialInk' | 'agentInk' | 'edge' | 'band' | 'pressed'>>;
/** The board is one colour, or "top>bottom". */
type Tones = [board: string, key: string, special: string, agent: string, ink: string, extra?: Extra];

const IOS: Shape = { gap: 3, radius: 5, depth: 1 };
export const SOFT: Shape = { gap: 3, radius: 9, depth: 0 };
export const ROUND: Shape = { gap: 3, radius: 13, depth: 0 };
export const PILL: Shape = { gap: 3, radius: 19, depth: 0 };
const TIGHT: Shape = { gap: 1, radius: 4, depth: 0 };
const TILE: Shape = { gap: 2, radius: 7, depth: 0 };
export const CRISP: Shape = { gap: 2.5, radius: 3, depth: 0 };
const FLAT: Shape = { gap: 0, radius: 8, depth: 0 };

const WHITE = '#FFFFFF';
const BLACK = '#000000';

function inkOn(color: string): string {
  return contrast(WHITE, color) >= READABLE ? WHITE : mix(color, BLACK, 0.86);
}

function quietInk(ink: string, board: string): string {
  const quiet = mix(ink, board, 0.26);
  return contrast(quiet, board) >= READABLE ? quiet : mix(ink, board, 0.15);
}

function paletteOf(shape: Shape, [board, key, special, agent, ink, extra]: Tones): Palette {
  const [top, bottom = top] = board.split('>');
  return {
    board: [top, bottom], backdrop: '', shade: 0, band: '', key, special, specialInk: ink, agent, agentInk: agent.length > 0 ? inkOn(agent) : ink,
    pressed: mix(key.length > 0 ? key : top, ink, 0.2), ink, quiet: quietInk(ink, top), edge: '', ...shape, ...extra,
  };
}

function look(title: string, shape: Shape, light: Tones, dark: Tones): Theme {
  return { title, light: paletteOf(shape, light), dark: paletteOf(shape, dark) };
}

function always(title: string, shape: Shape, tones: Tones): Theme {
  return look(title, shape, tones, tones);
}

const NEUTRAL = {
  cupertino: look('Cupertino', IOS,
    ['#D1D4DA', '#FFFFFF', '#ABB0BA', '#0A66D8', '#000000', { edge: '#A9ACB2' }],
    ['#2B2B2D', '#6A6A6D', '#464649', '#0A66D8', '#FFFFFF', { edge: '#1A1A1B', pressed: '#4A4A4D' }]),
  clear: look('Clear', SOFT, ['#E6E8ED', '#FFFFFF', '#FFFFFF', '#0A66D8', '#1C1C1E'], ['#1C1C1E', '#3A3A3C', '#3A3A3C', '#0A66D8', '#FFFFFF']),
  paper: look('Paper', SOFT, ['#FFFFFF', '#F2F2F7', '#E3E3EA', '#1C1C1E', '#1C1C1E'], ['#000000', '#1C1C1E', '#2C2C2E', '#F2F2F7', '#F2F2F7']),
  graphite: look('Graphite', SOFT, ['#C9CACD', '#F4F4F5', '#A3A5AA', '#3A3A3C', '#1C1C1E'], ['#222225', '#48484C', '#343437', '#D1D1D6', '#F5F5F7']),
  tuxedo: look('Tuxedo', SOFT,
    ['#F2F2F4', '#FFFFFF', '#1C1C1E', '#1C1C1E', '#1C1C1E', { specialInk: '#FFFFFF' }],
    ['#111113', '#2A2A2D', '#F2F2F4', '#F2F2F4', '#FFFFFF', { specialInk: '#1C1C1E' }]),
  titanium: look('Titanium', ROUND, ['#D9D6D1', '#F6F4F1', '#BEBAB3', '#5B5751', '#24221F'], ['#26241F', '#4A4741', '#36332E', '#CFC9BF', '#F6F4F0']),
  fog: look('Fog', ROUND, ['#EDEEF0', '#F8F8F9', '#E0E2E5', '#6A6D74', '#3A3C42'], ['#25272B', '#34363B', '#2C2E33', '#A9ADB6', '#D9DBE0']),
  bare: look('Bare', FLAT, ['#FFFFFF', '', '', '', '#1C1C1E', { agentInk: '#0A66D8' }], ['#000000', '', '', '', '#FFFFFF', { agentInk: '#64A8FF' }]),
  hairline: look('Hairline', SOFT,
    ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#1C1C1E', { edge: '#D1D1D6', agentInk: '#1C1C1E' }],
    ['#000000', '#000000', '#000000', '#000000', '#FFFFFF', { edge: '#3A3A3C', agentInk: '#FFFFFF' }]),
  onyx: always('Onyx', SOFT, ['#0A0A0B', '#1E1E20', '#141416', '#2F2F32', '#F2F2F7']),
};
const ACCENT = {
  signalBlue: look('Signal blue', SOFT,
    ['#F2F2F7', '#FFFFFF', '#DCE8FC', '#0A66D8', '#1C1C1E', { specialInk: '#0A58BD' }],
    ['#111215', '#26282D', '#16294A', '#5AA2FF', '#FFFFFF', { specialInk: '#8FC0FF' }]),
  indigo: look('Indigo', SOFT,
    ['#EFEFF6', '#FFFFFF', '#DEDDF8', '#5856D6', '#1C1B2E', { specialInk: '#4340B8' }],
    ['#121218', '#28283A', '#2B2A5C', '#A5A3FF', '#F4F3FF', { specialInk: '#C5C3FF' }]),
  teal: look('Teal', ROUND,
    ['#F0F4F5', '#FFFFFF', '#CFE9ED', '#0B7285', '#11282D', { specialInk: '#0B5C6B' }],
    ['#0F1617', '#223033', '#12393F', '#5BD0E0', '#EFFBFD', { specialInk: '#8BE3EF' }]),
  fern: look('Fern', ROUND,
    ['#F3F5F3', '#FFFFFF', '#D5EBDA', '#1F7A3D', '#152219', { specialInk: '#1A6333' }],
    ['#101411', '#242C26', '#173D23', '#5FD884', '#F0FAF2', { specialInk: '#94E8AD' }]),
  tangerine: look('Tangerine', SOFT,
    ['#F6F4F2', '#FFFFFF', '#E7E3DF', '#C24A00', '#221C17'],
    ['#151311', '#2E2A27', '#211E1B', '#FF9F4A', '#FBF6F1']),
  rose: look('Rose', ROUND,
    ['#F7F3F5', '#FFFFFF', '#F9DCE5', '#C81E54', '#2A161D', { specialInk: '#A8184A' }],
    ['#161214', '#302629', '#4A1A2B', '#FF7FA3', '#FDF2F5', { specialInk: '#FFADC3' }]),
  record: look('Record', IOS,
    ['#E9E9EB', '#FFFFFF', '#D0D0D4', '#D01F16', '#1C1C1E', { edge: '#CFCFD3' }],
    ['#161617', '#343436', '#242426', '#FF6B61', '#FFFFFF', { edge: '#0C0C0D' }]),
  violet: look('Violet', PILL,
    ['#F4F2F8', '#FFFFFF', '#E8DEF6', '#8A35C9', '#22182C', { specialInk: '#722AA8' }],
    ['#141118', '#2B2633', '#3A2350', '#CF93FF', '#F9F4FE', { specialInk: '#DDB3FF' }]),
  highlighter: look('Highlighter', SOFT,
    ['#F4F4F2', '#FFFFFF', '#E4E4DF', '#FFD60A', '#1C1C1A', { agentInk: '#1C1C1A' }],
    ['#121211', '#2B2B29', '#1E1E1C', '#FFD60A', '#FAFAF5', { agentInk: '#1C1C1A' }]),
  blueInk: look('Blue ink', FLAT,
    ['#FBFBFD', '', '', '', '#0A4FB0', { band: '#EEF2FA', agentInk: '#0A4FB0' }],
    ['#0A0D14', '', '', '', '#A9CCFF', { band: '#141A26', agentInk: '#A9CCFF' }]),
};
const TINTS = {
  sky: look('Sky', SOFT, ['#D8E6F3', '#F9FCFF', '#B9D0E6', '#1F5F9E', '#12263A'], ['#16212C', '#2D3F50', '#20303E', '#8FC4F5', '#EDF6FF']),
  blush: look('Blush', ROUND, ['#F3DEE0', '#FFFAFA', '#E4C2C6', '#9A3B4B', '#371A1F'], ['#2A1D1F', '#4A3539', '#382729', '#F2AEB9', '#FFF3F4']),
  sage: look('Sage', SOFT, ['#DCE4D9', '#FAFCF9', '#BFCCBA', '#46613F', '#1E2A1B'], ['#1D231B', '#384235', '#292F27', '#B4CFAA', '#F2F7F0']),
  lilac: look('Lilac', ROUND, ['#E4DFF0', '#FCFBFF', '#CBC2E0', '#5E4A94', '#241B3B'], ['#201C2A', '#3C364D', '#2D283A', '#C3B2F2', '#F6F2FF']),
  butter: look('Butter', SOFT, ['#F5ECCB', '#FFFDF5', '#E6D79E', '#7A5B00', '#332708'], ['#26221A', '#453E2D', '#332E22', '#F0D67A', '#FDF8E8']),
  peach: look('Peach', ROUND, ['#F8E0D2', '#FFFBF8', '#EBC3AC', '#A3451B', '#3B1D10'], ['#2B201B', '#4D3A32', '#392B25', '#FFB78F', '#FFF5EF']),
  ice: look('Ice', CRISP, ['#E3EFF2', '#FBFEFF', '#C6DDE3', '#23667A', '#10292F'], ['#142023', '#2B3E43', '#1E2E32', '#94D6E6', '#EEFAFD']),
  duneSand: look('Dune sand', TILE, ['#E8DFD0', '#FBF8F2', '#D1C3AB', '#6E5630', '#2D2415'], ['#25211A', '#443D31', '#332D24', '#DDC498', '#FAF5EB']),
  pistachio: look('Pistachio', PILL,
    ['#E2EBCF', '#FBFDF5', '#C8D8A8', '#4C6618', '#222C0D'],
    ['#1F2417', '#3A432C', '#2B3220', '#C3DE8B', '#F6FAEC']),
  heather: look('Heather', TILE, ['#DDDCE4', '#F8F8FB', '#BFBDCB', '#524E6B', '#201E2B'], ['#1F1E25', '#3B3A46', '#2C2B35', '#BBB6D6', '#F4F3FA']),
};
const DEEP = {
  midnight: look('Midnight', SOFT,
    ['#E3E7EF', '#FFFFFF', '#1B2A4A', '#1B2A4A', '#131D33', { specialInk: '#FFFFFF' }],
    ['#0B1220', '#1E2A42', '#141E32', '#86B1FF', '#EEF3FF']),
  pine: look('Pine', ROUND,
    ['#E4EAE6', '#FFFFFF', '#1D4236', '#1D4236', '#12291F', { specialInk: '#FFFFFF' }],
    ['#0C1A15', '#1E352C', '#142720', '#8AD6B4', '#ECF8F2']),
  aubergine: look('Aubergine', SOFT,
    ['#EBE4EA', '#FFFFFF', '#4A2245', '#4A2245', '#2C142A', { specialInk: '#FFFFFF' }],
    ['#1A0E19', '#372236', '#271827', '#E5A6DC', '#FCF0FA']),
  espresso: look('Espresso', TILE,
    ['#EAE5E0', '#FFFFFF', '#43302A', '#43302A', '#281C18', { specialInk: '#FFFFFF' }],
    ['#181210', '#352A26', '#251D1A', '#E0B79D', '#FAF3EF']),
  petrol: look('Petrol', SOFT,
    ['#E0E9EC', '#FFFFFF', '#0F4453', '#0F4453', '#0B2A33', { specialInk: '#FFFFFF' }],
    ['#07181D', '#17333B', '#0E252B', '#6FCFE6', '#E9F8FC']),
  bordeaux: look('Bordeaux', ROUND,
    ['#EEE4E5', '#FFFFFF', '#5E1826', '#5E1826', '#330F17', { specialInk: '#FFFFFF' }],
    ['#1B0B0F', '#3B1F26', '#2A141A', '#FF9FAE', '#FEF0F2']),
  storm: look('Storm', CRISP,
    ['#DDE1E5', '#FFFFFF', '#3C4955', '#3C4955', '#1D252C', { specialInk: '#FFFFFF' }],
    ['#181D22', '#323B44', '#242B32', '#A8C4DC', '#F0F5F9']),
  moss: look('Moss', TIGHT,
    ['#E7E8DE', '#FFFFFF', '#40461F', '#40461F', '#262A12', { specialInk: '#FFFFFF' }],
    ['#14160B', '#2C3019', '#1E2111', '#CFD886', '#F8FAEA']),
  deepSea: always('Deep sea', FLAT, ['#0E2A47>#0A1C33', '', '', '', '#FFFFFF', { agentInk: '#8CC8FF' }]),
  blackcurrant: look('Blackcurrant', PILL,
    ['#E6E4EF', '#FFFFFF', '#2E2A5A', '#2E2A5A', '#1A1836', { specialInk: '#FFFFFF' }],
    ['#0F0E1E', '#252341', '#19182E', '#ABA5FF', '#F2F1FF']),
};
const GRADIENTS = {
  dawn: look('Dawn', ROUND,
    ['#FBE6DC>#E3E0F2', '#FFFDFC', '#F0D5D2', '#8A4058', '#33202A'],
    ['#2E2129>#1B1B2B', '#463843', '#352A36', '#F5B5C4', '#FFF4F6']),
  dusk: look('Dusk', ROUND,
    ['#DCE0F2>#F0DDE6', '#FDFCFF', '#CDCCE4', '#4F4A8C', '#23213C'],
    ['#1A1D33>#33202F', '#3B3850', '#2B293F', '#C6BDFF', '#F6F3FF']),
  horizon: look('Horizon', SOFT,
    ['#D5E6F6>#F6F1EA', '#FFFFFF', '#CADAE8', '#1E609B', '#172838'],
    ['#12212F>#262320', '#36414B', '#28323B', '#92C8F6', '#F1F7FC']),
  pearl: look('Pearl', ROUND,
    ['#F7F5F3>#E6E8EC', '#FFFFFF', '#E3E1E0', '#55565C', '#26272B'],
    ['#2C2B2C>#1D1F23', '#454548', '#343437', '#D4D3D6', '#F8F7F6']),
  glacier: look('Glacier', SOFT,
    ['#E6F3F5>#CBDDEA', '#FBFEFF', '#BAD3DF', '#1E6480', '#122A36'],
    ['#15272C>#121C2A', '#2D414C', '#20313B', '#8AD3EA', '#EDF9FD']),
  haze: look('Haze', PILL,
    ['#EEE9F5>#DCE7F3', '#FFFFFF', '#D5D3E8', '#5A559C', '#25243E'],
    ['#24202F>#17212D', '#3B3B4C', '#2C2C3B', '#C0BAF8', '#F5F4FE']),
  sorbet: look('Sorbet', ROUND,
    ['#FCE4E4>#FBEFD8', '#FFFDFB', '#F5D2C8', '#A83E33', '#3B1D19'],
    ['#331F21>#2C2419', '#4C3A37', '#3A2B29', '#FFB0A0', '#FFF5F2']),
  meadow: look('Meadow', SOFT,
    ['#EEF3DD>#D4E8DF', '#FCFEFA', '#C9DDC6', '#2F6647', '#182A20'],
    ['#23281B>#13231E', '#36443A', '#26332C', '#9ADDB7', '#F0FAF4']),
  tide: always('Tide', FLAT, ['#155E75>#1E3A6E', '', '', '', '#FFFFFF', { agentInk: '#A5EDFA' }]),
  ember: always('Ember', FLAT, ['#3A2230>#1C1620', '', '', '', '#FFFFFF', { agentInk: '#FFB59A' }]),
};

export const GALLERY: Record<GalleryName, Theme> = { ...NEUTRAL, ...ACCENT, ...TINTS, ...DEEP, ...GRADIENTS };

/** Names a group in the code; the texts have its title. */
export type GalleryGroupName = 'Neutral' | 'Accent' | 'Tints' | 'Deep' | 'Gradients';

export const GALLERY_GROUPS: { title: GalleryGroupName; names: GalleryName[] }[] = [
  { title: 'Neutral', names: Object.keys(NEUTRAL) as GalleryName[] },
  { title: 'Accent', names: Object.keys(ACCENT) as GalleryName[] },
  { title: 'Tints', names: Object.keys(TINTS) as GalleryName[] },
  { title: 'Deep', names: Object.keys(DEEP) as GalleryName[] },
  { title: 'Gradients', names: Object.keys(GRADIENTS) as GalleryName[] },
];
