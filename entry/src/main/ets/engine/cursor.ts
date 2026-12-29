import type { Edit } from './session';

const MOST_PLACES = 32;

/** Where an edit puts the cursor; between is the place after its deletion, before its text. */
interface Place {
  end: number;
  between: number | null;
}

/** Follows the cursor in an app whose text cannot be read, to notice changes that the keyboard did not make. */
export class Cursor {
  /** Where the edits put the cursor since the last place that the app confirmed, newest last; reports can be late. */
  private places: Place[] = [{ end: 0, between: null }];
  private report: { begin: number; end: number } | null = null;

  edited({ deleteBefore, insert }: Edit): void {
    const start = Math.max(0, this.places[this.places.length - 1].end - deleteBefore);
    const between = deleteBefore > 0 ? start : null;
    this.places = [...this.places, { end: start + insert.length, between }].slice(-MOST_PLACES);
    this.report = null;
  }

  /** Reports come in order, so places before a reported one cannot be reported any more. */
  moved(begin: number, end: number): void {
    this.report = { begin, end };
    if (begin !== end) return;
    const index = this.places.findIndex((place) => place.end === begin || place.between === begin);
    if (index >= 0) this.confirm(index, begin);
  }

  /** Whether the text before the cursor is still what the keyboard wrote, is empty, or is unknown. */
  look(): 'same' | 'empty' | 'unknown' {
    if (this.report === null) return 'same';
    const { begin, end } = this.report;
    this.report = null;
    const last = begin === end ? this.places.map((place) => place.end).lastIndexOf(begin) : -1;
    const isBetween = begin === end && this.places.some(({ between }) => between === begin);
    if (last < 0 && !isBetween) {
      this.places = [{ end: begin, between: null }];
      return begin === 0 ? 'empty' : 'unknown';
    }
    this.confirm(Math.max(0, last), begin);
    return 'same';
  }

  private confirm(index: number, place: number): void {
    const [first, ...later] = this.places.slice(index);
    this.places = [first.end === place ? { end: place, between: null } : first, ...later];
  }
}
