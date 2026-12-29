import { inputMethod, inputMethodEngine } from '@kit.IMEKit';
import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';
import { BusinessError, pasteboard } from '@kit.BasicServicesKit';
import { fileIo, fileUri } from '@kit.CoreFileKit';
import { i18n } from '@kit.LocalizationKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { ask, attach, close, open } from 'libflicky.so';
import { Controller, View } from '../engine/controller';
import { Cursor } from '../engine/cursor';
import { Download } from '../engine/downloads';
import { Language, Library } from '../engine/languages';
import { Commit, FieldRules, Memory, PLAIN_FIELD, Session, TEXT_FIELD } from '../engine/session';
import { parseSettings, Screen, Settings } from '../engine/settings';
import { textsFor } from '../engine/texts/all';
import { NoticeName } from '../engine/texts/texts';
import { NativeEngine } from '../engine/wordbook';
import { takesNumbers } from './codes';
import { HarmonyHost } from './HarmonyHost';
import { KeyFeel } from './KeyFeel';
import { FetchError, WordStore } from './WordStore';

const STORE = 'flicky';
const LEARNED = 'learned';
const SETTINGS = 'settings';
/** The start of the file names of background photos. */
const PHOTO = 'background-';
const SYNC_MILLISECONDS = 120;
/** Only these fields are corrected, shown and learned from; every other kind may be a password or a number. */
const TEXT_PATTERNS: number[] = [
  inputMethodEngine.PATTERN_NULL,
  inputMethodEngine.PATTERN_TEXT,
  inputMethod.TextInputType.MULTILINE,
];

class PhoneEngine implements NativeEngine {
  open(dictionary: ArrayBuffer, keys: string): number {
    return open(dictionary, keys);
  }

  attach(number: number, table: number, file: ArrayBuffer): void {
    try {
      attach(number, table, file);
    } catch (error) {
      hilog.error(0, 'Flicky', 'table %{public}d is not usable: %{public}s', table, (error as Error).message);
      throw new Error('the table is not usable');
    }
  }

  close(number: number): void {
    close(number);
  }

  ask(number: number, question: number, text: string): string {
    return ask(number, question, text);
  }
}

/** The words on the phone. */
class PhoneLibrary implements Library {
  private readonly store: WordStore;

  constructor(store: WordStore) {
    this.store = store;
  }

  has(file: string): boolean {
    return this.store.has(file);
  }

  dictionary(language: Language): ArrayBuffer {
    return this.store.read(`${language}.dict`);
  }

  characters(language: Language): ArrayBuffer {
    return this.store.read(`${language}.words`);
  }

  /** Without the word pairs the keyboard still corrects each word alone. */
  pairs(language: Language): ArrayBuffer | null {
    try {
      return this.store.read(`${language}.pairs`);
    } catch (error) {
      hilog.error(0, 'Flicky', 'word pairs failed to load: %{public}s', (error as Error).message);
      return null;
    }
  }
}

/** The app's own settings field: only the keyboard can change its settings, because HarmonyOS keeps its storage apart. */
function asksForSettings(attribute: inputMethodEngine.EditorAttribute, bundle: string): boolean {
  return attribute.enterKeyType === inputMethodEngine.ENTER_KEY_TYPE_PREVIOUS && attribute.bundleName === bundle;
}

function schedule(callback: () => void, milliseconds: number): () => void {
  const timer = setTimeout(callback, milliseconds);
  return () => clearTimeout(timer);
}

/** The keyboard state shared by the extension and its page; both run in one process. */
class Runtime implements Memory {
  controller: Controller | null = null;
  private store: preferences.Preferences | null = null;
  private readonly feel: KeyFeel = new KeyFeel();
  private readonly host: HarmonyHost =
    new HarmonyHost(
      (settings: Settings) => this.keep(SETTINGS, JSON.stringify(settings)),
      () => this.pickPhoto(),
      () => this.readSoon(),
      () => this.showClips(),
      this.feel,
      (downloads: Download[]) => this.fetchWords(downloads),
    );
  private context: common.Context | null = null;
  private words: WordStore | null = null;
  private pattern: number = inputMethodEngine.PATTERN_NULL;
  private session: Session | null = null;
  private view: View | null = null;
  private listener: ((view: View) => void) | null = null;
  private resize: (height: number) => void = () => {};
  private height: number = 0;
  private cancelSync: () => void = () => {};
  /** Grows each time a field opens or closes. */
  private field: number = 0;

