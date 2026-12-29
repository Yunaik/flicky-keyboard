import type { InterfaceLanguage } from '../entry/src/main/ets/engine/texts/all';
import { LANGUAGES } from '../entry/src/main/ets/engine/languages';
import type { NativeEngine } from '../entry/src/main/ets/engine/wordbook';
import { DE, DE_SAMPLES } from './de';
import { EN, EN_SAMPLES } from './en';
import { ES, ES_SAMPLES } from './es';
import { FR, FR_SAMPLES } from './fr';
import type { Demo, Guide, GuideTexts, Samples, StepName } from '../entry/src/main/ets/app/guide';
import { IT, IT_SAMPLES } from './it';
import { NL, NL_SAMPLES } from './nl';
import { PT, PT_SAMPLES } from './pt';
import { Recorder } from './recorder';

const TEXTS: Record<InterfaceLanguage, [GuideTexts, Samples]> = {
  en: [EN, EN_SAMPLES], de: [DE, DE_SAMPLES], nl: [NL, NL_SAMPLES], fr: [FR, FR_SAMPLES], it: [IT, IT_SAMPLES], es: [ES, ES_SAMPLES], pt: [PT, PT_SAMPLES],
};
const FLICK = 2.5;
const PAUSE = 900;
const END = 1800;
/** Long enough for two more words. */
const SWEEP = 650;

interface Script {
  /** What the field has at the start. */
  before: (samples: Samples) => string;
  play: (recorder: Recorder, samples: Samples) => void;
}

const SCRIPTS: Record<StepName, Script> = {
  correct: {
    before: () => '',
    play: (recorder, { typed }) => {
      for (const word of typed) {
        recorder.type(word);
        recorder.swipe('d', FLICK, 0, 0);
        recorder.wait(PAUSE);
      }
    },
  },
  others: {
    before: ({ written }) => `${written[0]} `,
    play: (recorder, { typed }) => {
      recorder.type(typed[1]);
      recorder.swipe('d', FLICK, 0, 0);
      recorder.wait(PAUSE);
      for (let i = 0; i < 2; i++) {
        recorder.swipe('g', 0, 1.4, 0);
        recorder.wait(PAUSE);
      }
    },
  },
  back: {
    before: ({ greeting }) => `${greeting} `,
    play: (recorder, { name }) => {
      recorder.type(name);
      recorder.swipe('d', FLICK, 0, 0);
      recorder.wait(PAUSE);
      recorder.swipe('g', 0, -1.4, 0);
      // The bar first says what the swipe did, and then shows the word.
      recorder.wait(PAUSE + 700);
      recorder.tapWord();
    },
  },
  delete: {
    before: ({ written: [first, second] }) => `${first} ${second} ${first} ${second} `,
    play: (recorder) => {
      recorder.swipe('k', -FLICK, 0, 0);
      recorder.wait(PAUSE);
      recorder.swipe('k', -FLICK, 0, SWEEP);
    },
  },
  emoji: {
    before: ({ written }) => `${written[0]} `,
    play: (recorder) => {
      recorder.swipe('back', -FLICK, 0, 0);
      recorder.wait(PAUSE);
      recorder.pick(8);
    },
  },
  settings: {
    before: ({ written }) => `${written[0]} `,
    play: (recorder) => {
      recorder.hold('layer', 500);
      recorder.wait(PAUSE);
    },
  },
};

const REPOSITORY = 'https://github.com/Yunaik/flicky-keyboard';

function record(engine: NativeEngine, language: InterfaceLanguage, step: StepName): Demo {
  const [, samples] = TEXTS[language];
  const recorder = new Recorder(engine, language, SCRIPTS[step].before(samples));
  try {
    recorder.wait(PAUSE);
    SCRIPTS[step].play(recorder, samples);
    recorder.wait(END);
    return recorder.demo();
  } finally {
    recorder.close();
  }
}

export function guideOf(engine: NativeEngine, language: InterfaceLanguage): Guide {
  const [texts, samples] = TEXTS[language];
  const recorder = new Recorder(engine, language, samples.greeting);
  const { layout, faces } = recorder.view;
  recorder.close();
  const keys = layout.keys.map(({ kind, x, y, w }, at) => ({ label: kind === 'space' ? LANGUAGES[language].name : faces[at].label, icon: faces[at].icon, kind, x, y, w }));
  const tour = (Object.keys(SCRIPTS) as StepName[]).map((id) => ({ id, ...texts.steps[id], demo: record(engine, language, id) }));
  return { repository: REPOSITORY, texts, columns: layout.columns, rows: layout.rows, keys, tour };
}
