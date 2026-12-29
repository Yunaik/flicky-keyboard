import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { native } from '../native';

/** What the app asked of the system, in order. */
export const calls: string[] = [];
export const logged: string[] = [];
export const stored = new Map<string, string | string[]>();
/** What the system answers; each test starts with reset. */
export const phone = {
  dark: false, foldable: false, halfFolded: false, width: 1280, clipboard: '' as string | undefined, photos: [] as string[], files: [] as string[],
  keyboards: ['flicky', 'other'], missing: '', fails: new Set<string>(),
};
const LISTENER = 7;
const listeners = new Map<string, (...values: unknown[]) => void>();

export function reset(): void {
  calls.length = 0;
  logged.length = 0;
  stored.clear();
  Object.assign(phone, {
    dark: false, foldable: false, halfFolded: false, width: 1280, clipboard: '', photos: [], files: [], keyboards: ['flicky', 'other'], missing: '', fails: new Set(),
  });
}

/** Sends an event of the system to the app. */
export function send(event: string, ...values: unknown[]): void {
  const listener = listeners.get(event);
  if (listener === undefined) throw new Error(`the app does not listen to ${event}`);
  listener(...values);
}

export const isHeard = (event: string): boolean => listeners.has(event);

/** Most system calls answer later; phone.fails names the ones that fail. */
async function call(name: string, ...values: unknown[]): Promise<void> {
  calls.push([name, ...values.map((value) => (typeof value === 'object' ? JSON.stringify(value) : value))].join(' '));
  await Promise.resolve();
  if (phone.fails.has(name)) throw Object.assign(new Error(`${name} was refused`), { code: 201 });
}

const events = {
  on(name: string, listener: (...values: unknown[]) => void): number { listeners.set(name, listener); return LISTENER; },
  off(name: string): void { listeners.delete(name); },
};

export interface Attribute { inputPattern: number; enterKeyType: number; bundleName: string }

/** A text field of another app for text without emoji, because it deletes UTF-16 units. */
export class TextClient {
  text = '';
  attribute: Attribute;

  constructor(inputPattern: number, enterKeyType: number) {
    this.attribute = { inputPattern, enterKeyType, bundleName: 'com.example.notes' };
  }

  getEditorAttributeSync = (): Attribute => this.attribute;
  getForward = async (length: number): Promise<string> => { await call('getForward'); return this.text.slice(-length); };
  deleteForward = async (length: number): Promise<void> => { await call('deleteForward', length); this.text = this.text.slice(0, this.text.length - length); };
  insertText = async (text: string): Promise<void> => { await call('insertText', text); this.text += text; };
  moveCursor = (direction: number): Promise<void> => call('moveCursor', direction);
  sendKeyFunction = (key: number): Promise<void> => call('sendKeyFunction', key);
  sendExtendAction = (action: number): Promise<void> => call('sendExtendAction', action);
}

const panel = {
  resize: (width: number, height: number): Promise<void> => call('resize', width, height),
  setUiContent: (page: string): Promise<void> => call('setUiContent', page),
};
export const inputMethodEngine = {
  ENTER_KEY_TYPE_UNSPECIFIED: 0, ENTER_KEY_TYPE_GO: 2, ENTER_KEY_TYPE_SEARCH: 3, ENTER_KEY_TYPE_PREVIOUS: 7, ENTER_KEY_TYPE_NEWLINE: 8,
  PATTERN_NULL: -1, PATTERN_TEXT: 0, PATTERN_NUMBER: 2, PATTERN_PHONE: 3, PATTERN_DATETIME: 4, PATTERN_PASSWORD: 7, PATTERN_PASSWORD_NUMBER: 8, PATTERN_PASSWORD_SCREEN_LOCK: 9,
  CURSOR_LEFT: 3, CURSOR_RIGHT: 4,
  ExtendAction: { SELECT_ALL: 0, CUT: 3, COPY: 4, PASTE: 5 },
  PanelType: { SOFT_KEYBOARD: 0 }, PanelFlag: { FLG_FIXED: 0 },
  getInputMethodAbility: () => ({ ...events, createPanel: async () => { await call('createPanel'); return panel; }, destroyPanel: () => call('destroyPanel') }),
  getKeyboardDelegate: () => events,
};
export const inputMethod = {
  TextInputType: { MULTILINE: 1 },
  getSetting: () => ({ getInputMethods: async () => { await call('getInputMethods'); return phone.keyboards.map((name) => ({ name })); } }),
  getCurrentInputMethod: () => ({ name: 'flicky' }),
  switchInputMethod: ({ name }: { name: string }) => call('switchInputMethod', name),
};
export const keyboard = { hide: (): Promise<void> => call('hide') };

