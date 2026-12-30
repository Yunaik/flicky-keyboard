import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Demo } from '../demos/functions';
import { DEMOS } from '../demos/functions';
import { videoOf } from '../demos/table';
import { BrowserPhone } from './browser-phone';

/** Records functions in Chrome: record.ts <playwright-core folder> <Chrome program> <playground address> [ids]. */
const [playwright, chrome, address, ...ids] = process.argv.slice(2);
const ROOT = join(import.meta.dirname, '..');
const WORK = mkdtempSync(join(tmpdir(), 'flicky-videos-'));
const AT_ONCE = 5;
const LONGEST_SIDE = 390;
/** The keyboard first asks for the language of a computer that is not in English. */
const IN_ENGLISH = '--accept-lang=en-US';
const { chromium } = createRequire(import.meta.url)(playwright);

const start = promisify(execFile);

async function encode(folder: string, list: string, demo: Demo): Promise<void> {
  writeFileSync(join(folder, 'list.txt'), list);
  const width = Math.min(LONGEST_SIDE, demo.screen?.[0] ?? LONGEST_SIDE) * (demo.screen === undefined ? 1 : 1.4);
  const run = (...args: string[]) =>
    start('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', join(folder, 'list.txt'), ...args]);
  const scale = `scale=${2 * Math.round(width / 2)}:-2:flags=lanczos`;
  const palette = 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle';
  await run('-vf', `fps=14,${scale},${palette}`, '-loop', '0', join(ROOT, 'docs', videoOf(demo)));
  await run('-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', join(WORK, `${demo.id}.mp4`));
}

const browser = await chromium.launch({ executablePath: chrome, args: [IN_ENGLISH] });
const waiting = DEMOS.filter(({ id }) => ids.length === 0 || ids.includes(id));
const failures: string[] = [];
mkdirSync(join(ROOT, 'docs/functions'), { recursive: true });

async function work(): Promise<void> {
  for (let demo = waiting.shift(); demo !== undefined; demo = waiting.shift()) {
    const folder = join(WORK, demo.id);
    mkdirSync(folder);
    try {
      const phone = await BrowserPhone.open(browser, address, demo, folder);
      await encode(folder, await phone.play(), demo);
    } catch (error) {
      failures.push(`${demo.id}: ${(error as Error).message}`);
    }
  }
}

await Promise.all(Array.from({ length: AT_ONCE }, work));
await browser.close();
console.log(`videos in ${WORK}`);
if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
