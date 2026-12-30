import { DayBar, Page, Row as PageRow, Section } from '../engine/page';
import { Labels } from '../engine/texts/texts';
import { runtime } from '../ime/Runtime';
import { ICONS } from './Icons';
import { Lines } from './Lines';

const BAR_HEIGHT = 56;
const ROW_HEIGHT = 48;
const MOST_COLUMNS = 5;

/** A heading, a chart or a row of a page. */
class Line {
  readonly title: string;
  readonly bars: DayBar[];
  readonly row: PageRow | null;

  constructor(title: string, bars: DayBar[], row: PageRow | null) {
    this.title = title;
    this.bars = bars;
    this.row = row;
  }

  id(): string {
    return `${this.title} ${JSON.stringify(this.bars)} ${this.row?.id} ${this.row?.value} ${this.row?.pictures}`;
  }
}

function linesOf(section: Section): Line[] {
  const heading = [new Line(section.title, [], null)];
  const chart = section.bars.length > 0 ? [new Line('', section.bars, null)] : [];
  return heading.concat(chart, section.rows.map((row: PageRow) => new Line('', [], row)));
}

/** A page of settings, statistics or words above the keys or in their place. */
@Component
export struct PagePanel {
  @Link @Watch('pageChanged') page: Page | null;
  labels: Labels | undefined = undefined;
  private title: string = '';
  private readonly lines: Lines<Line> = new Lines();
  private readonly scroller: Scroller = new Scroller();

  aboutToAppear(): void {
    this.pageChanged();
  }

  private pageChanged(): void {
    const page = this.page;
    if (page === null) {
      return;
    }
    let lines: Line[] = [];
    page.sections.forEach((section: Section) => {
      lines = lines.concat(linesOf(section));
    });
    this.lines.show(lines);
    if (page.title !== this.title) {
      this.title = page.title;
      this.scroller.scrollToIndex(0);
    }
  }

  private choose(row: string, option: number): void {
    runtime.controller?.choose(row, option);
  }

  build() {
    Column() {
      Stack() {
        Text(this.page?.title).fontSize(17).fontWeight(FontWeight.Bold).fontColor($r('sys.color.ohos_id_color_text_primary'))
        Row() {
          Text(this.labels?.done)
            .fontSize(17)
            .fontWeight(FontWeight.Medium)
            .fontColor($r('sys.color.ohos_id_color_emphasize'))
            .padding(10)
            .onClick(() => this.choose(this.page?.back ?? 'done', 0))
        }
        .width('100%')
        .justifyContent(FlexAlign.End)
      }
      .width('100%')
      .height(ROW_HEIGHT)

      List({ scroller: this.scroller }) {
        LazyForEach(this.lines, (line: Line) => {
          ListItem() {
            this.lineView(line)
          }
        }, (line: Line, index: number) => `${index} ${line.id()}`)
      }
      .layoutWeight(1)
      .width('100%')
      .padding({ left: 12, right: 12 })
    }
    .width('100%')
    .height('100%')
    .backgroundColor($r('sys.color.ohos_id_color_sub_background'))
  }

  @Builder
  lineView(line: Line) {
    if (line.row !== null) {
      this.rowView(line.row)
    } else if (line.bars.length > 0) {
      this.chart(line.bars)
    } else {
      Text(line.title).fontSize(13).fontColor($r('sys.color.ohos_id_color_text_secondary')).padding({ left: 8, top: 16, bottom: 6 })
    }
  }

  @Builder
  chart(bars: DayBar[]) {
    Row({ space: 8 }) {
      ForEach(bars, (bar: DayBar) => {
        Column({ space: 3 }) {
          Text(`${bar.value}`).fontSize(11).fontColor($r('sys.color.ohos_id_color_text_primary'))
          Column()
            .width('100%')
            .height(Math.max(3, BAR_HEIGHT * bar.value / Math.max(1, ...bars.map((day: DayBar) => day.value))))
            .borderRadius(4)
            .backgroundColor($r('sys.color.ohos_id_color_emphasize'))
          Text(bar.label).fontSize(11).fontColor($r('sys.color.ohos_id_color_text_secondary'))
        }
        .layoutWeight(1)
      }, (bar: DayBar) => `${bar.label} ${bar.value}`)
    }
    .alignItems(VerticalAlign.Bottom)
    .width('100%')
    .padding(12)
    .backgroundColor($r('sys.color.ohos_id_color_list_card_bg'))
  }

