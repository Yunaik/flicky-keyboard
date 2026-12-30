import { CHOOSE_TAB, DayBar, Page, Row as PageRow, Section, Tile } from '../engine/page';
import { Labels } from '../engine/texts/texts';
import { Sheet } from '../engine/theme';
import { runtime } from '../ime/Runtime';
import { ICONS } from './Icons';
import { Lines } from './Lines';

const BAR_HEIGHT = 56;
const ROW_HEIGHT = 48;
const MOST_COLUMNS = 5;
const DONE_WIDTH = 76;
const TILES = 3;
const TILE_HEIGHT = 66;
/** Widths in keys, from the first row to the last; the last key is the action button. */
const KEY_ROWS: number[][] = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 6, 2]];

/** A heading, a chart, a row or some pictures of a page. */
class Line {
  readonly title: string;
  readonly bars: DayBar[];
  readonly row: PageRow | null;
  readonly tiles: Tile[];

  constructor(title: string, bars: DayBar[], row: PageRow | null, tiles: Tile[]) {
    this.title = title;
    this.bars = bars;
    this.row = row;
    this.tiles = tiles;
  }

  id(): string {
    return `${this.title} ${JSON.stringify(this.bars)} ${this.row?.id} ${this.row?.value} ${this.row?.pictures} ${JSON.stringify(this.tiles)}`;
  }
}

function linesOf(section: Section): Line[] {
  const heading = section.title.length > 0 ? [new Line(section.title, [], null, [])] : [];
  const chart = section.bars.length > 0 ? [new Line('', section.bars, null, [])] : [];
  const pictures: Line[] = [];
  const tiles = section.tiles ?? [];
  for (let at = 0; at < tiles.length; at += TILES) {
    pictures.push(new Line('', [], null, tiles.slice(at, at + TILES)));
  }
  return heading.concat(chart, section.rows.map((row: PageRow) => new Line('', [], row, [])), pictures);
}