export const display = {
  FoldStatus: { FOLD_STATUS_HALF_FOLDED: 3 },
  getDefaultDisplaySync: () => ({ width: phone.width, height: 2832, densityPixels: 3.5 }),
  isFoldable: () => phone.foldable, getFoldStatus: () => (phone.halfFolded ? 3 : 1), ...events,
};
export const preferences = {
  getPreferencesSync: () => ({
    getSync: (key: string, usual: string | string[]) => stored.get(key) ?? usual,
    putSync: (key: string, value: string | string[]) => stored.set(key, value),
    flush: () => call('flush'),
  }),
};
export const pasteboard = {
  getSystemPasteboard: () => ({ getData: async () => { await call('getData'); return { getPrimaryText: () => phone.clipboard }; } }),
};
export const photoAccessHelper = {
  PhotoSelectOptions: class {}, PhotoViewMIMETypes: { IMAGE_TYPE: 'image/*' },
  PhotoViewPicker: class { select = async () => { await call('select'); return { photoUris: phone.photos }; }; },
};
export const fileUri = { getUriFromPath: (path: string) => `file:/${path}` };
export const fileIo = {
  OpenMode: { READ_ONLY: 0 },
  accessSync: () => false,
  mkdirSync: () => {},
  open: async (path: string) => { await call('open', path); return { fd: 5 }; },
  copyFile: async (_from: number, path: string) => { await call('copyFile'); phone.files.push(path.split('/').at(-1) as string); },
  close: () => call('close'),
  listFile: async () => [...phone.files],
  unlink: async (path: string) => { phone.files = phone.files.filter((name) => !path.endsWith(name)); },
};
export const vibrator = { startVibration: ({ duration }: { duration: number }) => call('vibrate', duration) };
export const audio = { StreamUsage: { STREAM_USAGE_MUSIC: 1 } };
export const media = {
  createSoundPool: async () => {
    await call('createSoundPool');
    return { load: async (fd: number) => fd, play: (sound: number) => call('play', sound), release: () => call('release') };
  },
};
export const i18n = { System: { getSystemLanguage: () => 'en' } };
export const hilog = { info: () => {}, error: (_domain: number, _tag: string, _format: string, ...values: unknown[]) => logged.push(values.join(' ')) };
export const ConfigurationConstant = { ColorMode: { COLOR_MODE_DARK: 0, COLOR_MODE_LIGHT: 1 } };

const RAW = join(import.meta.dirname, '../../entry/src/main/resources/rawfile');
const SOUND_FILES = ['letter.wav', 'delete.wav', 'other.wav'];
export const context = {
  filesDir: '/files',
  applicationInfo: { name: 'app.flicky.keyboard' },
  get config(): { colorMode: number } { return { colorMode: phone.dark ? 0 : 1 }; },
  getApplicationContext: () => ({
    on: (name: string, watcher: { onConfigurationUpdated(changed: object): void }) => events.on(name, () => watcher.onConfigurationUpdated(context.config)),
    off: async (name: string, id: number) => { events.off(id === LISTENER ? name : 'nothing'); await call('off', name); },
  }),
  resourceManager: {
    getRawFileContentSync: (name: string) => {
      if (name === phone.missing) throw new Error(`${name} is missing`);
      return new Uint8Array(readFileSync(join(RAW, name)));
    },
    getRawFdSync: (name: string) => ({ fd: SOUND_FILES.indexOf(name) + 1, offset: 0, length: 1 }),
  },
};
export class InputMethodExtensionAbility { context = context; }

export const open = native.open.bind(native);
export const close = native.close.bind(native);
export const ask = native.ask.bind(native);
export const attach = native.attach.bind(native);

/** Fetching words needs these, and no test here fetches any. */
export const [http, cryptoFramework] = [undefined, undefined];
