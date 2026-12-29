export interface PanelRow {
  title: string;
  value: string;
}

/** A page over the keys: rows with their values, or emoji in 8 columns and 3 rows. */
export interface Panel {
  title: string;
  rows: PanelRow[];
  emoji: string[];
}

/** What is visible from this time on. */
export interface Frame {
  /** Milliseconds since the start. */
  at: number;
  text: string;
  /** The place of the finger in columns and rows of the board, or -1; between two frames with a finger it slides. */
  x: number;
  y: number;
  words: string[];
  /** The index of the chosen word, or -1. */
  chosen: number;
  /** The index of the word under the finger, or -1. */
  touched: number;
  notice: string;
  isUpper: boolean;
  panel: Panel | null;
}

export interface Demo {
  milliseconds: number;
  frames: Frame[];
}

export type StepName = 'correct' | 'others' | 'back' | 'delete' | 'emoji' | 'settings';

export interface Line {
  title: string;
  body: string;
}

/** A gesture with the sign that stands before it. */
export interface GestureLine extends Line {
  sign: string;
}

export interface GestureGroup {
  title: string;
  lines: GestureLine[];
}

/** Choosing the keyboard and opening its settings on HarmonyOS; {} stands for the name of a keyboard. */
export interface HarmonyTexts {
  keyboards: string;
  inUse: string;
  isOff: string;
  isOffHint: string;
  openSettings: string;
  notRead: string;
  lookFor: string;
  notChanged: string;
  chooseDefault: string;
  asksAgain: string;
  settings: string;
  settingsButton: string;
  settingsHint: string;
  chooseFirst: string;
  settingsField: string;
}

/** The rows that lead to the repository. */
export interface FeedbackTexts {
  title: string;
  send: Line;
  star: Line;
}

/** What the app around the keyboard says in one language. */
export interface GuideTexts {
  tagline: string;
  watchTour: string;
  skip: string;
  next: string;
  start: string;
  /** For screen readers, before a demonstration. */
  demo: string;
  steps: Record<StepName, Line>;
  setUp: string;
  isOn: string;
  isOnHint: string;
  iphone: { steps: string[]; button: string; access: string };
  harmony: HarmonyTexts;
  feedback: FeedbackTexts;
  tryIt: string;
  tryHint: string;
  passwordHint: string;
  gestures: GestureGroup[];
  privacy: string;
  licence: string;
  showLicences: string;
}

/** The words that the demonstrations write. */
export interface Samples {
  /** Two words as they are typed roughly, and what they become. */
  typed: [string, string];
  written: [string, string];
  /** Before a name that the dictionary does not know. */
  greeting: string;
  name: string;
}

export interface TourStep extends Line {
  id: StepName;
  demo: Demo;
}

/** The keys behind every demonstration. */
export interface DemoKey {
  label: string;
  /** The name of the drawing in resources/base/media, or nothing for a label. */
  icon: string;
  kind: string;
  x: number;
  y: number;
  w: number;
}

/** All that the app shows for one language. */
export interface Guide {
  /** The address of the source code, where users star the project and report problems. */
  repository: string;
  texts: GuideTexts;
  columns: number;
  rows: number;
  keys: DemoKey[];
  tour: TourStep[];
}

/** A new issue with the form of .github/ISSUE_TEMPLATE/feedback.yml; the user sees the version and the system before sending. */
export function feedbackLink(repository: string, version: string, system: string): string {
  return `${repository}/issues/new?template=feedback.yml&about=${encodeURIComponent(`Flicky ${version}, ${system}`)}`;
}

/** What a demonstration shows at one time. */
export interface Moment {
  frame: Frame;
  /** The place of the finger, or -1. */
  x: number;
  y: number;
}

/** The demonstration repeats without end. */
export function momentAt(demo: Demo, milliseconds: number): Moment {
  const time = milliseconds % demo.milliseconds;
  const later = demo.frames.findIndex(({ at }) => at > time);
  const index = (later === -1 ? demo.frames.length : later) - 1;
  const frame = demo.frames[index];
  const next = later === -1 ? frame : demo.frames[later];
  if (next === frame || frame.x === -1 || next.x === -1) return { frame, x: frame.x, y: frame.y };
  const part = (time - frame.at) / (next.at - frame.at);
  return { frame, x: frame.x + (next.x - frame.x) * part, y: frame.y + (next.y - frame.y) * part };
}
