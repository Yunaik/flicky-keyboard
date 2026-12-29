import { Guide, TourStep } from '../app/guide';
import { DemoBoard } from './DemoBoard';

/** One page for each function, with a demonstration. */
@Component
export struct Tour {
  @Require @Prop guide: Guide;
  finish: () => void = () => {};
  @State page: number = 0;
  private swiper: SwiperController = new SwiperController();

  private isLast(): boolean {
    return this.page === this.guide.tour.length - 1;
  }

  build() {
    Column({ space: 12 }) {
      Row() {
        if (!this.isLast()) {
          Text(this.guide.texts.skip).fontSize(17).fontColor($r('app.color.accent')).padding(12).onClick(() => this.finish())
        }
      }
      .width('100%').height(48).justifyContent(FlexAlign.End).padding({ right: 12 })

      Swiper(this.swiper) {
        ForEach(this.guide.tour, (step: TourStep, index: number) => {
          Scroll() {
            Column({ space: 24 }) {
              DemoBoard({ guide: this.guide, demo: step.demo, frame: step.demo.frames[0], isPlaying: this.page === index })
                .accessibilityGroup(true).accessibilityText(`${this.guide.texts.demo}: ${step.title}`)
              Column({ space: 10 }) {
                Text(step.title).fontSize(26).fontWeight(FontWeight.Bold).textAlign(TextAlign.Center)
                Text(step.body).fontSize(17).fontColor($r('app.color.quiet')).textAlign(TextAlign.Center)
              }
            }
            .constraintSize({ maxWidth: 480 }).padding({ left: 20, right: 20, top: 8 })
          }
          .align(Alignment.Top).width('100%').height('100%').scrollBar(BarState.Off)
        }, (step: TourStep) => step.id)
      }
      .index(this.page).loop(false).indicator(false).layoutWeight(1)
      .onChange((index: number) => {
        this.page = index;
      })

      Row({ space: 7 }) {
        ForEach(this.guide.tour, (_: TourStep, index: number) => {
          Row().width(index === this.page ? 22 : 7).height(7).borderRadius(4)
            .backgroundColor(index === this.page ? $r('app.color.accent') : $r('app.color.special_cap'))
        }, (step: TourStep, index: number) => `${step.id} ${index === this.page}`)
      }
      .accessibilityGroup(true).accessibilityText(`${this.page + 1} / ${this.guide.tour.length}`)
      Row() {
        Button(this.isLast() ? this.guide.texts.start : this.guide.texts.next)
          .fontSize(17).fontColor($r('app.color.on_accent')).backgroundColor($r('app.color.accent')).width('100%').height(52)
          .constraintSize({ maxWidth: 480 })
          .onClick(() => {
            if (this.isLast()) {
              this.finish();
            } else {
              this.swiper.showNext();
            }
          })
      }
      .width('100%').justifyContent(FlexAlign.Center).padding({ left: 24, right: 24, bottom: 12 })
    }
    .width('100%').height('100%').backgroundColor($r('app.color.card'))
  }
}
