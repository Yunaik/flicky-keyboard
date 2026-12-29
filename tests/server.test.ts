import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Playground } from './playground';
import { startPlayground } from './playground';

let playground: Playground;
before(async () => { playground = await startPlayground(); });
after(() => playground.stop());

/** Sends the path as written; fetch would tidy it first. */
function statusOf(path: string, { address } = playground): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request(address, { path }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject).end();
  });
}

test('the playground serves its page, code, pictures and dictionaries', async () => {
  const types = {
    '/': 'text/html', '/playground/app': 'text/javascript', '/entry/src/main/ets/engine/controller': 'text/javascript',
    '/mountains.svg': 'image/svg+xml', '/engine.wasm': 'application/octet-stream', '/en.dict': 'application/octet-stream',
    '/de.dict': 'application/octet-stream', '/en.pairs': 'application/octet-stream', '/de.pairs': 'application/octet-stream',
    '/letter.wav': 'application/octet-stream', '/delete.wav': 'application/octet-stream', '/other.wav': 'application/octet-stream',
  };
  for (const [path, type] of Object.entries(types)) {
    const response = await fetch(playground.address + path);
    assert.deepEqual([path, response.status, response.headers.get('content-type')], [path, 200, type]);
    assert.ok((await response.arrayBuffer()).byteLength > 0, path);
  }
});

test('files outside the playground and the engine are not served', async () => {
  const paths = ['/package.json', '/scripts/record', '/tests/native', '/playground/../scripts/record', '/playground/%2e%2e/scripts/record', '/missing'];
  for (const path of paths) assert.equal(await statusOf(path), 404, path);
});

test('any path gets an answer, and the server goes on', async () => {
  for (const path of ['//', '//[', '///a:b', '*:99999999', '/%', `/${'a'.repeat(300)}.svg`]) assert.equal(await statusOf(path), 404, path);
  assert.equal(await statusOf('/playground/app?again'), 200);
});

test('pictures come only from their folder, whatever the path looks like', async () => {
  const outside = mkdtempSync(join(tmpdir(), 'flicky-server-'));
  const root = join(outside, 'copy');
  const media = 'entry/src/main/resources/base/media';
  for (const part of ['playground', 'scripts', 'entry/src/main/ets/engine']) cpSync(join(import.meta.dirname, '..', part), join(root, part), { recursive: true });
  mkdirSync(join(root, media, 'folder.svg'), { recursive: true });
  for (const file of ['copy/secret.svg', 'secret.svg', 'secret.ts', `copy/${media}/seen.svg`, 'copy/entry/src/main/resources/base/media-old.svg']) writeFileSync(join(outside, file), '');
  const copy = await startPlayground(root);
  try {
    const up = '../'.repeat(30);
    const paths = [
      `http://x/${up}${outside}/secret.svg`, `*/${up}${outside}/secret.svg`, `/${up}${outside}/secret.svg`, `/${up}${outside}/secret`,
      `*/${up}${outside}/secret`, '/../../../../../../secret.svg', '/../media-old.svg', '/folder.svg',
    ];
    for (const path of paths) assert.equal(await statusOf(path, copy), 404, path);
    assert.equal(await statusOf('/seen.svg', copy), 200);
  } finally {
    await copy.stop();
    rmSync(outside, { recursive: true });
  }
});
