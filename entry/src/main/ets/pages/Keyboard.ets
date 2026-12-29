import { PopUp, SearchField, View } from '../engine/controller';
import { Face, Icon } from '../engine/faces';
import { Key } from '../engine/layout';
import { BACK_TO_EMOJI, Page } from '../engine/page';
import { Backdrop, Palette, paletteFor } from '../engine/theme';
import { NAVIGATION_SPACE } from '../engine/settings';
import { runtime } from '../ime/Runtime';
import { EmojiPanel } from './EmojiPanel';
import { PagePanel } from './PagePanel';

const ICON_SIZE = 22;
const STRIP_ICON_SIZE = 20;
/** Appears at once and fades away, so that fast typing never waits for an animation. */
const FADE: TransitionEffect =
  TransitionEffect.asymmetric(TransitionEffect.IDENTITY, TransitionEffect.OPACITY.animation({ duration: 120, curve: Curve.EaseOut }));

/** One key at its place on the screen. */
class Cap {
  label: string;
  icon: Icon | '';
  left: number;
  top: number;
  width: number;
  size: number;
  color: string;
  ink: string;

  constructor(key: Key, face: Face, unit: number, row: number) {
    this.label = face.label;
    this.icon = face.icon;
    this.left = key.x * unit;
    this.top = key.y * row;
    this.width = key.w * unit;
    this.size = face.size;
    this.color = face.color;
    this.ink = face.ink;
  }

  id(): string {
    return `${this.label} ${this.icon} ${this.left} ${this.top} ${this.width} ${this.size} ${this.color} ${this.ink}`;
  }
}

@Entry
@Component
struct Keyboard {
  @State palette: Palette = paletteFor({ theme: 'teal', scheme: 'auto', hue: 0, keyLayout: 'flat' }, false);
  @State photo: string = '';
  @State caps: Cap[] = [];
  @State pasteCap: Cap | null = null;
  @State row: number = 0;
  @State rows: number = 0;
  @State bandRow: number = 1;
  /** The touched key, if any; a list, so that each touch fades out by itself. */
  @State pressed: Cap[] = [];
  @State popUps: PopUp[] = [];
  @State notice: string = '';
  @State words: string[] = [];
  @State chosen: number = 0;
  @State left: number = 0;
  @State right: number = 0;
  @State stripHeight: number = 0;
  @State boardHeight: number = 0;
  @State lift: number = 0;
  @State page: Page | null = null;
  @State pageHeight: number = 0;
  @State hasEmoji: boolean = false;
  @State search: SearchField | null = null;
  @State action: Face | null = null;
  @State actionWidth: number = 0;
  @State isActionPressed: boolean = false;
  private boardWidth: number = 0;
  private view: View | null = null;
  private drawn: string = '';

  aboutToAppear(): void {
    runtime.listen((view: View) => this.show(view));
  }

  private show(view: View): void {
    this.view = view;
    this.page = view.page;
    this.pageHeight = view.pageHeight;
    this.hasEmoji = view.emoji !== null;
    this.search = view.search;
    this.stripHeight = view.stripHeight;
    this.action = view.action === null ? null : view.action.face;
    this.actionWidth = view.action === null ? 0 : view.action.width;
    this.isActionPressed = view.action !== null && view.action.isPressed;
    const unit = (this.boardWidth - view.left - view.right) / view.layout.columns;
    const row = view.boardHeight / view.layout.rows;
    const pressedAt = view.pressed === null ? -1 : view.layout.keys.indexOf(view.pressed);
    this.pressed = pressedAt < 0 ? [] : [new Cap(view.layout.keys[pressedAt], view.faces[pressedAt], unit, row)];
    this.popUps = view.popUp === null ? [] : [view.popUp];
    this.notice = view.notice;
    this.words = view.options.words;
    this.chosen = view.options.index;
    // Redraws the keys only when a label or a size changed: most touches only move the highlight.
    const drawn = `${JSON.stringify(view.faces)} ${unit} ${row} ${view.left} ${view.lift} ${view.bandRow} ${view.photo} ${JSON.stringify(view.palette)}`;
    if (drawn === this.drawn) {
      return;
    }
    this.drawn = drawn;
    this.palette = view.palette;
    this.photo = view.photo;
    this.caps = view.layout.keys.map((key: Key, index: number) => new Cap(key, view.faces[index], unit, row));
    const pasteAt = view.layout.keys.findIndex((key: Key) => key.kind === 'paste');
    this.pasteCap = pasteAt < 0 ? null : this.caps[pasteAt];
    this.row = row;
    this.rows = view.layout.rows;
    this.bandRow = view.bandRow;
    this.left = view.left;
    this.right = view.right;
    this.boardHeight = view.boardHeight;
    this.lift = view.lift;
  }

