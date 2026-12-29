const CHARACTERS = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Where the cursor is after this many characters as a person counts them; it leaves a selection on the side it moves to. */
export function movedCursor(text: string, start: number, end: number, steps: number): number {
  const characters = CHARACTERS.segment(text);
  const isBack = steps < 0;
  let at = isBack ? start : end;
  for (let i = 0; i < Math.abs(steps); i++) {
    const passed = characters.containing(isBack ? at - 1 : at);
    if (passed === undefined) return at;
    at = isBack ? passed.index : passed.index + passed.segment.length;
  }
  return at;
}
