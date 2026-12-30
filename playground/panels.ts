import type { EmojiPanel, View } from '../entry/src/main/ets/engine/controller';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import type { DayBar, Page, Row, Section } from '../entry/src/main/ets/engine/page';
import { toned } from '../entry/src/main/ets/engine/settings';
import type { Labels } from '../entry/src/main/ets/engine/texts/texts';

type Choose = (row: string, option: number) => void;
export interface EmojiUse { pick: (emoji: string) => void; scrolledTo: (group: number) => void }

const BAR_HEIGHT = 56;

function made(name: string, className: string, ...content: (string | Node)[]): HTMLElement {
  const element = document.createElement(name);
  element.className = className;
  element.append(...content);
  return element;
}

function button(className: string, label: string, tapped: () => void, ...content: (string | Node)[]): HTMLElement {
  const element = made('button', className, ...content);
  element.setAttribute('aria-label', label);
  element.addEventListener('click', tapped);
  return element;
}

/** A picture in the colour of the text around it. */
export function iconOf(name: string): HTMLElement {
  const icon = made('i', 'icon');
  icon.style.setProperty('--icon', `url("/${name}.svg")`);
  return icon;
}

function optionsOf({ id, value, options, pictures }: Row, choose: Choose): HTMLElement {
  return made('div', pictures.length === options.length ? 'pictures' : 'options', ...options.map((option, i) => {
    const element = button('option', option, () => choose(id, i), ...(pictures[i] === undefined ? [] : [iconOf(pictures[i])]), option);
    element.dataset.option = option;
    element.setAttribute('aria-pressed', String(option === value));
    return element;
  }));
}

function rowOf(row: Row, choose: Choose): HTMLElement {
  const { id, title, kind, value, options } = row;
  const isOn = kind === 'switch' && value === options[1];
  const content: Record<Row['kind'], () => HTMLElement> = {
    switch: () => {
      const element = button('row', title, () => choose(id, isOn ? 0 : 1), title, made('span', 'switch'));
      element.setAttribute('role', 'switch');
      element.setAttribute('aria-checked', String(isOn));
      return element;
    },
    choice: () => made('div', 'row tall', title, optionsOf(row, choose)),
    info: () => made('div', 'row', title, made('span', 'value', value)),
    open: () => button('row', title, () => choose(id, 0), title, made('span', 'value', `${value} ›`)),
    word: () => button('row', `Forget ${title}`, () => choose(id, 0), title, made('span', 'remove', '−')),
  };
  const element = content[kind]();
  if (row.icon !== '') element.prepend(made('span', 'tile', iconOf(row.icon)));
  if (row.hint.length > 0) element.append(made('small', '', row.hint));
  Object.assign(element.dataset, { row: title, line: value.length > 0 ? `${title}: ${value}` : title });
  return element;
}

function chart(bars: DayBar[]): HTMLElement {
  const most = Math.max(1, ...bars.map(({ value }) => value));
  return made('div', 'chart', ...bars.map(({ label, value }) => {
    const bar = made('i', '');
    bar.style.height = `${Math.max(3, (BAR_HEIGHT * value) / most)}px`;
    return made('div', '', String(value), bar, label);
  }));
}

function sectionOf({ title, bars, rows }: Section, choose: Choose): HTMLElement {
  const content = [...(bars.length > 0 ? [chart(bars)] : []), ...rows.map((row) => rowOf(row, choose))];
  return made('section', '', made('h3', '', title), made('div', 'rows', ...content));
}

function pageOf(page: Page, { done }: Labels, choose: Choose): HTMLElement[] {
  const head = made('header', '', made('b', '', page.title), button('done', done, () => choose(page.back, 0), done));
  return [head, made('div', 'scroll', ...page.sections.map((section) => sectionOf(section, choose)))];
}

/** Draws a page over the keys, and keeps the scroll position while the same page changes. */
export class Panel {
  private readonly place: HTMLElement;
  private readonly choose: Choose;
  private drawn = '';
  private title = '';
  private isTouched = false;

  constructor(place: HTMLElement, choose: Choose) {
    [this.place, this.choose] = [place, choose];
    // The text field keeps the focus.
    place.addEventListener('mousedown', (event) => event.preventDefault());
    place.addEventListener('pointerdown', () => { this.isTouched = true; });
    // Lifting the finger that opened the panel is no tap on the row below it; keys of a computer have no pointer.
    place.addEventListener('click', (event) => {
      if (!this.isTouched && event.detail > 0) event.stopPropagation();
      this.isTouched = false;
    }, { capture: true });
  }

  /** Returns whether a page covers the keys. */
  draw({ page, labels, stripHeight, boardHeight }: View): boolean {
    this.place.hidden = page === null;
    this.place.style.height = `${stripHeight + boardHeight}px`;
    const content = JSON.stringify(page);
    if (content !== this.drawn) {
      this.drawn = content;
      this.fill(page, labels);
    }
    return page !== null;
  }

  private fill(page: Page | null, labels: Labels): void {
    const title = page === null ? '' : page.title;
    const before = this.place.querySelector('.scroll');
    const at = title === this.title && before !== null ? before.scrollTop : 0;
    this.title = title;
    this.place.replaceChildren(...(page === null ? [] : pageOf(page, labels, this.choose)));
    const after = this.place.querySelector('.scroll');
    if (after !== null) after.scrollTop = at;
  }
}

/** All emoji in one scrolling grid beside the keys of their panel. */
export class EmojiGrid {
  private readonly place: HTMLElement;
  private readonly use: EmojiUse;
  private sections: HTMLElement[] = [];
  private jumps = 0;

  constructor(place: HTMLElement, use: EmojiUse) {
    [this.place, this.use] = [place, use];
    place.addEventListener('mousedown', (event) => event.preventDefault());
    place.addEventListener('scroll', () => {
      // A phone reports places above the top while the grid bounces.
      use.scrolledTo(Math.max(0, this.sections.findLastIndex((section) => section.offsetTop <= place.scrollTop)));
    });
  }

  draw({ emoji, stripHeight }: View): void {
    this.place.hidden = emoji === null;
    if (emoji === null) {
      this.sections = [];
      return;
    }
    const { grid: { left, width, height }, group, jumps } = emoji;
    Object.assign(this.place.style, { left: `${left}px`, top: `${stripHeight}px`, width: `${width}px`, height: `${height}px` });
    if (this.sections.length === 0) this.fill(emoji);
    else if (jumps !== this.jumps) this.place.scrollTop = this.sections[group].offsetTop;
    this.jumps = jumps;
  }

  private fill({ recent, skinTone }: EmojiPanel): void {
    this.sections = [recent, ...EMOJI_GROUPS.map(({ emojis }) => emojis)].map((emojis) => made('section', 'grid', ...emojis.map((emoji) => {
      const cell = button('emoji', emoji, () => this.use.pick(emoji), toned(emoji, skinTone));
      cell.dataset.emoji = emoji;
      return cell;
    })));
    this.place.replaceChildren(...this.sections);
    this.place.scrollTop = 0;
  }
}
