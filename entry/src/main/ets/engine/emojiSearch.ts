import { withoutAccents } from './casing';
import { EMOJI_GROUPS } from './emoji';

/** Words that people type for emoji whose Unicode names say something else. */
const MEANINGS = new Map(Object.entries<string[]>({
  angry: ['enraged', 'angry', 'pouting'], beach: ['beach', 'umbrella on ground'], bike: ['bicycle'], bye: ['waving hand'], car: ['automobile', 'car'],
  coffee: ['hot beverage'], congrats: ['party', 'clapping', 'confetti'], cool: ['sunglasses', 'cool'], dance: ['dancing'], flex: ['flexed'],
  football: ['soccer', 'football'], funny: ['joy', 'rolling on the floor'], good: ['thumbs up', 'ok hand'], gym: ['lifting weights', 'flexed'],
  haha: ['joy', 'laughing'], happy: ['smiling', 'grinning'], hello: ['waving hand'], hey: ['waving hand'], hi: ['waving hand'], home: ['house'],
  heart: ['red heart', 'heart'], hug: ['open hands', 'hugging'], lol: ['joy', 'laughing'], love: ['red heart', 'love', 'hearts'], no: ['thumbs down', 'cross mark', 'no'],
  please: ['folded hands', 'pleading'], poop: ['pile of poo'], run: ['running'], sad: ['crying', 'frowning', 'sad'], sick: ['unwell', 'nauseated'],
  sleep: ['sleeping', 'sleepy', 'zzz'], smile: ['smiling', 'grinning'], smiley: ['smiling', 'grinning'], sorry: ['pleading', 'folded hands'],
  summer: ['sun', 'beach'], thanks: ['folded hands'], travel: ['airplane', 'luggage'], turkey: ['turkey', 'turkiye'], tv: ['television'], uk: ['united kingdom'],
  usa: ['united states'], wow: ['open mouth', 'astonished', 'exploding'], xmas: ['christmas'], yes: ['thumbs up', 'check mark'],
}));

const NO_MATCH = Infinity;

/** How much sooner a name comes that begins with the word or its first meaning. */
const START = 2;

/** How far a name is from the query: whole words come before beginnings of words, and short names before long ones. */
function distance(name: string, query: string[]): number {
  const all = ` ${name} `;
  const meanings = query.map((word) => MEANINGS.get(word) ?? [word]);
  if (!meanings.every((words) => words.some((word) => all.includes(` ${word}`)))) return NO_MATCH;
  const isWhole = meanings.every((words) => words.some((word) => all.includes(` ${word} `)));
  const isStart = meanings.some(([best]) => all.startsWith(` ${best} `));
  return name.split(' ').length + (isWhole ? 0 : name.length) - (isStart ? START : 0);
}

/** The emoji whose English names fit, those that the user used last first; without a query only the last used ones. */
export function findEmoji(text: string, recent: string[], most: number): string[] {
  const query = withoutAccents(text).split(' ').filter((word) => word.length > 0);
  if (query.length === 0) return recent.slice(0, most);
  const all = EMOJI_GROUPS.flatMap(({ emojis, names }) => emojis.map((emoji, at) => ({ emoji, far: distance(names[at], query) })));
  const found = all.filter(({ far }) => far < NO_MATCH).sort((a, b) => a.far - b.far).map(({ emoji }) => emoji);
  return [...recent.filter((emoji) => found.includes(emoji)), ...found.filter((emoji) => !recent.includes(emoji))].slice(0, most);
}
