import { EMOJI_GROUPS, EmojiGroup } from '../engine/emoji';
import { SEARCH_EMOJI } from '../engine/page';
import { toned } from '../engine/settings';
import { Labels } from '../engine/texts/texts';
import { runtime } from '../ime/Runtime';
import { Lines } from './Lines';

const CELL = 44;
const BAR_HEIGHT = 44;

/** A heading with the name of a group, or one line of emoji. */
class EmojiLine {
  readonly group: number;
  readonly heading: string;
  readonly emojis: string[];

  constructor(group: number, heading: string, emojis: string[]) {
    this.group = group;
    this.heading = heading;
    this.emojis = emojis;
  }
}

/** A search field, all emoji in one scrolling list, and below it ABC, a tab for each group and backspace. */
@Component
export struct EmojiPanel {
  recent: string[] = [];
  skinTone: number = 0;
  labels: Labels | undefined = undefined;
  @State group: number = 0;
  @State columns: number = 0;
  private all: EmojiLine[] = [];
  private readonly lines: Lines<EmojiLine> = new Lines();
  private readonly scroller: Scroller = new Scroller();
  private readonly icons: string[] = ['🕘'].concat(EMOJI_GROUPS.map((group: EmojiGroup) => group.icon));

  private arrange(width: number): void {
    const columns = Math.max(1, Math.floor(width / CELL));
    if (columns === this.columns) {
      return;
    }
    this.columns = columns;
    this.all = [];
    this.add(0, this.nameOf(0), this.recent);
    EMOJI_GROUPS.forEach((group: EmojiGroup, index: number) => this.add(index + 1, this.nameOf(index + 1), group.emojis));
    this.lines.show(this.all);
  }

  private nameOf(group: number): string {
    return this.labels?.emojiGroups[group] ?? '';
  }

  private add(group: number, name: string, emojis: string[]): void {
    this.all.push(new EmojiLine(group, name, []));
    for (let at = 0; at < emojis.length; at += this.columns) {
      this.all.push(new EmojiLine(group, '', emojis.slice(at, at + this.columns)));
    }
  }

  build() {
    Column() {
      Text(`🔍 ${this.labels?.search}`)
        .fontSize(16)
        .fontColor($r('sys.color.ohos_id_color_text_secondary'))
        .width('100%')
        .height(36)
        .margin({ top: 8, bottom: 4 })
        .padding({ left: 10 })
        .borderRadius(10)
        .backgroundColor($r('sys.color.ohos_id_color_list_card_bg'))
        .onClick(() => runtime.controller?.choose(SEARCH_EMOJI, 0))
      List({ scroller: this.scroller }) {
        LazyForEach(this.lines, (line: EmojiLine) => {
          ListItem() {
            if (line.heading.length > 0) {
              Text(line.heading).fontSize(13).fontColor($r('sys.color.ohos_id_color_text_secondary')).padding({ left: 8, top: 8, bottom: 4 })
            } else {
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
            }
          }
        }, (line: EmojiLine) => `${this.columns} ${line.group} ${line.heading} ${line.emojis.join('')}`)
      }
      .layoutWeight(1)
      .width('100%')
      .onScrollIndex((start: number) => {
        this.group = this.all[start]?.group ?? 0;
      })

      Row() {
        this.tab('ABC', this.labels?.letters, false, () => runtime.controller?.choose('done', 0))
        ForEach(this.icons, (icon: string, index: number) => {
          this.tab(icon, this.nameOf(index), index === this.group, () => {
            this.scroller.scrollToIndex(this.all.findIndex((line: EmojiLine) => line.group === index));
          })
        }, (icon: string, index: number) => `${icon} ${index === this.group}`)
        this.tab('⌫', this.labels?.remove, false, () => runtime.controller?.deleteBack())
      }
      .width('100%')
      .height(BAR_HEIGHT)
    }
    .width('100%')
    .height('100%')
    .padding({ left: 6, right: 6 })
    .backgroundColor($r('sys.color.ohos_id_color_sub_background'))
    .onAreaChange((_before: Area, area: Area) => this.arrange((area.width as number) - 12))
  }

  @Builder
  tab(label: string, name: string | undefined, isChosen: boolean, tapped: () => void) {
    Text(label)
      .grayscale(1)
      .fontSize(16)
      .textAlign(TextAlign.Center)
      .fontColor($r('sys.color.ohos_id_color_text_primary'))
      .layoutWeight(1)
      .height('100%')
      .borderRadius(8)
      .backgroundColor(isChosen ? $r('sys.color.ohos_id_color_list_card_bg') : Color.Transparent)
      .accessibilityText(name)
      .onClick(tapped)
  }
}
