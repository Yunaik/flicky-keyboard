import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

export interface Playground {
  address: string;
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, 'close');
  return port;
}

/** Starts the server of `npm run play` on a free port; root is the folder of the repository or of a copy. */
export async function startPlayground(root = join(import.meta.dirname, '..')): Promise<Playground> {
  const port = await freePort();
  const args = ['--import', './scripts/resolve-ts.mjs', 'playground/server.ts', String(port)];
  const server = spawn(process.execPath, args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  const ended = once(server, 'exit');
  const started = await Promise.race([once(server.stdout, 'data').then(() => true), ended.then(() => false)]);
  if (!started) throw new Error('the playground server did not start');
  return {
    address: `http://127.0.0.1:${port}`,
    stop: async () => {
      server.kill();
      await ended;
    },
  };
}
