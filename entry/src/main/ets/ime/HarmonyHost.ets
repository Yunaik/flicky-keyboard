import { inputMethod, inputMethodEngine } from '@kit.IMEKit';
import { i18n } from '@kit.LocalizationKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { Click, Host, Strength } from '../engine/controller';
import { Cursor } from '../engine/cursor';
import { EditQueue, Step } from '../engine/edits';
import { deleteCount } from '../engine/deletion';
import { Download } from '../engine/downloads';
import { Language, phoneLanguage } from '../engine/languages';
import { CONTEXT_LENGTH, Edit } from '../engine/session';
import { EditAction, Settings } from '../engine/settings';
import { KeyFeel } from './KeyFeel';

const NEWLINE_KEYS: number[] = [
  inputMethodEngine.ENTER_KEY_TYPE_UNSPECIFIED,
  inputMethodEngine.ENTER_KEY_TYPE_NEWLINE,
];

/** Lets the keyboard act on the app and the phone. */
export class HarmonyHost implements Host {
  private keyboard: inputMethodEngine.KeyboardController | null = null;
  private enterKey: number = inputMethodEngine.ENTER_KEY_TYPE_UNSPECIFIED;
  private readonly store: (settings: Settings) => void;
  private readonly pickPhoto: () => void;
  /** Runs after calls that may move the cursor; the app reports no event when nothing changed. */
  private readonly moved: () => void;
  private readonly showClips: () => void;
  private readonly feel: KeyFeel;
  private readonly edits: EditQueue<inputMethodEngine.InputClient> =
    new EditQueue<inputMethodEngine.InputClient>(
      (error: Error) => this.report('edit', error as BusinessError),
      (callback: () => void, milliseconds: number) => {
        const timer = setTimeout(callback, milliseconds);
        return () => clearTimeout(timer);
      },
    );
  /** Follows the cursor where the text cannot be read. */
  cursor: Cursor = new Cursor();
  /** The page above the keys leaves them visible, so that a changed setting shows at once. */
  readonly showsKeysUnderPage: boolean = true;
  readonly phoneLanguage: Language = phoneLanguage(i18n.System.getSystemLanguage());

  private readonly fetch: (downloads: Download[]) => void;

  constructor(store: (settings: Settings) => void, pickPhoto: () => void, moved: () => void, showClips: () => void, feel: KeyFeel, fetch: (downloads: Download[]) => void) {
    this.feel = feel;
    this.store = store;
    this.pickPhoto = pickPhoto;
    this.moved = moved;
    this.showClips = showClips;
    this.fetch = fetch;
  }

  attach(keyboard: inputMethodEngine.KeyboardController, client: inputMethodEngine.InputClient, appName: string | undefined): void {
    this.keyboard = keyboard;
    this.edits.attach(client, appName);
  }

  setEnterKey(enterKey: number): void {
    this.enterKey = enterKey;
  }

  detach(): void {
    this.edits.detach();
    this.keyboard = null;
  }

  canRead(): boolean {
    return this.edits.canRead();
  }

  edit(edit: Edit): void {
    // It would make a read on its way and the last report of the cursor outdated.
    if (edit.deleteBefore === 0 && edit.insert.length === 0) {
      return;
    }
    this.cursor.edited(edit);
    const steps: Step<inputMethodEngine.InputClient>[] = [];
    // In this API "forward" is the text before the cursor.
    if (edit.deleteBefore > 0) {
      // Android apps, whose text cannot be read, are assumed to count UTF-16 units.
      const count = this.canRead() ? deleteCount(edit) : edit.deleteBefore;
      steps.push((client: inputMethodEngine.InputClient) => client.deleteForward(count));
    }
    if (edit.insert.length > 0) {
      steps.push((client: inputMethodEngine.InputClient) => client.insertText(edit.insert));
    }
    this.edits.send(steps);
  }

  act(action: EditAction): void {
    switch (action) {
      case 'selectAll':
        this.extend(inputMethodEngine.ExtendAction.SELECT_ALL);
        break;
      case 'cut':
        this.extend(inputMethodEngine.ExtendAction.CUT);
        break;
      case 'copy':
        this.extend(inputMethodEngine.ExtendAction.COPY);
        break;
      case 'paste':
        // An app needs a restricted permission to paste for a keyboard, so the user touches the system's Paste button.
        this.showClips();
        break;
    }
  }

  save(settings: Settings): void {
    this.store(settings);
  }

  now(): Date {
    return new Date();
  }

  choosePhoto(): void {
    this.pickPhoto();
  }

  fetchWords(downloads: Download[]): void {
    this.fetch(downloads);
  }

  /** The page's PasteButton reads the clipboard; a touch beside it does nothing. */
  paste(): void {}

  vibrate(strength: Strength): void {
    this.feel.vibrate(strength);
  }

  click(sound: Click): void {
    this.feel.click(sound);
  }

  moveCursor(steps: number): void {
    const direction = steps < 0 ? inputMethodEngine.CURSOR_LEFT : inputMethodEngine.CURSOR_RIGHT;
    const moves: Step<inputMethodEngine.InputClient>[] = [];
    for (let i = 0; i < Math.abs(steps); i++) {
      moves.push((client: inputMethodEngine.InputClient) => client.moveCursor(direction));
    }
    this.edits.send(moves);
    this.moved();
  }

  enter(): void {
    const enterKey = this.enterKey;
    if (NEWLINE_KEYS.includes(enterKey)) {
      this.edit({ deleteBefore: 0, insert: '\n' });
    } else {
      this.edits.send([(client: inputMethodEngine.InputClient) => client.sendKeyFunction(enterKey)]);
      // The session believes in a new line, which such a field may not have.
      this.moved();
    }
  }

  hide(): void {
    this.keyboard?.hide().catch((error: BusinessError) => this.report('hide', error));
  }

  switchKeyboard(): void {
    this.switchToNext().catch((error: BusinessError) => this.report('switch', error));
  }

  /** Reads the text before the cursor after all sent edits; drops the result when newer edits exist. */
  readBefore(use: (text: string) => void): void {
    this.edits.read((client: inputMethodEngine.InputClient) => client.getForward(CONTEXT_LENGTH), use);
  }

  private extend(action: inputMethodEngine.ExtendAction): void {
    this.edits.send([(client: inputMethodEngine.InputClient) => client.sendExtendAction(action)]);
    this.moved();
  }

  private async switchToNext(): Promise<void> {
    const enabled = await inputMethod.getSetting().getInputMethods(true);
    const current = inputMethod.getCurrentInputMethod();
    const index = enabled.findIndex((method: inputMethod.InputMethodProperty) => method.name === current.name);
    if (enabled.length > 1) {
      await inputMethod.switchInputMethod(enabled[(index + 1) % enabled.length]);
    }
  }

  private report(action: string, error: BusinessError): void {
    hilog.error(0, 'Flicky', '%{public}s failed: %{public}d %{public}s', action, error.code, error.message);
  }
}
