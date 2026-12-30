import { bundleManager, common } from '@kit.AbilityKit';
import { preferences } from '@kit.ArkData';
import { util } from '@kit.ArkTS';
import { BusinessError, deviceInfo } from '@kit.BasicServicesKit';
import { i18n } from '@kit.LocalizationKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { feedbackLink, GestureGroup, GestureLine, Guide, Line } from '../app/guide';
import { interfaceLanguage } from '../engine/texts/all';
import { KeyboardPicker } from './KeyboardPicker';
import { Tour } from './Tour';

const STORE = 'app';
const TOUR_SEEN = 'tourSeen';
/** The field that the keyboard answers with its settings. */
const SETTINGS_FIELD = 'settings';
const REFOCUS_MILLISECONDS = 100;

function readText(context: common.Context, file: string): string {
  return util.TextDecoder.create('utf-8').decodeToString(context.resourceManager.getRawFileContentSync(file));
}

/** scripts/build-guide.ts writes the file. */
function readGuide(context: common.Context): Guide {
  return (JSON.parse(readText(context, 'guide.json')) as Record<string, Guide>)[interfaceLanguage(i18n.System.getSystemLanguage())];
}

/** Setting up, trying out and looking up the gestures. */
@Entry
@Component
struct Setup {
  private context: common.UIAbilityContext = this.getUIContext().getHostContext() as common.UIAbilityContext;
  private store: preferences.Preferences = preferences.getPreferencesSync(this.context, { name: STORE });
  private guide: Guide = readGuide(this.context);
  @State isTour: boolean = !(this.store.getSync(TOUR_SEEN, false) as boolean);
  @State text: string = '';
  @State sample: string = '';
  @State isFlicky: boolean = false;
  @State visits: number = 0;
  /** Empty until the user asks for them. */
  @State licences: string = '';

  onPageShow(): void {
    this.visits++;
  }

  /** Leaves the field first, so that a second tap opens the settings again. */
  private openSettings(): void {
    const focus = this.getUIContext().getFocusController();
    focus.clearFocus();
    // Both in one frame would leave the field focused, and the keyboard would not start again.
    setTimeout(() => {
      try {
        focus.requestFocus(SETTINGS_FIELD);
      } catch (error) {
        const failure = error as BusinessError;
        hilog.error(0, 'Flicky', 'opening the settings failed: %{public}d %{public}s', failure.code, failure.message);
      }
    }, REFOCUS_MILLISECONDS);
  }

  /** Back leaves the tour and stays in the app. */
  onBackPress(): boolean {
    if (!this.isTour) {
      return false;
    }
    this.finishTour();
    return true;
  }

  private finishTour(): void {
    this.isTour = false;
    this.store.putSync(TOUR_SEEN, true);
    this.store.flush().catch((error: BusinessError) => {
      hilog.error(0, 'Flicky', 'the end of the tour is not stored: %{public}s', error.message);
    });
  }

  @Builder
  title(text: string) {
    Text(text).fontSize(22).fontWeight(FontWeight.Bold).margin({ top: 28, bottom: 10 })
  }

  @Builder
  header() {
    Text('Flicky').fontSize(34).fontWeight(FontWeight.Bold)
    Text(this.guide.texts.tagline).fontSize(19).fontColor($r('app.color.quiet'))
    Button({ type: ButtonType.Normal }) {
      Row({ space: 8 }) {
        SymbolGlyph($r('sys.symbol.play_circle_fill')).fontSize(22).fontColor([$r('app.color.accent')])
        Text(this.guide.texts.watchTour).fontSize(17).fontWeight(FontWeight.Medium).fontColor($r('app.color.accent'))
      }
    }
    .backgroundColor(Color.Transparent).padding({ top: 14, bottom: 6 }).onClick(() => {
      this.isTour = true;
    })
  }

  @Builder
  settings() {
    Column({ space: 12 }) {
      Button(this.guide.texts.harmony.settingsButton).fontSize(17).fontColor($r('app.color.on_accent'))
        .backgroundColor($r('app.color.accent')).width('100%').height(52).enabled(this.isFlicky).onClick(() => this.openSettings())
      Text(this.isFlicky ? this.guide.texts.harmony.settingsHint : this.guide.texts.harmony.chooseFirst)
        .fontSize(14).fontColor($r('app.color.quiet'))
      TextInput({ text: $$this.sample, placeholder: this.guide.texts.harmony.settingsField })
        .id(SETTINGS_FIELD).enterKeyType(EnterKeyType.PREVIOUS).enabled(this.isFlicky)
    }
    .alignItems(HorizontalAlign.Start).width('100%').padding(16).borderRadius(20).backgroundColor($r('app.color.card'))
  }

  private openFeedback(): void {
    const version = bundleManager.getBundleInfoForSelfSync(bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT).versionName;
    this.openBrowser(feedbackLink(this.guide.repository, version, `${deviceInfo.distributionOSName} ${deviceInfo.distributionOSVersion}`));
  }

