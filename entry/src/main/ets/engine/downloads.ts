import type { Language } from './languages';
import { filesOf } from './languages';
import { WORD_FILES } from './wordFiles';

/** What a downloaded file must be. */
export interface WordFile {
  bytes: number;
  sha256: string;
}

/** A file for the shell to fetch, check and store. */
export interface Download extends WordFile {
  name: string;
  /** The name on the phone, which changes with the content. */
  stored: string;
  address: string;
}

/** The folder `downloads` at a tag, because installed apps accept only the files that they were built with. */
const WORDS_ADDRESS = 'https://raw.githubusercontent.com/Yunaik/flicky-keyboard/words-1/downloads/';
/** This language works without a download. */
const BUNDLED: Language[] = ['en'];

export function isBundled(name: string): boolean {
  return BUNDLED.some((language) => filesOf(language).includes(name));
}

/** Where a file with words is on the phone, so that a later version of the app does not read an older file. */
export function storedName(name: string): string {
  const file = WORD_FILES[name];
  return isBundled(name) || file === undefined ? name : `${file.sha256.slice(0, 8)}-${name}`;
}

/** The downloads for these file names; an unknown name is a mistake in the list of files. */
export function downloadsOf(names: string[]): Download[] {
  return names.map((name) => {
    const file = WORD_FILES[name];
    if (file === undefined) throw new Error(`${name} is not in the list of word files`);
    return { name, stored: storedName(name), address: WORDS_ADDRESS + name, bytes: file.bytes, sha256: file.sha256 };
  });
}

export function megabytes(downloads: Download[]): string {
  return `${Math.max(0.1, downloads.reduce((sum, { bytes }) => sum + bytes, 0) / 1e6).toFixed(1)} MB`;
}
