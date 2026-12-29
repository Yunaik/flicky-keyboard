import { inputMethod } from '@kit.IMEKit';
import { common } from '@kit.AbilityKit';
import { BusinessError, deviceInfo, settings } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { HarmonyTexts } from '../app/guide';
import { filled } from '../engine/texts/texts';

/** The first version of HarmonyOS where an app can open the page with the keyboards. */
const SETTINGS_PAGE_VERSION = 23;
const CELIA = 'com.huawei.hmos.inputmethod';

class Choice {
  readonly method: inputMethod.InputMethodProperty;
  readonly name: string;
  readonly isCurrent: boolean;

  constructor(method: inputMethod.InputMethodProperty, name: string, isCurrent: boolean) {
    this.method = method;
    this.name = name;
    this.isCurrent = isCurrent;
  }
}

/** Shows the keyboards that are turned on, and chooses one of them. */
@Component
export struct KeyboardPicker {
  @Require @Prop texts: HarmonyTexts;
  @Link isFlicky: boolean;
  /** Counts the times the app came to the front, where the keyboards may have changed. */
  @Prop @Watch('load') visits: number;
  @State choices: Choice[] = [];
  @State isEnabled: boolean = true;
  @State message: string = '';
  private current: string = '';
  private readonly context: common.UIAbilityContext = this.getUIContext().getHostContext() as common.UIAbilityContext;
  private readonly onChange = (): void => this.load();

  aboutToAppear(): void {
    inputMethod.getSetting().on('imeChange', this.onChange);
    this.load();
  }

  aboutToDisappear(): void {
    inputMethod.getSetting().off('imeChange', this.onChange);
  }

  private nameOf(method: inputMethod.InputMethodProperty): string {
    if (method.name === this.context.applicationInfo.name) {
      return 'Flicky';
    }
    const label = method.label ?? '';
    if (label.length > 0) {
      return label;
    }
    return method.name === CELIA ? 'Celia Keyboard' : method.name;
  }

  private load(): void {
    const own = this.context.applicationInfo.name;
    const current = inputMethod.getCurrentInputMethod().name;
    this.isFlicky = current === own;
    if (current !== this.current) {
      this.current = current;
      this.message = '';
    }
    inputMethod.getSetting().getInputMethods(true).then((methods: inputMethod.InputMethodProperty[]) => {
      this.isEnabled = methods.some((method: inputMethod.InputMethodProperty) => method.name === own);
      this.choices = methods.map((method: inputMethod.InputMethodProperty) =>
        new Choice(method, this.nameOf(method), method.name === current));
    }).catch((error: BusinessError) => this.failed(this.texts.notRead, error));
  }

  /** Returns whether the phone's page with the keyboards opened. */
  private openSettings(): boolean {
    this.message = '';
    try {
      if (deviceInfo.sdkApiVersion >= SETTINGS_PAGE_VERSION) {
        settings.openInputMethodSettings(this.context);
        return true;
      }
    } catch (error) {
      this.failed('', error as BusinessError);
    }
    this.message = this.texts.lookFor;
    return false;
  }

  /** HarmonyOS lets only the current keyboard switch directly; from any other one the user chooses in Settings. */
  private async choose(choice: Choice): Promise<void> {
    this.message = '';
    if (choice.isCurrent) {
      return;
    }
    if (this.isFlicky) {
      if (!await inputMethod.switchInputMethod(choice.method)) {
        this.message = this.texts.notChanged;
      }
      return;
    }
    if (this.openSettings()) {
      this.message = filled(this.texts.chooseDefault, choice.name);
      return;
    }
    this.message = this.texts.asksAgain;
    await inputMethod.getSetting().showOptionalInputMethods();
  }

  private failed(message: string, error: BusinessError): void {
    hilog.error(0, 'Flicky', 'keyboard picker: %{public}d %{public}s', error.code, error.message);
    this.message = message;
  }

  build() {
    Column() {
      if (!this.isEnabled) {
        Column({ space: 10 }) {
          Text(this.texts.isOff).fontSize(17).fontWeight(FontWeight.Medium).fontColor($r('sys.color.ohos_id_color_text_primary'))
          Text(this.texts.isOffHint)
            .fontSize(14)
            .fontColor($r('sys.color.ohos_id_color_text_secondary'))
          Button(this.texts.openSettings).width('100%').fontColor($r('app.color.on_accent')).backgroundColor($r('app.color.accent')).onClick(() => this.openSettings())
        }
        .alignItems(HorizontalAlign.Start)
        .padding({ top: 14, bottom: 14 })
      }
      ForEach(this.choices, (choice: Choice, index: number) => {
        if (index > 0 || !this.isEnabled) {
          Divider().color($r('sys.color.ohos_id_color_list_separator'))
        }
        Row({ space: 12 }) {
          Text(choice.name.charAt(0).toUpperCase())
            .fontSize(18)
            .fontWeight(FontWeight.Medium)
            .textAlign(TextAlign.Center)
            .width(38)
            .height(38)
            .borderRadius(12)
            .fontColor(choice.isCurrent ? $r('app.color.on_accent') : $r('sys.color.ohos_id_color_text_primary'))
            .backgroundColor(choice.isCurrent ? $r('app.color.accent') : $r('app.color.special_cap'))
          Column({ space: 2 }) {
            Text(choice.name)
              .fontSize(17)
              .maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis })
              .fontColor($r('sys.color.ohos_id_color_text_primary'))
            if (choice.isCurrent) {
              Text(this.texts.inUse).fontSize(13).fontColor($r('sys.color.ohos_id_color_text_secondary'))
            }
          }
          .alignItems(HorizontalAlign.Start)
          .layoutWeight(1)
          if (choice.isCurrent) {
            Text('✓').fontSize(20).fontWeight(FontWeight.Bold).fontColor($r('app.color.accent'))
          }
        }
        .width('100%')
        .height(64)
        .accessibilityGroup(true)
        .onClick(() => {
          this.choose(choice).catch((error: BusinessError) => this.failed(this.texts.notChanged, error));
        })
      }, (choice: Choice) => `${choice.method.name} ${choice.name} ${choice.isCurrent}`)
      if (this.message.length > 0) {
        Text(this.message).fontSize(13).width('100%').fontColor($r('sys.color.ohos_id_color_text_secondary')).padding({ bottom: 12 })
      }
    }
    .width('100%')
    .padding({ left: 14, right: 14 })
    .borderRadius(20)
    .backgroundColor($r('app.color.card'))
  }
}