  /** resize gets the height of strip and keys in vp whenever it changes. */
  load(context: common.Context, screen: Screen, resize: (height: number) => void): void {
    this.resize = resize;
    this.height = 0;
    this.context = context;
    this.feel.load(context);
    const words = new WordStore(context);
    this.words = words;
    this.store = preferences.getPreferencesSync(context, { name: STORE });
    const learned = this.store.getSync(LEARNED, []) as string[];
    const locale = i18n.System.getSystemLanguage();
    const settings = parseSettings(this.store.getSync(SETTINGS, '') as string);
    this.session = new Session(
      new PhoneEngine(),
      new PhoneLibrary(words),
      learned,
      this,
    );
    this.controller = new Controller(this.session, this.host, textsFor(locale), settings, schedule, (view: View) => this.show(view));
    this.controller.setScreen(screen);
  }

  learned(words: string[]): void {
    this.keep(LEARNED, words);
  }

  committed(commit: Commit): void {
    this.controller?.wordFinished(commit);
  }

  start(keyboard: inputMethodEngine.KeyboardController, client: inputMethodEngine.InputClient): void {
    const attribute = client.getEditorAttributeSync();
    this.host.attach(keyboard, client, attribute.bundleName);
    hilog.info(0, 'Flicky', 'the app can be asked for its text: %{public}s', String(this.host.canRead()));
    this.enterField(attribute);
  }

  /** The app changed the field while the keyboard is open, for example to show a password. */
  fieldChanged(attribute: inputMethodEngine.EditorAttribute): void {
    this.host.setEnterKey(attribute.enterKeyType);
    if (attribute.inputPattern !== this.pattern) {
      this.enterField(attribute);
    }
  }

  /** The keyboard left the screen; the system may end the process without another event. */
  hidden(): void {
    this.controller?.save();
  }

  stop(): void {
    this.field++;
    this.cancelSync();
    this.controller?.cancel();
    this.controller?.save();
    this.host.detach();
  }

  /** After a touch on the system's Paste button, which allows reading the clipboard for a short time. */
  pasteTouched(isAllowed: boolean): void {
    if (!isAllowed) {
      this.controller?.tell('pasteDenied');
      return;
    }
    const field = this.field;
    pasteboard.getSystemPasteboard().getData().then((data: pasteboard.PasteData) => {
      if (field !== this.field) {
        this.controller?.tell('pasteTooLate');
        return;
      }
      const text = data.getPrimaryText() ?? '';
      if (text.length > 0) {
        this.controller?.pasted(text, TEXT_PATTERNS.includes(this.pattern));
      } else {
        this.controller?.tell('emptyClipboard');
      }
    }).catch((error: BusinessError) => this.failed('pasteFailed', error));
  }

  /** The cursor moved, by an edit from here or by the user; reads the text once typing pauses. */
  cursorMoved(begin: number, end: number): void {
    this.host.cursor.moved(begin, end);
    this.cancelSync();
    this.cancelSync = schedule(() => this.host.canRead() ? this.readText() : this.followCursor(), SYNC_MILLISECONDS);
  }

  /** The app reports no event when the cursor stayed, and then the keyboard still has to read the text again. */
  private readSoon(): void {
    if (this.host.canRead()) {
      this.cancelSync();
      this.cancelSync = schedule(() => this.readText(), SYNC_MILLISECONDS);
    }
  }

  private showClips(): void {
    this.controller?.open('clips');
    this.readSoon();
  }

