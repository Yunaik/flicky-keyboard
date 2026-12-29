import type { WordEntry } from './lexicon';

const KNOWN_ONLY = 1;

/** Reads the Android keyboard's "combined" word-list format. */
export function parseCombined(text: string): WordEntry[] {
  const entries: WordEntry[] = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith(' word=')) continue;
    const fields = new Map(line.trim().split(',').map((field) => field.split('=', 2) as [string, string]));
    if (fields.get('not_a_word') === 'true') continue;
    const freq = fields.get('possibly_offensive') === 'true' ? KNOWN_ONLY : Number(fields.get('f'));
    entries.push({ word: fields.get('word') as string, freq: Math.max(KNOWN_ONLY, freq) });
  }
  if (entries.length === 0) throw new Error('no words in this file');
  return entries;
}
