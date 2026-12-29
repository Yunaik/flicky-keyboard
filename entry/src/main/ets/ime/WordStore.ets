import { inputMethodEngine } from '@kit.IMEKit';
import { common } from '@kit.AbilityKit';
import { fileIo } from '@kit.CoreFileKit';
import { http } from '@kit.NetworkKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { Download, isBundled, storedName } from '../engine/downloads';
import { FetchProblem } from '../engine/texts/texts';

const CONNECT_TIMEOUT = 60000;
const READ_TIMEOUT = 600000;

export class FetchError extends Error {
  readonly problem: FetchProblem;

  constructor(problem: FetchProblem, detail: string) {
    super(detail);
    this.problem = problem;
  }
}

function hexOf(bytes: Uint8Array): string {
  return Array.from(bytes).map((byte: number) => byte.toString(16).padStart(2, '0')).join('');
}

/** The files with words: some are inside the app, the others are fetched once and kept. */
export class WordStore {
  private readonly context: common.Context;
  private readonly folder: string;

  constructor(context: common.Context) {
    this.context = context;
    this.folder = `${context.filesDir}/words`;
    if (!fileIo.accessSync(this.folder)) {
      fileIo.mkdirSync(this.folder);
    }
  }

  has(name: string): boolean {
    return isBundled(name) || fileIo.accessSync(this.pathOf(storedName(name)));
  }

  read(name: string): ArrayBuffer {
    if (isBundled(name)) {
      const packed = this.context.resourceManager.getRawFileContentSync(name);
      return packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) as ArrayBuffer;
    }
    const file = fileIo.openSync(this.pathOf(storedName(name)), fileIo.OpenMode.READ_ONLY);
    try {
      const content = new ArrayBuffer(fileIo.statSync(file.fd).size);
      fileIo.readSync(file.fd, content);
      return content;
    } finally {
      fileIo.closeSync(file);
    }
  }

  async fetch(downloads: Download[]): Promise<void> {
    // The system gives a keyboard no network in its basic mode.
    if (inputMethodEngine.getInputMethodAbility().getSecurityMode() !== inputMethodEngine.SecurityMode.FULL) {
      throw new FetchError('wordsNeedAccess', 'no full access');
    }
    for (const download of downloads) {
      await this.fetchOne(download);
    }
  }

  private async fetchOne(download: Download): Promise<void> {
    const request = http.createHttp();
    try {
      const response = await request.request(download.address, {
        expectDataType: http.HttpDataType.ARRAY_BUFFER, maxLimit: download.bytes + 1, connectTimeout: CONNECT_TIMEOUT, readTimeout: READ_TIMEOUT,
      }).catch((error: Error): http.HttpResponse => {
        throw new FetchError('wordsOffline', error.message);
      });
      if (response.responseCode === http.ResponseCode.NOT_FOUND) {
        throw new FetchError('wordsNotFound', download.address);
      }
      if (response.responseCode !== http.ResponseCode.OK) {
        throw new FetchError('wordsMissing', `answer ${response.responseCode}`);
      }
      await this.keep(download, response.result as ArrayBuffer);
    } finally {
      request.destroy();
    }
  }

  /** Stores a file only when it is the one that this version of the app expects. */
  private async keep(download: Download, content: ArrayBuffer): Promise<void> {
    const digest = cryptoFramework.createMd('SHA256');
    await digest.update({ data: new Uint8Array(content) });
    const sum = hexOf((await digest.digest()).data);
    if (content.byteLength !== download.bytes || sum !== download.sha256) {
      throw new FetchError('wordsDamaged', `${content.byteLength} bytes`);
    }
    const part = `${this.pathOf(download.stored)}.part`;
    const file = await fileIo.open(part, fileIo.OpenMode.CREATE | fileIo.OpenMode.TRUNC | fileIo.OpenMode.WRITE_ONLY);
    try {
      await fileIo.write(file.fd, content);
    } finally {
      await fileIo.close(file);
    }
    await fileIo.rename(part, this.pathOf(download.stored));
    // Files of earlier versions of the app.
    const names = await fileIo.listFile(this.folder);
    const old = names.filter((name: string) => name.endsWith(`-${download.name}`) && name !== download.stored);
    await Promise.all(old.map((name: string) => fileIo.unlink(this.pathOf(name))));
  }

  private pathOf(name: string): string {
    return `${this.folder}/${name}`;
  }
}
