import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLexicon } from './lexicon';
import { GERMAN } from '../tests/words';

writeFileSync(join(import.meta.dirname, '../core/tests/german.dict'), new Uint8Array(buildLexicon([...GERMAN, { word: 'iPhone', freq: 120 }], 'de')));
