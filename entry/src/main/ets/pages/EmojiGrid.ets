import { EMOJI_GROUPS, EmojiGroup } from '../engine/emoji';
import { toned } from '../engine/settings';
import { runtime } from '../ime/Runtime';
import { Lines } from './Lines';

const CELL = 44;
/** Between two groups. */
const PAUSE = 10;

/** One line of emoji. */
class EmojiLine {
  readonly group: number;
  readonly emojis: string[];
  readonly isLast: boolean;

  constructor(group: number, emojis: string[], isLast: boolean) {
    this.group = group;
    this.emojis = emojis;
    this.isLast = isLast;
  }
}

/** All emoji in one scrolling grid, the last used ones first; the keys around it belong to the board. */
@Component
export struct EmojiGrid {
  recent: string[] = [];
  skinTone: number = 0;
  @Prop group: number = 0;
  @Prop @Watch('jump') jumps: number = 0;
  @State columns: number = 0;
  private all: EmojiLine[] = [];
  private readonly lines: Lines<EmojiLine> = new Lines();
  private readonly scroller: Scroller = new Scroller();

  private arrange(width: number): void {
    const columns = Math.max(1, Math.floor(width / CELL));
    if (columns === this.columns) {
      return;
    }
    this.columns = columns;
    this.all = [];
    this.add(0, this.recent);
    EMOJI_GROUPS.forEach((group: EmojiGroup, index: number) => this.add(index + 1, group.emojis));
    this.lines.show(this.all);
  }

  private add(group: number, emojis: string[]): void {
    for (let at = 0; at < emojis.length; at += this.columns) {
      this.all.push(new EmojiLine(group, emojis.slice(at, at + this.columns), at + this.columns >= emojis.length));
    }
  }

  private jump(): void {
    const line = this.all.findIndex((line: EmojiLine) => line.group === this.group);
    if (line >= 0) {
      this.scroller.scrollToIndex(line);
    }
  }

  build() {
    List({ scroller: this.scroller }) {
      LazyForEach(this.lines, (line: EmojiLine) => {
        ListItem() {
          Row() {
            ForEach(line.emojis, (emoji: string) => {
              Text(toned(emoji, this.skinTone))
                .fontSize(30)
                .textAlign(TextAlign.Center)
                .width(`${100 / this.columns}%`)
                .height(CELL)
                .onClick(() => runtime.controller?.pickEmoji(emoji))
            }, (emoji: string) => emoji)
          }
          .width('100%')
          .padding({ bottom: line.isLast ? PAUSE : 0 })
        }
      }, (line: EmojiLine) => `${this.columns} ${line.group} ${line.emojis.join('')}`)
    }
    .width('100%')
    .height('100%')
    .scrollBar(BarState.Off)
    .onScrollIndex((start: number) => {
      if (start < this.all.length) {
        runtime.controller?.scrolledTo(this.all[start].group);
      }
    })
    .onAreaChange((_before: Area, area: Area) => this.arrange(area.width as number))
  }
}