  private picture(backdrop: Backdrop): ResourceStr {
    switch (backdrop) {
      case 'mountains':
        return $r('app.media.mountains');
      case 'dunes':
        return $r('app.media.dunes');
      case 'photo':
        return this.photo;
      default:
        return '';
    }
  }

  private iconOf(icon: Icon | ''): ResourceStr {
    switch (icon) {
      case 'shift':
        return $r('app.media.shift');
      case 'shift_on':
        return $r('app.media.shift_on');
      case 'shift_lock':
        return $r('app.media.shift_lock');
      case 'shift_exact':
        return $r('app.media.shift_exact');
      case 'backspace':
        return $r('app.media.backspace');
      case 'agent':
        return $r('app.media.agent');
      default:
        return '';
    }
  }

  private edge(): BorderOptions {
    if (this.palette.edge.length === 0) {
      return { width: 0 };
    }
    const bottom = Math.max(1, this.palette.depth);
    return { width: { left: 1, right: 1, top: 1, bottom: bottom }, color: this.palette.edge };
  }

  private actionColor(face: Face): ResourceColor {
    if (this.isActionPressed) {
      return this.palette.pressed;
    }
    return face.color.length > 0 ? face.color : Color.Transparent;
  }

  private actionInk(face: Face): string {
    return this.isActionPressed ? this.palette.ink : face.ink;
  }

  /** left and top are the place of the touched part on the board. */
  private touch(event: TouchEvent, left: number, top: number): void {
    const time = event.timestamp / 1000000;
    for (const touch of event.changedTouches) {
      switch (event.type) {
        case TouchType.Down:
          runtime.controller?.down(touch.id, left + touch.x, top + touch.y, time);
          break;
        case TouchType.Move:
          runtime.controller?.move(touch.id, left + touch.x, top + touch.y);
          break;
        case TouchType.Up:
          runtime.controller?.up(touch.id);
          break;
        default:
          runtime.controller?.cancel();
      }
    }
  }

  build() {
    Stack() {
      if (this.palette.backdrop.length > 0) {
        Image(this.picture(this.palette.backdrop))
          .width('100%')
          .height('100%')
          .objectFit(ImageFit.Cover)
          .hitTestBehavior(HitTestMode.None)
      }
      Column()
        .width('100%')
        .height('100%')
        .backgroundColor(Color.Black)
        .opacity(this.palette.shade)
        .hitTestBehavior(HitTestMode.None)
      this.board()
      if (this.page !== null || this.hasEmoji) {
        Column() {
          if (this.page !== null) {
            PagePanel({ page: this.page, labels: this.view?.labels })
          } else {
            EmojiPanel({ recent: this.view?.emoji?.recent ?? [], skinTone: this.view?.emoji?.skinTone ?? 0, labels: this.view?.labels })
          }
        }
        .width('100%')
        .height(this.pageHeight > 0 ? this.pageHeight : '100%')
        .position({ x: 0, y: 0 })
        .padding({ bottom: this.pageHeight > 0 ? 0 : NAVIGATION_SPACE + this.lift })
        .backgroundColor($r('sys.color.ohos_id_color_sub_background'))
      }
    }
    .width('100%')
    .height('100%')
    .linearGradient({ direction: GradientDirection.Bottom, colors: [[this.palette.board[0], 0], [this.palette.board[1], 1]] })
  }

