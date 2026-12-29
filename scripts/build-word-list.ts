import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOWNLOADS } from './word-files';

/** Writes the sizes and checksums by which the app accepts a download. */
const lines = readdirSync(DOWNLOADS).filter((name) => /\.(dict|pairs|words)$/.test(name)).sort().map((name) => {
  const file = readFileSync(join(DOWNLOADS, name));
  return `  '${name}': { bytes: ${file.length}, sha256: '${createHash('sha256').update(file).digest('hex')}' },\n`;
});
writeFileSync(join(import.meta.dirname, '../entry/src/main/ets/engine/wordFiles.ts'), `import type { WordFile } from './downloads';

/** Written by npm run words. */
export const WORD_FILES: Partial<Record<string, WordFile>> = {
${lines.join('')}};
`);
console.log(`${lines.length} files`);