  private followCursor(): void {
    const text = this.host.cursor.look();
    if (text === 'same') {
      return;
    }
    if (text === 'empty') {
      this.session?.sync('');
    } else {
      this.session?.loseContext();
    }
    this.controller?.refresh();
  }

  listen(listener: (view: View) => void): void {
    this.listener = listener;
    if (this.view !== null) {
      listener(this.view);
    }
  }

  /** Ends the native engines; the system may start the keyboard again in the same process. */
  close(): void {
    this.stop();
    this.controller?.close();
    this.session?.close();
    this.feel.close();
    this.controller = null;
    this.session = null;
  }

  private enterField(attribute: inputMethodEngine.EditorAttribute): void {
    this.field++;
    this.pattern = attribute.inputPattern;
    this.host.cursor = new Cursor();
    const rules: FieldRules = TEXT_PATTERNS.includes(this.pattern) ? TEXT_FIELD : PLAIN_FIELD;
    this.host.setEnterKey(attribute.enterKeyType);
    this.session?.start('', rules);
    if (this.context !== null && asksForSettings(attribute, this.context.applicationInfo.name)) {
      this.controller?.open('settings');
    } else {
      this.controller?.open(takesNumbers(this.pattern) ? 'symbols' : 'letters');
    }
    this.readText();
  }

  private fetchWords(downloads: Download[]): void {
    const names = downloads.map((download: Download) => download.name);
    this.words?.fetch(downloads).then(() => this.controller?.wordsArrived(names)).catch((error: Error) => {
      hilog.error(0, 'Flicky', 'fetching words failed: %{public}s', error.message);
      this.controller?.wordsFailed(names, error instanceof FetchError ? error.problem : 'wordsMissing');
    });
  }

  private pickPhoto(): void {
    this.copyPhoto().catch((error: BusinessError) => this.failed('photoFailed', error));
  }

  /** Copies the picked photo, because access to the original ends with the picker. */
  private async copyPhoto(): Promise<void> {
    const context = this.context;
    if (context === null) {
      return;
    }
    const options = new photoAccessHelper.PhotoSelectOptions();
    options.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
    options.maxSelectNumber = 1;
    const picked = await new photoAccessHelper.PhotoViewPicker().select(options);
    if (picked.photoUris.length === 0) {
      return;
    }
    const source = await fileIo.open(picked.photoUris[0], fileIo.OpenMode.READ_ONLY);
    // A new name each time, because the screen keeps showing a picture whose path stays the same.
    const name = `${PHOTO}${Date.now()}`;
    const path = `${context.filesDir}/${name}`;
    try {
      await fileIo.copyFile(source.fd, path);
    } finally {
      await fileIo.close(source);
    }
    if (this.controller === null) {
      // The keyboard closed while the picker was open, so the settings still name the old photo.
      await fileIo.unlink(path);
      return;
    }
    this.controller.photoChosen(fileUri.getUriFromPath(path));
    const files = await fileIo.listFile(context.filesDir);
    const old = files.filter((file: string) => file.startsWith(PHOTO) && file !== name);
    await Promise.all(old.map((file: string) => fileIo.unlink(`${context.filesDir}/${file}`)));
  }

  private failed(notice: NoticeName, error: BusinessError): void {
    hilog.error(0, 'Flicky', '%{public}s: %{public}d %{public}s', notice, error.code, error.message);
    this.controller?.tell(notice);
  }

  private readText(): void {
    this.host.readBefore((text: string) => {
      this.session?.sync(text);
      this.controller?.refresh();
    });
  }

  private show(view: View): void {
    this.view = view;
    const height = view.pageHeight + view.stripHeight + view.boardHeight + view.lift;
    if (height !== this.height) {
      this.height = height;
      this.resize(height);
    }
    this.listener?.(view);
  }

  private keep(key: string, value: string | string[]): void {
    this.store?.putSync(key, value);
    this.store?.flush().catch((error: BusinessError) => {
      hilog.error(0, 'Flicky', 'saving %{public}s failed: %{public}d %{public}s', key, error.code, error.message);
    });
  }
}

export const runtime: Runtime = new Runtime();