  /** A tile for each option. */
  @Builder
  pictures(row: PageRow) {
    Flex({ wrap: FlexWrap.Wrap }) {
      ForEach(row.options, (option: string, index: number) => {
        Column({ space: 4 }) {
          Image(ICONS[row.pictures[index]])
            .width(22)
            .height(22)
            .fillColor(option === row.value ? Color.White : $r('sys.color.ohos_id_color_text_primary'))
          Text(option)
            .fontSize(11)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .fontColor(option === row.value ? Color.White : $r('sys.color.ohos_id_color_text_primary'))
        }
        .width(`${100 / Math.min(MOST_COLUMNS, row.options.length)}%`)
        .padding({ left: 2, right: 2, top: 9, bottom: 7 })
        .borderRadius(12)
        .backgroundColor(option === row.value ? $r('sys.color.ohos_id_color_emphasize') : $r('sys.color.ohos_id_color_sub_background'))
        .onClick(() => this.choose(row.id, index))
      }, (option: string, index: number) => `${option} ${option === row.value} ${row.pictures[index]}`)
    }
    .width('100%')
    .padding({ bottom: 10 })
  }

  @Builder
  rowView(row: PageRow) {
    Column() {
      Row() {
        if (row.icon.length > 0) {
          Stack() {
            Column().width('100%').height('100%').borderRadius(9).backgroundColor($r('sys.color.ohos_id_color_emphasize')).opacity(0.14)
            Image(ICONS[row.icon]).width(20).height(20).fillColor($r('sys.color.ohos_id_color_emphasize'))
          }
          .width(32)
          .height(32)
          .margin({ right: 12 })
        }
        Text(row.title).fontSize(16).layoutWeight(1).fontColor($r('sys.color.ohos_id_color_text_primary'))
        if (row.kind === 'switch') {
          Toggle({ type: ToggleType.Switch, isOn: row.value === row.options[1] })
            .onChange((isOn: boolean) => {
              if (isOn !== (row.value === row.options[1])) {
                this.choose(row.id, isOn ? 1 : 0);
              }
            })
        } else if (row.kind === 'info') {
          Text(row.value).fontSize(16).fontColor($r('sys.color.ohos_id_color_text_secondary'))
        } else if (row.kind === 'open') {
          Text(`${row.value} ›`).fontSize(16).fontColor($r('sys.color.ohos_id_color_text_secondary'))
        } else if (row.kind === 'word') {
          Text('✕').fontSize(16).fontColor($r('sys.color.ohos_id_color_warning')).accessibilityText(this.labels?.forget)
        }
      }
      .width('100%')
      .height(ROW_HEIGHT)
      .onClick(() => {
        if (row.kind === 'open' || row.kind === 'word') {
          this.choose(row.id, 0);
        }
      })

      if (row.hint.length > 0) {
        Text(row.hint).fontSize(13).width('100%').fontColor($r('sys.color.ohos_id_color_text_secondary')).padding({ bottom: 10 })
      }
      if (row.pictures.length > 0) {
        this.pictures(row)
      } else if (row.kind === 'choice') {
        Scroll() {
          Row({ space: 6 }) {
            ForEach(row.options, (option: string, index: number) => {
              Text(option)
                .fontSize(14)
                .padding({ left: 12, right: 12, top: 6, bottom: 6 })
                .borderRadius(14)
                .fontColor(option === row.value ? Color.White : $r('sys.color.ohos_id_color_text_primary'))
                .backgroundColor(option === row.value ? $r('sys.color.ohos_id_color_emphasize') : $r('sys.color.ohos_id_color_sub_background'))
                .onClick(() => this.choose(row.id, index))
            }, (option: string) => `${option} ${option === row.value}`)
          }
        }
        .scrollable(ScrollDirection.Horizontal)
        .scrollBar(BarState.Off)
        .align(Alignment.Start)
        .width('100%')
        .padding({ bottom: 10 })
      }
    }
    .padding({ left: 14, right: 14 })
    .backgroundColor($r('sys.color.ohos_id_color_list_card_bg'))
  }
}