/** A page of settings, statistics or words above the keys or in their place. */
@Component
export struct PagePanel {
  @Link @Watch('pageChanged') page: Page | null;
  /** The colours of the keyboard's theme. */
  @Require @Prop sheet: Sheet;
  labels: Labels | undefined = undefined;
  /** The title and the tab whose lines the list has. */
  private shown: string = '';
  private readonly lines: Lines<Line> = new Lines();
  private readonly scroller: Scroller = new Scroller();
  private readonly tabScroller: Scroller = new Scroller();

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
    const shown = `${page.title} ${page.tabs?.chosen}`;
    if (shown !== this.shown) {
      this.shown = shown;
      this.scroller.scrollToIndex(0);
      this.showChosenTab();
    }
  }

  private showChosenTab(): void {
    const chosen = this.page?.tabs?.chosen;
    if (chosen !== undefined) {
      this.tabScroller.scrollToIndex(chosen, false, ScrollAlign.CENTER);
    }
  }

  private choose(row: string, option: number): void {
    runtime.controller?.choose(row, option);
  }

  build() {
    Column() {
      Row() {
        if (this.page?.tabs !== undefined) {
          this.tabs()
        } else {
          Text(this.page?.title)
            .fontSize(17)
            .fontWeight(FontWeight.Bold)
            .fontColor(this.sheet.ink)
            .textAlign(TextAlign.Center)
            .layoutWeight(1)
            .padding({ left: DONE_WIDTH })
        }
        Text(this.labels?.done)
          .fontSize(17)
          .fontWeight(FontWeight.Medium)
          .fontColor(this.sheet.accent)
          .textAlign(TextAlign.Center)
          .constraintSize({ minWidth: DONE_WIDTH, minHeight: ROW_HEIGHT })
          .onClick(() => this.choose(this.page?.back ?? 'done', 0))
      }
      .width('100%')
      .height(ROW_HEIGHT)

      List({ scroller: this.scroller }) {
        LazyForEach(this.lines, (line: Line) => {
          ListItem() {
            this.lineView(line)
          }
        }, (line: Line, index: number) => `${index} ${line.id()} ${this.sheet.ground} ${this.sheet.accent}`)
      }
      .layoutWeight(1)
      .width('100%')
      .padding({ left: 12, right: 12 })
    }
    .width('100%')
    .height('100%')
    .backgroundColor(this.sheet.ground)
  }

  /** The parts of the page stand in the place of its title. */
  @Builder
  tabs() {
    List({ space: 4, scroller: this.tabScroller }) {
      ForEach(this.page?.tabs?.names ?? [], (name: string, index: number) => {
        ListItem() {
          Text(name)
            .fontSize(15)
            .fontColor(index === this.page?.tabs?.chosen ? this.sheet.ink : this.sheet.quiet)
            .padding({ left: 13, right: 13, top: 9, bottom: 9 })
            .borderRadius(19)
            .backgroundColor(index === this.page?.tabs?.chosen ? this.sheet.chip : Color.Transparent)
            .onClick(() => this.choose(CHOOSE_TAB, index))
        }
      }, (name: string, index: number) => `${name} ${index === this.page?.tabs?.chosen} ${this.sheet.ground}`)
    }
    .listDirection(Axis.Horizontal)
    .alignListItem(ListItemAlign.Center)
    .scrollBar(BarState.Off)
    .padding({ left: 12, right: 12 })
    .height('100%')
    .layoutWeight(1)
    .onAppear(() => this.showChosenTab())
  }

  @Builder
  tileView(tile: Tile) {
    Column({ space: 4 }) {
      Column() {
        ForEach(KEY_ROWS, (widths: number[], row: number) => {
          Row({ space: 2 }) {
            ForEach(widths, (width: number, at: number) => {
              Column() {
                if (this.capOf(tile, row, at, widths.length).length === 0) {
                  Column().width(2).height(5).backgroundColor(tile.ink)
                }
              }
              .justifyContent(FlexAlign.Center)
              .width(`${width * 9}%`)
              .height('100%')
              .borderRadius(Math.min(5, tile.radius / 3))
              .backgroundColor(this.capOf(tile, row, at, widths.length).length > 0 ? this.capOf(tile, row, at, widths.length) : Color.Transparent)
            })
          }
          .justifyContent(FlexAlign.Center)
          .width('100%')
          .layoutWeight(1)
          .padding({ top: 1.5, bottom: 1.5 })
        })
      }
      .width('100%')
      .height(TILE_HEIGHT)
      .padding({ left: 5, right: 5, top: 6, bottom: 6 })
      .borderRadius(10)
      .border({ width: tile.isChosen ? 3 : 1, color: tile.isChosen ? this.sheet.accent : this.sheet.chip })
      .linearGradient({ direction: GradientDirection.Bottom, colors: [[tile.board[0], 0], [tile.board[1], 1]] })

      Text(tile.title)
        .fontSize(14)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
        .fontColor(this.sheet.ink)
        .fontWeight(tile.isChosen ? FontWeight.Medium : FontWeight.Normal)
    }
    .width(`${100 / TILES}%`)
    .padding({ left: 4, right: 4, top: 4, bottom: 8 })
    .accessibilityGroup(true)
    .accessibilityText(tile.title)
    .onClick(() => this.choose(tile.id, 0))
  }

  /** The colour of a key in the picture of a theme, or an empty text where only its letter shows. */
  private capOf(tile: Tile, row: number, at: number, keys: number): string {
    if (row === KEY_ROWS.length - 1 && at === keys - 1) {
      return tile.accent;
    }
    return row > 1 && (at === 0 || at === keys - 1) ? tile.special : tile.key;
  }

  @Builder
  lineView(line: Line) {
    if (line.tiles.length > 0) {
      Row() {
        ForEach(line.tiles, (tile: Tile) => {
          this.tileView(tile)
        }, (tile: Tile) => `${tile.id} ${tile.isChosen} ${tile.board}`)
      }
      .width('100%')
    } else if (line.row !== null) {
      this.rowView(line.row)
    } else if (line.bars.length > 0) {
      this.chart(line.bars)
    } else {
      Text(line.title).fontSize(13).fontColor(this.sheet.quiet).padding({ left: 8, top: 16, bottom: 6 })
    }
  }

  @Builder
  chart(bars: DayBar[]) {
    Row({ space: 8 }) {
      ForEach(bars, (bar: DayBar) => {
        Column({ space: 3 }) {
          Text(`${bar.value}`).fontSize(11).fontColor(this.sheet.ink)
          Column()
            .width('100%')
            .height(Math.max(3, BAR_HEIGHT * bar.value / Math.max(1, ...bars.map((day: DayBar) => day.value))))
            .borderRadius(4)
            .backgroundColor(this.sheet.accent)
          Text(bar.label).fontSize(11).fontColor(this.sheet.quiet)
        }
        .layoutWeight(1)
      }, (bar: DayBar) => `${bar.label} ${bar.value}`)
    }
    .alignItems(VerticalAlign.Bottom)
    .width('100%')
    .padding(12)
    .backgroundColor(this.sheet.card)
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
            .fillColor(option === row.value ? this.sheet.onAccent : this.sheet.ink)
          Text(option)
            .fontSize(11)
            .maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
            .fontColor(option === row.value ? this.sheet.onAccent : this.sheet.ink)
        }
        .width(`${100 / Math.min(MOST_COLUMNS, row.options.length)}%`)
        .padding({ left: 2, right: 2, top: 9, bottom: 7 })
        .borderRadius(12)
        .backgroundColor(option === row.value ? this.sheet.accent : this.sheet.chip)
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
            Column().width('100%').height('100%').borderRadius(9).backgroundColor(this.sheet.accent).opacity(0.14)
            Image(ICONS[row.icon]).width(20).height(20).fillColor(this.sheet.accent)
          }
          .width(32)
          .height(32)
          .margin({ right: 12 })
        }
        Text(row.title).fontSize(16).layoutWeight(1).fontColor(this.sheet.ink)
        if (row.kind === 'switch') {
          Toggle({ type: ToggleType.Switch, isOn: row.value === row.options[1] })
            .selectedColor(this.sheet.accent)
            .switchPointColor(this.sheet.card)
            .onChange((isOn: boolean) => {
              if (isOn !== (row.value === row.options[1])) {
                this.choose(row.id, isOn ? 1 : 0);
              }
            })
        } else if (row.kind === 'info') {
          Text(row.value).fontSize(16).fontColor(this.sheet.quiet)
        } else if (row.kind === 'open') {
          Text(`${row.value} ›`).fontSize(16).fontColor(this.sheet.quiet)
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
        Text(row.hint).fontSize(13).width('100%').fontColor(this.sheet.quiet).padding({ bottom: 10 })
      }
      if (row.pictures.length > 0) {
        this.pictures(row)
      } else if (row.kind === 'choice') {
        Scroll() {
          Row({ space: 6 }) {
            ForEach(row.options, (option: string, index: number) => {
              Text(option)
                .fontSize(14)
                .padding({ left: 14, right: 14, top: 9, bottom: 9 })
                .borderRadius(18)
                .fontColor(option === row.value ? this.sheet.onAccent : this.sheet.ink)
                .backgroundColor(option === row.value ? this.sheet.accent : this.sheet.chip)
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
    .backgroundColor(this.sheet.card)
  }
}
