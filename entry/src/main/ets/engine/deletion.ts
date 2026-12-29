import type { Edit } from './session';

const DIGIT = '[#*0-9]';
const TONE = '[\\u{1f3fb}-\\u{1f3ff}]';
const STYLE = '[\\u{fe00}-\\u{fe0f}\\u{e0100}-\\u{e01ef}]';
const FLAG_LETTER = '[\\u{1f1e6}-\\u{1f1ff}]';
const PICTURE = '[©®‼⁉™ℹ〰〽㊗㊙\\u{2190}-\\u{2bff}\\u{1f000}-\\u{1f1e5}\\u{1f200}-\\u{1f3fa}\\u{1f400}-\\u{1faff}]';
const JOINER = '\\u{200d}';

/** What ArkUI removes for one count: a line break, a flag, a whole emoji, or one code point with its style. */
const ONE_COUNT = new RegExp([
  '\\r\\n',
  `${FLAG_LETTER}{2}`,
  `${DIGIT}${STYLE}\\u{20e3}`,
  `${PICTURE}[\\u{e0020}-\\u{e007e}]+\\u{e007f}`,
  // A joined emoji with a skin tone at its end is counted in parts, so it does not match as a whole.
  `(?:${PICTURE}${TONE}${JOINER})?(?:${PICTURE}${STYLE}?${JOINER})*${PICTURE}${STYLE}?(?!${STYLE}?${TONE})`,
  `${PICTURE}${STYLE}?${TONE}`,
  `[^]${STYLE}?`,
].join('|'), 'gu');

/** How often an ArkUI text field must delete for this edit; unknown text is counted in UTF-16 units. */
export function deleteCount({ deleteBefore, removed }: Edit): number {
  const counts = removed?.match(ONE_COUNT);
  return counts ? counts.length : deleteBefore;
}
