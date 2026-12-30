import type { View } from '../entry/src/main/ets/engine/controller';
import { Controller } from '../entry/src/main/ets/engine/controller';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import type { Settings } from '../entry/src/main/ets/engine/settings';
import { EN } from '../entry/src/main/ets/engine/texts/en';
import { SENTENCE_START } from '../entry/src/main/ets/engine/wordbook';
import { buildLexicon } from '../scripts/lexicon';
import { buildPairs } from '../scripts/pairs';
import { libraryOf } from './library';
import { native } from './native';
import { ENGLISH } from './words';

export const PAIRS = buildPairs([
  { previous: SENTENCE_START, next: 'the', freq: 230 }, { previous: SENTENCE_START, next: 'hello', freq: 220 },
  { previous: 'hello', next: 'world', freq: 230 }, { previous: 'hello', next: 'there', freq: 220 }, { previous: 'hello', next: 'people', freq: 210 },
  { previous: 'hello', next: 'you', freq: 200 }, { previous: 'the', next: 'world', freq: 230 }, { previous: 'world', next: 'of', freq: 230 },
], 6);

/** The whole keyboard on a small field; time passes at once. */
export function keyboard(settings: Settings): { bar: () => View['options']; controller: Controller; session: Session; text: () => string; saved: () => Settings; page: () => View['page']; notice: () => string; view: () => View; tick: () => void } {
  let [text, saved, view, timers] = ['', settings, null as View | null, [] as (() => void)[]];
  const session = new Session(
    native, libraryOf({ en: buildLexicon(ENGLISH, 'en') }, { en: PAIRS }), [], { learned: () => {}, committed: (commit) => controller.wordFinished(commit) },
  );
  session.start('', TEXT_FIELD);
  const nothing = (): void => {};
  const bars: View['bar'][] = [];
  const controller: Controller = new Controller(
    session,
    {
      edit: ({ deleteBefore, insert }) => { text = text.slice(0, text.length - deleteBefore) + insert; },
      act: nothing, moveCursor: nothing, enter: nothing, hide: nothing, switchKeyboard: nothing, choosePhoto: nothing, fetchWords: nothing, paste: nothing,
      vibrate: nothing, click: nothing, save: (next) => { saved = next; }, now: () => new Date(2026, 11, 8),
    },
    EN, settings, (run) => { timers.push(run); return () => { timers = timers.filter((other) => other !== run); }; }, (next) => { view = next; bars.push(next.bar); },
  );
  controller.setScreen({ width: 360, height: 780, halfFolded: false });
  controller.open('letters');
  const tick = (): void => timers.splice(0).forEach((run) => run());
  const bar = (): View['options'] => {
    while (timers.length > 0) tick();
    return (view as unknown as View).options;
  };
  const drawn = (): View => view as unknown as View;
  return { bar, controller, session, text: () => text, saved: () => saved, page: () => drawn().page, notice: () => drawn().notice, view: drawn, bars, tick };
}
