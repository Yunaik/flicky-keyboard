import type { Language } from '../entry/src/main/ets/engine/languages';
import { LANGUAGE_CODES } from '../entry/src/main/ets/engine/languages';
import type { Point } from '../entry/src/main/ets/engine/layout';
import { sentences } from '../tests/full';
import { Typist } from '../tests/typist';

interface Way { name: string; aim: Point; tapsSpace: boolean }

const NAMES: Partial<Record<Language, string>> = {
  en: 'English', de: 'German', nl: 'Dutch', fr: 'French', it: 'Italian', es: 'Spanish', pt: 'Portuguese', tr: 'Turkish', pl: 'Polish', ru: 'Russian',
};
const WARM_UP = 60;
const MIDDLE: Point = { x: 0, y: 0 };
const WAYS: Way[] = [
  { name: 'swipes', aim: MIDDLE, tapsSpace: false },
  { name: 'space bar', aim: MIDDLE, tapsSpace: true },
  { name: 'swipes, finger lands low and right', aim: { x: 0.35, y: 0.3 }, tapsSpace: false },
];

/** Prints how many words of real sentences come out right for fingers of different care and aim. */
for (const language of LANGUAGE_CODES.filter((code) => NAMES[code] !== undefined).filter((code) => process.argv.length < 3 || process.argv.includes(code))) {
  for (const { name, aim, tapsSpace } of WAYS) {
    const shares = [0.15, 0.25, 0.35].map((scatter) => {
      const typist = new Typist(language, { scatter, aim }, {});
      typist.shareRight(WARM_UP);
      typist.tapsSpace = tapsSpace;
      return `${(100 * typist.shareOfSentences(sentences(language))).toFixed(1)}%`;
    });
    console.log(`| ${NAMES[language]}, ${name} | ${shares.join(' | ')} |`);
  }
}
