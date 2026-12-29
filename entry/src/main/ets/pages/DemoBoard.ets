import { Demo, DemoKey, Frame, Guide, momentAt, PanelRow } from '../app/guide';

const ROW = 46;
const FINGER = 38;
/** Milliseconds between two pictures. */
const TICK = 33;
const SHOWN_WORDS = 3;

/** A small keyboard with its text field that plays a demonstration again and again. */
@Component
export struct DemoBoard {
  @Prop @Watch('restart') isPlaying: boolean;
  @Require @Prop guide: Guide;
  @Require @Prop demo: Demo;
  @Require @State frame: Frame;
  @State x: number = -1;
  @State y: number = -1;
  @State unit: number = 0;
  private timer: number = -1;
  private start: number = 0;

  aboutToAppear(): void {
    this.restart();
  }

  aboutToDisappear(): void {
    clearInterval(this.timer);
  }

  restart(): void {
    clearInterval(this.timer);
    this.start = Date.now();
    this.show();
    if (this.isPlaying) {
      this.timer = setInterval(() => this.show(), TICK);
    }
  }

  private show(): void {
    const moment = momentAt(this.demo, Date.now() - this.start);
    if (this.frame !== moment.frame) {
      this.frame = moment.frame;
    }
    this.x = moment.x;
    this.y = moment.y;
  }

  private iconOf(name: string): Resource {
    switch (name) {
      case 'shift':
        return $r('app.media.shift');
      case 'backspace':
        return $r('app.media.backspace');
      default:
        return $r('app.media.agent');
    }
  }

  private labelOf(key: DemoKey): string {
    return this.frame.isUpper && key.kind === 'letter' ? key.label.toUpperCase() : key.label;
  }

  @Builder
  field() {
    Row({ space: 1 }) {
      Text(this.frame.text).fontSize(20).fontColor($r('app.color.ink')).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        .ellipsisMode(EllipsisMode.START).constraintSize({ maxWidth: '96%' })
      Row().width(2).height(22).borderRadius(1).backgroundColor($r('app.color.accent'))
    }
    .width('100%').height(50).padding({ left: 14, right: 14 }).borderRadius(14).backgroundColor($r('app.color.cap'))
  }

  @Builder
  strip() {
    Row({ space: 6 }) {
      if (this.frame.notice.length > 0) {
        Text(this.frame.notice).fontColor($r('app.color.accent')).fontWeight(FontWeight.Medium).maxLines(1).minFontSize(10).maxFontSize(15)
      } else {
        ForEach(this.frame.words.slice(0, SHOWN_WORDS), (word: string, index: number) => {
          Text(word).fontSize(15).maxLines(1).padding({ left: 12, right: 12, top: 4, bottom: 4 }).borderRadius(14)
            .fontColor(index === this.frame.chosen ? $r('app.color.on_accent') : $r('app.color.ink'))
            .backgroundColor(index === this.frame.chosen ? $r('app.color.accent') : Color.Transparent)
            .border({ width: index === this.frame.touched ? 3 : 0, color: $r('app.color.ink') })
        }, (word: string, index: number) => `${index} ${word} ${this.frame.chosen} ${this.frame.touched}`)
      }
    }
    .width('100%').height(38).justifyContent(FlexAlign.Center)
  }

  @Builder
  cap(key: DemoKey) {
    Stack() {
      if (key.icon.length > 0) {
        Image(this.iconOf(key.icon)).width(20).height(20).fillColor($r('app.color.ink'))
      } else {
        Text(this.labelOf(key)).fontSize(key.kind === 'letter' ? 17 : 13).fontColor($r('app.color.ink')).maxLines(1)
      }
    }
    .width(key.w * this.unit - 5).height(ROW - 7).borderRadius(9)
    .backgroundColor(key.kind === 'letter' || key.kind === 'space' ? $r('app.color.cap') : $r('app.color.special_cap'))
    .position({ x: key.x * this.unit + 2.5, y: key.y * ROW + 3.5 })
  }

  @Builder
  panel() {
    if (this.frame.panel !== null && this.frame.panel.emoji.length > 0) {
      Grid() {
        ForEach(this.frame.panel.emoji, (emoji: string) => {
          GridItem() {
            Text(emoji).fontSize(28)
          }
        }, (emoji: string) => emoji)
      }
      .columnsTemplate('1fr 1fr 1fr 1fr 1fr 1fr 1fr 1fr').rowsTemplate('1fr 1fr 1fr').width('100%').height('100%')
    } else if (this.frame.panel !== null) {
      Column() {
        Text(this.frame.panel.title).fontSize(17).fontWeight(FontWeight.Bold).fontColor($r('app.color.ink')).layoutWeight(1)
        ForEach(this.frame.panel.rows, (row: PanelRow) => {
          Row() {
            Text(row.title).fontSize(13).fontColor($r('app.color.ink')).maxLines(1)
            Text(row.value).fontSize(13).fontColor($r('app.color.accent')).maxLines(1)
          }
          .width('100%').layoutWeight(1).justifyContent(FlexAlign.SpaceBetween)
          .border({ width: { top: 1 }, color: $r('app.color.line') })
        }, (row: PanelRow) => row.title)
      }
      .alignItems(HorizontalAlign.Start).width('100%').height('100%').padding({ left: 14, right: 14 })
      .borderRadius(14).backgroundColor($r('app.color.cap'))
    }
  }

  build() {
    Column() {
      this.field()
      this.strip()
      Stack({ alignContent: Alignment.TopStart }) {
        if (this.frame.panel !== null) {
          this.panel()
        } else {
          ForEach(this.guide.keys, (key: DemoKey) => {
            this.cap(key)
          }, (key: DemoKey) => `${key.kind} ${key.label}`)
        }
        if (this.x >= 0) {
          Circle({ width: FINGER, height: FINGER }).fill($r('app.color.accent')).fillOpacity(0.45)
            .stroke($r('app.color.accent')).strokeWidth(2)
            .position({ x: this.x * this.unit - FINGER / 2, y: this.y * ROW - FINGER / 2 })
        }
      }
      .width('100%').height(this.guide.rows * ROW)
      .onAreaChange((_: Area, area: Area) => {
        this.unit = Number(area.width) / this.guide.columns;
      })
    }
    .width('100%').padding(8).borderRadius(22).backgroundColor($r('app.color.board'))
  }
}
