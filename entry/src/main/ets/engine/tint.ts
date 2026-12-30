/** The least WCAG contrast of text. */
export const READABLE = 4.5;

/** Red, green and blue from 0 to 255. */
export function parts(color: string): number[] {
  return [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
}

/** The "#RRGGBB" colour that lies this share of the way from one colour to another. */
export function mix(from: string, to: string, share: number): string {
  const goal = parts(to);
  const mixed = parts(from).map((value, i) => Math.round(value + (goal[i] - value) * share));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function luminance(color: string): number {
  const [red, green, blue] = parts(color).map((value) => value / 255)
    .map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** Whether two colours have at least this contrast. */
export function isApart(a: string, b: string, least: number): boolean {
  return contrast(a, b) >= least;
}

/** Black or white, whichever is farther from a colour. */
export function farEnd(color: string): '#000000' | '#FFFFFF' {
  return isApart(color, '#000000', contrast(color, '#FFFFFF')) ? '#000000' : '#FFFFFF';
}
