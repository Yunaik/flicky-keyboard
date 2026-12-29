import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const LINE = `\n\n${'-'.repeat(40)}\n\n`;
export const LICENCES = join(ROOT, 'entry/src/main/resources/rawfile/licences.txt');

const OTHERS = `Flicky is free software under the Apache License 2.0. It contains or downloads these works of others.

The word lists of most European languages come from the Android keyboard (AOSP LatinIME), Copyright (c) 2008, The Android Open Source Project, under the Apache License 2.0. Flicky stores them in its own format.

The Chinese words come from the Pinyin keyboard of Android (AOSP PinyinIME), Copyright (c) 2009, The Android Open Source Project, under the Apache License 2.0. Flicky stores them in its own format.

The word pairs, and the words of Indonesian, Malay, Filipino, Vietnamese, Kazakh, Arabic and Uyghur, are counted from the sentences of Tatoeba (https://tatoeba.org) and its contributors, under CC BY 2.0 FR: https://creativecommons.org/licenses/by/2.0/fr/

The emoji and their order come from the emoji test file of Unicode, Inc., under the Unicode License V3 below.

The Rust standard library, Copyright The Rust Project contributors, is under the Apache License 2.0 or the MIT License: https://github.com/rust-lang/rust/blob/master/COPYRIGHT

The Kotlin standard library, Copyright JetBrains s.r.o. and contributors, is in the Android app under the Apache License 2.0.`;

/** Every notice that the three apps show, with the full texts of the licences. */
export function licenceFile(): string {
  const texts = ['downloads/zh.LICENSE.txt', 'downloads/ja.LICENSE.txt', 'android/quickjs.LICENSE.txt', 'LICENSE'];
  return `${[OTHERS, ...texts.map((file) => readFileSync(join(ROOT, file), 'utf8').trim())].join(LINE)}\n`;
}

if (import.meta.main) writeFileSync(LICENCES, licenceFile());
