import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesOf, LANGUAGE_CODES } from '../entry/src/main/ets/engine/languages';
import { wordFile } from '../scripts/word-files';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] ?? 4173);
const WORDS = LANGUAGE_CODES.flatMap(filesOf);
const SOUNDS = ['letter.wav', 'delete.wav', 'other.wav'];
const MEDIA = join(ROOT, 'entry/src/main/resources/base/media');
const CODE = [join(ROOT, 'playground'), join(ROOT, 'entry/src/main/ets/engine')];
const BINARY: Record<string, string> = {
  '/engine.wasm': join(ROOT, 'native/flicky_ffi.wasm'),
  ...Object.fromEntries(SOUNDS.map((name) => [`/${name}`, join(ROOT, 'entry/src/main/resources/rawfile', name)])),
  ...Object.fromEntries(WORDS.map((name) => [`/${name}`, wordFile(name)])),
};

/** The content of a file in one of these folders; a path that leaves them finds nothing. */
function contentOf(path: string, folders: string[]): Buffer | null {
  const isInside = folders.some((folder) => path.startsWith(folder + sep));
  return isInside && existsSync(path) && statSync(path).isFile() ? readFileSync(path) : null;
}

function respond(url: string): { type: string; body: Buffer | string } | null {
  if (url === '/') return { type: 'text/html', body: readFileSync(join(ROOT, 'playground/index.html')) };
  const picture = url.endsWith('.svg') ? contentOf(join(MEDIA, url), [MEDIA]) : null;
  if (picture !== null) return { type: 'image/svg+xml', body: picture };
  if (url in BINARY) return { type: 'application/octet-stream', body: readFileSync(BINARY[url]) };
  const code = contentOf(join(ROOT, `${url}.ts`), CODE);
  return code === null ? null : { type: 'text/javascript', body: stripTypeScriptTypes(code.toString('utf8')) };
}

createServer((request, response) => {
  const [path] = (request.url as string).split('?');
  const found = respond(path);
  if (found === null) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': found.type, 'cache-control': 'no-store' }).end(found.body);
}).listen(PORT, '127.0.0.1', () => console.log(`Flicky Keyboard playground: http://localhost:${PORT}`));