  private openBrowser(address: string): void {
    this.context.openLink(address).catch((error: BusinessError) => {
      hilog.error(0, 'Flicky', 'opening the browser failed: %{public}d %{public}s', error.code, error.message);
    });
  }

  @Builder
  feedback() {
    Column() {
      this.leave(this.guide.texts.feedback.send, $r('sys.symbol.ellipsis_message'), () => this.openFeedback())
      Divider().color($r('app.color.line'))
      this.leave(this.guide.texts.feedback.star, $r('sys.symbol.star'), () => this.openBrowser(this.guide.repository))
    }
    .padding({ left: 16, right: 16 }).borderRadius(20).backgroundColor($r('app.color.card'))
  }

  /** A row that opens the browser. */
  @Builder
  leave(line: Line, icon: Resource, open: () => void) {
    Row({ space: 14 }) {
      Stack() {
        SymbolGlyph(icon).fontSize(22).fontColor([$r('app.color.accent')])
      }
      .width(44).height(40).borderRadius(10).backgroundColor($r('app.color.special_cap')).accessibilityLevel('no')
      Column({ space: 3 }) {
        Text(line.title).fontSize(17).fontWeight(FontWeight.Medium)
        Text(line.body).fontSize(15).fontColor($r('app.color.quiet'))
      }
      .alignItems(HorizontalAlign.Start).layoutWeight(1)
      SymbolGlyph($r('sys.symbol.arrow_up_right')).fontSize(16).fontColor([$r('app.color.quiet')]).accessibilityLevel('no')
    }
    .width('100%').padding({ top: 12, bottom: 12 }).accessibilityGroup(true).onClick(open)
  }

  @Builder
  tryIt() {
    Column({ space: 10 }) {
      TextArea({ text: $$this.text, placeholder: this.guide.texts.tryHint }).height(110).fontSize(19)
      TextInput({ placeholder: this.guide.texts.passwordHint }).type(InputType.Password)
    }
    .padding(16).borderRadius(20).backgroundColor($r('app.color.card'))
  }

  @Builder
  gestures(group: GestureGroup) {
    Column() {
      ForEach(group.lines, (line: GestureLine, index: number) => {
        Row({ space: 14 }) {
          Text(line.sign).fontSize(17).fontWeight(FontWeight.Bold).fontColor($r('app.color.accent')).textAlign(TextAlign.Center)
            .width(44).height(40).borderRadius(10).backgroundColor($r('app.color.special_cap')).accessibilityLevel('no')
          Column({ space: 3 }) {
            Text(line.title).fontSize(17).fontWeight(FontWeight.Medium)
            Text(line.body).fontSize(15).fontColor($r('app.color.quiet'))
          }
          .alignItems(HorizontalAlign.Start).layoutWeight(1)
        }
        .alignItems(VerticalAlign.Top).width('100%').padding({ top: 12, bottom: 12 })
        .border({ width: { top: index === 0 ? 0 : 1 }, color: $r('app.color.line') })
      }, (line: GestureLine) => line.title)
    }
    .padding({ left: 16, right: 16 }).borderRadius(20).backgroundColor($r('app.color.card'))
  }

  build() {
    Stack() {
      Scroll() {
        Column() {
          this.header()
          this.title(this.guide.texts.harmony.keyboards)
          KeyboardPicker({ texts: this.guide.texts.harmony, isFlicky: this.isFlicky, visits: this.visits })
          this.title(this.guide.texts.harmony.settings)
          this.settings()
          this.title(this.guide.texts.tryIt)
          this.tryIt()
          ForEach(this.guide.texts.gestures, (group: GestureGroup) => {
            this.title(group.title)
            this.gestures(group)
          }, (group: GestureGroup) => group.title)
          this.title(this.guide.texts.feedback.title)
          this.feedback()
          Text(this.guide.texts.privacy).fontSize(13).fontColor($r('app.color.quiet')).margin({ top: 24 })
          Text(this.guide.texts.licence).fontSize(13).fontColor($r('app.color.quiet')).margin({ top: 10 })
          Button(this.guide.texts.showLicences, { type: ButtonType.Normal }).fontSize(13).fontColor($r('app.color.accent'))
            .backgroundColor(Color.Transparent).padding({ top: 10, bottom: 10 }).onClick(() => {
              this.licences = this.licences === '' ? readText(this.context, 'licences.txt') : '';
            })
          if (this.licences !== '') {
            Text(this.licences).fontSize(13).fontColor($r('app.color.quiet'))
          }
        }
        .alignItems(HorizontalAlign.Start).width('100%').constraintSize({ maxWidth: 560 }).padding(20)
      }
      .align(Alignment.Top).width('100%').height('100%')

      if (this.isTour) {
        Tour({ guide: this.guide, finish: () => this.finishTour() })
      }
    }
    .backgroundColor(this.isTour ? $r('app.color.card') : $r('app.color.page'))
    .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])
  }
}
