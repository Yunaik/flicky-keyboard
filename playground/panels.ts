import type { View } from '../entry/src/main/ets/engine/controller';
import { EMOJI_GROUPS } from '../entry/src/main/ets/engine/emoji';
import type { DayBar, Page, Row, Section } from '../entry/src/main/ets/engine/page';
import { toned } from '../entry/src/main/ets/engine/settings';
import type { Labels } from '../entry/src/main/ets/engine/texts/texts';

type Choose = (row: string, option: number) => void;
export interface EmojiUse { pick: (emoji: string) => void; deleteBack: () => void; close: () => void; search: () => void }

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

function optionsOf({ id, value, options }: Row, choose: Choose): HTMLElement {
  return made('div', 'options', ...options.map((option, i) => {
    const element = button('option', option, () => choose(id, i), option);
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

function emojiOf({ recent, skinTone }: NonNullable<View['emoji']>, labels: Labels, { pick, deleteBack, close, search }: EmojiUse): HTMLElement[] {
  const groups = [{ icon: '🕘', emojis: recent }, ...EMOJI_GROUPS].map(({ icon, emojis }, at) => ({ name: labels.emojiGroups[at], icon, emojis }));
  const sections = groups.map(({ name, emojis }) => {
    const cells = emojis.map((emoji) => {
      const cell = button('emoji', emoji, () => pick(emoji), toned(emoji, skinTone));
      cell.dataset.emoji = emoji;
      return cell;
    });
    return made('section', '', made('h3', '', name), made('div', 'grid', ...cells));
  });
  const scroll = made('div', 'scroll', ...sections);
  const tabs = groups.map(({ name, icon }, i) => button('tab group', name, () => { scroll.scrollTop = sections[i].offsetTop - scroll.offsetTop; }, icon));
  const letters = button('tab', labels.letters, close, 'ABC');
  const back = button('tab', labels.remove, deleteBack, '⌫');
  letters.dataset.emoji = 'ABC';
  back.dataset.emoji = '⌫';
  const find = button('find', labels.search, search, `🔍 ${labels.search}`);
  find.dataset.emoji = '🔍';
  return [find, scroll, made('footer', '', letters, ...tabs, back)];
}

/** Draws a page or the emoji over the keys, and keeps the scroll position while the same page changes. */
export class Panel {
  private readonly place: HTMLElement;
  private readonly choose: Choose;
  private readonly emojiUse: EmojiUse;
  private drawn = '';
  private title = '';
  private isTouched = false;

  constructor(place: HTMLElement, choose: Choose, emojiUse: EmojiUse) {
    [this.place, this.choose, this.emojiUse] = [place, choose, emojiUse];
    // The text field keeps the focus.
    place.addEventListener('mousedown', (event) => event.preventDefault());
    place.addEventListener('pointerdown', () => { this.isTouched = true; });
    // Lifting the finger that opened the panel is no tap on the row below it; keys of a computer have no pointer.
    place.addEventListener('click', (event) => {
      if (!this.isTouched && event.detail > 0) event.stopPropagation();
      this.isTouched = false;
    }, { capture: true });
  }

  /** Returns whether a panel covers the keys. */
  draw(view: View): boolean {
    const { page, emoji, stripHeight, boardHeight } = view;
    const isOpen = page !== null || emoji !== null;
    this.place.hidden = !isOpen;
    this.place.style.height = `${stripHeight + boardHeight}px`;
    // The last used emoji move only when the panel opens again.
    const content = page === null ? String(isOpen) : JSON.stringify(page);
    if (content !== this.drawn) {
      this.drawn = content;
      this.fill(view);
    }
    return isOpen;
  }

  private fill({ page, emoji, labels }: View): void {
    const title = page === null ? '' : page.title;
    const before = this.place.querySelector('.scroll');
    const at = title === this.title && before !== null ? before.scrollTop : 0;
    this.title = title;
    this.place.replaceChildren(...(page !== null ? pageOf(page, labels, this.choose) : emoji !== null ? emojiOf(emoji, labels, this.emojiUse) : []));
    const after = this.place.querySelector('.scroll');
    if (after !== null) after.scrollTop = at;
  }
}
