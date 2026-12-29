import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withoutAccents } from '../entry/src/main/ets/engine/casing';

/** Writes engine/emoji.ts from Unicode's emoji-test.txt in the folder wordlists. */
const ROOT = join(import.meta.dirname, '..');
/** The newest Emoji version in the list; iPhones before iOS 17.4 show the joined emoji of 15.1 as two pictures. */
const NEWEST = 15.1;
const GROUPS: { name: string; icon: string; from: string[] }[] = [
  { name: 'Smileys & People', icon: '😀', from: ['Smileys & Emotion', 'People & Body'] },
  { name: 'Animals & Nature', icon: '🐻', from: ['Animals & Nature'] },
  { name: 'Food & Drink', icon: '🍔', from: ['Food & Drink'] },
  { name: 'Activity', icon: '⚽', from: ['Activities'] },
  { name: 'Travel & Places', icon: '🚗', from: ['Travel & Places'] },
  { name: 'Objects', icon: '💡', from: ['Objects'] },
  { name: 'Symbols', icon: '❤️', from: ['Symbols'] },
  { name: 'Flags', icon: '🏁', from: ['Flags'] },
];
/** The words to search for: the name and what its subgroup adds, as the English keys write them. */
function nameOf(name: string, subgroup: string): string {
  const wordsOf = (text: string): string[] => [...withoutAccents(text).replace(/['’.]/g, '').matchAll(/[\p{L}\d]+/gu)].map(([word]) => word);
  return [...new Set([...wordsOf(name), ...wordsOf(subgroup)])].join(' ');
}

const TONE = /[\u{1F3FB}-\u{1F3FF}]/u;
const LIGHT = '🏻';

const found = new Map<string, { emoji: string; name: string }[]>();
const all = new Set<string>();
let [group, kind] = ['', ''];
for (const line of readFileSync(join(ROOT, 'wordlists/emoji-test.txt'), 'utf8').split('\n')) {
  if (line.startsWith('# group: ')) group = line.slice('# group: '.length);
  if (line.startsWith('# subgroup: ')) kind = line.slice('# subgroup: '.length);
  const match = line.match(/; fully-qualified +# (\S+) E(\d+\.\d+) (.+)$/);
  if (match === null || Number(match[2]) > NEWEST) continue;
  all.add(match[1]);
  if (!TONE.test(match[1])) found.set(group, [...(found.get(group) ?? []), { emoji: match[1], name: nameOf(match[3], kind) }]);
}

/** The tone follows the first character and takes the place of the mark that asks for a coloured picture. */
function light(emoji: string): string {
  const [first, ...rest] = [...emoji];
  return first + LIGHT + rest.join('').replace(/^\uFE0F/, '');
}

const groups = GROUPS.map(({ name, icon, from }) => {
  const all = from.flatMap((part) => found.get(part) ?? []);
  return { name, icon, emojis: all.map(({ emoji }) => emoji), names: all.map((one) => one.name) };
});
const tonable = groups.flatMap(({ emojis }) => emojis).filter((emoji) => all.has(light(emoji)));
const lines = groups.map(({ name, icon, emojis, names }) => (
  `  {\n    name: '${name}', icon: '${icon}',\n    emojis: '${emojis.join(' ')}'.split(' '),\n    names: '${names.join('|')}'.split('|'),\n  },`
));
writeFileSync(join(ROOT, 'entry/src/main/ets/engine/emoji.ts'), `/** Written by scripts/build-emoji.ts from Unicode's emoji-test.txt. */
export interface EmojiGroup {
  name: string;
  /** The emoji on the tab of the group. */
  icon: string;
  emojis: string[];
  /** The English words for each emoji, in the same order. */
  names: string[];
}

export const EMOJI_GROUPS: EmojiGroup[] = [
${lines.join('\n')}
];

/** The emoji that exist in all skin tones. */
export const TONED: Set<string> = new Set('${tonable.join(' ')}'.split(' '));
`);
console.log(`${groups.map(({ name, emojis }) => `${name} ${emojis.length}`).join(', ')}; ${tonable.length} with skin tones`);