  @Builder
  keyCap(cap: Cap, ink: string, color: ResourceColor, edge: BorderOptions) {
    Stack() {
      if (cap.icon.length > 0) {
        Image(this.iconOf(cap.icon)).width(ICON_SIZE).height(ICON_SIZE).fillColor(ink)
      } else {
        Text(cap.label).fontSize(cap.size).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).fontColor(ink)
      }
    }
    .width(cap.width - 2 * this.palette.gap)
    .height(this.row - 2 * this.palette.gap)
    .position({ x: this.left + cap.left + this.palette.gap, y: cap.top + this.palette.gap })
    .borderRadius(this.palette.radius)
    .border(edge)
    .backgroundColor(color)
    .hitTestBehavior(HitTestMode.None)
  }

  @Builder
  board() {
    Column() {
      if (this.search !== null) {
        Text(`🔍 ${this.search.text.length > 0 ? this.search.text : this.view?.labels.search}`)
          .fontSize(16)
          .maxLines(1)
          .fontColor(this.search.text.length > 0 ? this.palette.ink : this.palette.quiet)
          .width('100%')
          .height(this.search.height)
          .padding({ left: 14, right: 14 })
          .accessibilityText(this.view?.labels.backToEmoji)
          .onClick(() => runtime.controller?.choose(BACK_TO_EMOJI, 0))
      }
      Row() {
        Row() {
          if (this.notice.length > 0) {
            Text(this.notice).fontSize(14).maxLines(1).fontColor(this.palette.quiet)
          } else {
            ForEach(this.words, (word: string, index: number) => {
              Text(word)
                .fontSize(this.search === null ? 16 : 28)
                .minFontSize(10)
                .maxFontSize(this.search === null ? 16 : 28)
                .maxLines(1)
                .textOverflow({ overflow: TextOverflow.Ellipsis })
                .textAlign(TextAlign.Center)
                .layoutWeight(1)
                .height('100%')
                .onTouch((event: TouchEvent) => {
                  // When the finger lands, so that the bar and the keys take effect in the order of the touches.
                  if (event.type === TouchType.Down) {
                    runtime.controller?.tapBar(index);
                  }
                })
                .fontColor(index === this.chosen ? this.palette.ink : this.palette.quiet)
                .fontWeight(index === this.chosen ? FontWeight.Medium : FontWeight.Normal)
            }, (word: string, index: number) => `${index} ${word} ${index === this.chosen}`)
          }
        }
        .justifyContent(FlexAlign.Center)
        .layoutWeight(1)
        .height('100%')
        if (this.action !== null) {
          Stack() {
            if (this.action.icon.length > 0) {
              Image(this.iconOf(this.action.icon)).width(STRIP_ICON_SIZE).height(STRIP_ICON_SIZE).fillColor(this.actionInk(this.action))
            } else {
              Text(this.action.label).fontSize(this.action.size).maxLines(1).fontColor(this.actionInk(this.action))
            }
          }
          .width(this.actionWidth)
          .height('100%')
          .borderRadius(this.stripHeight / 2)
          .backgroundColor(this.actionColor(this.action))
          .onTouch((event: TouchEvent) => this.touch(event, this.boardWidth - this.actionWidth, -this.stripHeight))
        }
      }
      .width('100%')
      .height(this.stripHeight - (this.search === null ? 0 : this.search.height))

      Stack({ alignContent: Alignment.TopStart }) {
        if (this.rows > 2 && this.bandRow >= 0 && this.palette.band.length > 0) {
          Column()
            .width('100%')
            .height(this.row)
            .backgroundColor(this.palette.band)
            .position({ x: 0, y: this.row * this.bandRow })
            .hitTestBehavior(HitTestMode.None)
        }
        ForEach(this.caps, (cap: Cap) => {
          this.keyCap(cap, cap.ink, cap.color.length > 0 ? cap.color : Color.Transparent, this.edge())
        }, (cap: Cap) => `${cap.id()} ${this.left} ${this.palette.edge} ${this.palette.depth}`)
        // The touched key is drawn again on top, so that a touch changes one element.
        ForEach(this.pressed, (cap: Cap) => {
          Stack() {
            this.keyCap(cap, this.palette.ink, this.palette.pressed, { width: 0 })
          }
          .alignContent(Alignment.TopStart)
          .width('100%')
          .height('100%')
          .hitTestBehavior(HitTestMode.None)
          .transition(FADE)
        }, (cap: Cap) => cap.id())
        ForEach(this.popUps, (popUp: PopUp) => {
          Text(popUp.label)
            .fontSize(28)
            .fontColor(this.palette.ink)
            .textAlign(TextAlign.Center)
            .width(popUp.width)
            .height(popUp.height)
            .position({ x: popUp.left, y: popUp.top })
            .borderRadius(10)
            .backgroundColor(this.palette.pressed)
            .shadow({ radius: 8, color: '#40000000', offsetY: 2 })
            .hitTestBehavior(HitTestMode.None)
            .transition(FADE)
        }, (popUp: PopUp) => `${popUp.label} ${popUp.left} ${popUp.top}`)
        // Only a touch on this system button lets the keyboard read the clipboard.
        if (this.pasteCap !== null) {
          PasteButton({ icon: PasteIconStyle.LINES, text: PasteDescription.PASTE, buttonType: ButtonType.Normal })
            .width(this.pasteCap.width - 8)
            .height(this.row - 8)
            .position({ x: this.left + this.pasteCap.left + 4, y: this.pasteCap.top + 4 })
            .onClick((_event: ClickEvent, result: PasteButtonOnClickResult) => {
              runtime.pasteTouched(result === PasteButtonOnClickResult.SUCCESS);
            })
        }
      }
      .width('100%')
      .height(this.boardHeight)
      .onAreaChange((_before: Area, area: Area) => {
        this.boardWidth = area.width as number;
        if (this.view !== null) {
          this.show(this.view);
        }
      })
      .onTouch((event: TouchEvent) => this.touch(event, 0, 0))
    }
    .width('100%')
    .height('100%')
    .padding({ top: this.pageHeight, bottom: NAVIGATION_SPACE + this.lift })
  }
}
