import { join } from 'node:path';
import { isBundled } from '../entry/src/main/ets/engine/downloads';

const ROOT = join(import.meta.dirname, '..');
/** The files that a phone fetches when its language is turned on; upload this folder as it is. */
export const DOWNLOADS = join(ROOT, 'downloads');

/** The place of a file with words: inside the app, or among the downloads. */
export function wordFile(name: string): string {
  return isBundled(name) ? join(ROOT, 'entry/src/main/resources/rawfile', name) : join(DOWNLOADS, name);
}
