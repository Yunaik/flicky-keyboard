import type { Point } from './layout';

export type Direction = 'left' | 'right' | 'up' | 'down';

export type Gesture =
  | { type: 'press'; at: Point }
  /** The finger moves towards a swipe; share is how much of the way it went. */
  | { type: 'lean'; at: Point; direction: Direction; share: number }
  | { type: 'tap'; at: Point }
  | { type: 'swipe'; at: Point; direction: Direction }
  | { type: 'twoFingers'; at: Point; direction: Direction }
  | { type: 'hold'; at: Point }
  /** A swipe up that stays down. */
  | { type: 'raise'; at: Point }
  | { type: 'drag'; at: Point; steps: number }
  /** A swipe to the left that goes on or stays down; negative steps go back. */
  | { type: 'sweep'; at: Point; steps: number }
  | { type: 'release'; at: Point };

/** Runs a callback later and returns a function that cancels it. */
export type Schedule = (callback: () => void, milliseconds: number) => () => void;

/** leaning: swiped while a second finger may still do the same; rising: swiped up, may become a raise;
 * sweeping: swiped to the left and still down. */
type State = 'waiting' | 'leaning' | 'rising' | 'holding' | 'sweeping' | 'finished';

interface Finger {
  start: Point;
  pressedAt: number;
  state: State;
  direction: Direction;
  steps: number;
  /** How many LEAN_STEPS of a swipe were reported. */
  leant: number;
  /** Where the finger is, from left to right. */
  x: number;
  /** Where a sweep took its last step, from left to right. */
  sweptTo: number;
  /** The farthest a sweep went to the left, until it turns back. */
  leftmost: number;
  isBack: boolean;
  /** True once a swipe to the left was down long enough to delete further words. */
  isRepeating: boolean;
  /** Milliseconds until a sweep that stays down takes its next step. */
  pause: number;
  cancelTimer: () => void;
}

const PAIR_MILLISECONDS = 70;
/** A swipe is reported in this many steps while it grows. */
const LEAN_STEPS = 7;
/** Fewer steps can be the slide of a tap, so they have no share. */
const FIRST_LEAN = 4;
const DRAG_STEP = 9;
/** How far a swipe to the left goes on for each further step, in vp. */
const SWEEP_STEP = 80;
/** Each pause of a sweep that stays down is this part of the one before. */
const PAUSE_CHANGE = 0.9;
/** A swipe to the left goes on only after this many hold times, so that a quick one of any length is a single step. */
const SWEEP_WAIT = 2;
/** How far back a finger moves before a sweep stops deleting, in vp; a resting finger moves less. */
const SWEEP_TURN = 8;

/** How far a finger must move for a swipe, in vp, and how long it must stay for a hold. */
export interface Feel {
  swipeDistance: number;
  holdMilliseconds: number;
  /** Milliseconds between the words of a sweep that stays down, at first and at its fastest. */
  firstPause: number;
  shortestPause: number;
}

export const NORMAL_FEEL: Feel = { swipeDistance: 28, holdMilliseconds: 320, firstPause: 340, shortestPause: 140 };

function directionOf(dx: number, dy: number): Direction {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** Recognises gestures from raw touches in vp. Every gesture reports the point where its finger went down. */
export class GestureReader {
  private readonly fingers = new Map<number, Finger>();
  private readonly schedule: Schedule;
  private readonly emit: (gesture: Gesture) => void;
  private readonly canRaise: (at: Point) => boolean;
  private feel: Feel = NORMAL_FEEL;

  /** canRaise names the places where a swipe up waits for the release, because holding it means something else. */
  constructor(schedule: Schedule, canRaise: (at: Point) => boolean, emit: (gesture: Gesture) => void) {
    this.schedule = schedule;
    this.canRaise = canRaise;
    this.emit = emit;
  }

  setFeel(feel: Feel): void {
    this.feel = feel;
  }

  down(id: number, start: Point, time: number): void {
    const open = this.openFingers();
    this.stopSweeps();
    const mayPair = open.length === 1 && time - open[0].pressedAt < PAIR_MILLISECONDS;
    if (!mayPair) this.completeOpen();
    const finger: Finger = { start, pressedAt: time, state: 'waiting', direction: 'up', steps: 0, leant: 0, x: start.x, sweptTo: start.x, leftmost: start.x, isBack: false, isRepeating: false, pause: this.feel.firstPause, cancelTimer: () => {} };
    this.fingers.set(id, finger);
    this.emit({ type: 'press', at: start });
    this.startTimer(finger, 'hold');
  }

  move(id: number, point: Point): void {
    const finger = this.fingers.get(id);
    if (finger === undefined) return;
    const dx = point.x - finger.start.x;
    const dy = point.y - finger.start.y;
    finger.x = point.x;
    if (finger.state === 'holding') this.drag(finger, Math.trunc(dx / DRAG_STEP));
    if (finger.state === 'sweeping') this.sweep(finger);
    if (finger.state !== 'waiting') return;
    this.lean(finger, dx, dy);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.feel.swipeDistance) return;
    finger.direction = directionOf(dx, dy);
    const partner = this.openFingers().find((other) => other !== finger);
    if (partner === undefined) this.swipe(finger);
    else this.swipeBeside(finger, partner);
  }

  /** With a second finger the first one may mean something else. */
  private lean(finger: Finger, dx: number, dy: number): void {
    const leant = Math.min(LEAN_STEPS, Math.floor((LEAN_STEPS * Math.max(Math.abs(dx), Math.abs(dy))) / this.feel.swipeDistance));
    const direction = directionOf(dx, dy);
    if ((leant === finger.leant && direction === finger.direction) || this.openFingers().length > 1) return;
    [finger.leant, finger.direction] = [leant, direction];
    this.emit({ type: 'lean', at: finger.start, direction, share: leant < FIRST_LEAN ? 0 : leant / LEAN_STEPS });
  }

  up(id: number): void {
    const finger = this.fingers.get(id);
    if (finger === undefined) return;
    this.completeInOrder(finger);
    this.fingers.delete(id);
    this.emit({ type: 'release', at: finger.start });
  }

  cancel(): void {
    for (const finger of this.fingers.values()) {
      this.finish(finger);
      this.emit({ type: 'release', at: finger.start });
    }
    this.fingers.clear();
  }

  /** True while a finger that deleted a word is still down and may delete more. */
  isSweeping(): boolean {
    return [...this.fingers.values()].some(({ state }) => state === 'sweeping');
  }

  /** Lets the fingers that are still down take effect, before something that was touched after them. */
  completeOpen(): void {
    this.stopSweeps();
    this.openFingers().forEach((finger) => this.complete(finger));
  }

  private openFingers(): Finger[] {
    return [...this.fingers.values()].filter((finger) => ['waiting', 'leaning', 'rising'].includes(finger.state));
  }

  private startTimer(finger: Finger, type: 'hold' | 'raise'): void {
    finger.cancelTimer = this.schedule(() => {
      this.openFingers().filter((other) => other !== finger).forEach((other) => this.complete(other));
      if (!this.isDown(finger)) return;
      finger.state = type === 'hold' ? 'holding' : 'finished';
      this.emit({ type, at: finger.start });
    }, this.feel.holdMilliseconds);
  }

  private swipe(finger: Finger): void {
    if (finger.direction === 'up' && this.canRaise(finger.start)) {
      finger.cancelTimer();
      finger.state = 'rising';
      this.startTimer(finger, 'raise');
      return;
    }
    this.finish(finger);
    this.emit({ type: 'swipe', at: finger.start, direction: finger.direction });
    if (finger.direction !== 'left' || !this.isDown(finger)) return;
    finger.state = 'sweeping';
    finger.leftmost = finger.x;
    this.keepSweeping(finger, SWEEP_WAIT * this.feel.holdMilliseconds);
  }

  private turnSweep(finger: Finger): void {
    if (finger.isBack && finger.x < finger.leftmost) {
      finger.isBack = false;
      finger.pause = this.feel.firstPause;
      this.keepSweeping(finger, SWEEP_WAIT * this.feel.holdMilliseconds);
    }
    finger.leftmost = Math.min(finger.leftmost, finger.x);
    if (finger.isBack || finger.x < finger.leftmost + SWEEP_TURN) return;
    finger.isBack = true;
    finger.sweptTo = finger.leftmost;
    finger.cancelTimer();
  }

  private sweep(finger: Finger): void {
    this.turnSweep(finger);
    const steps = Math.trunc((finger.sweptTo - finger.x) / SWEEP_STEP);
    if (steps === 0 || (steps > 0 && !finger.isRepeating)) return;
    finger.sweptTo -= steps * SWEEP_STEP;
    finger.cancelTimer();
    this.emit({ type: 'sweep', at: finger.start, steps });
    if (steps < 0 || !this.isDown(finger)) return;
    finger.isBack = false;
    finger.leftmost = finger.x;
    this.sweepOnAfterPause(finger);
  }

  private sweepOnAfterPause(finger: Finger): void {
    this.keepSweeping(finger, finger.pause);
    finger.pause = Math.max(this.feel.shortestPause, Math.round(finger.pause * PAUSE_CHANGE));
  }

  private keepSweeping(finger: Finger, wait: number): void {
    finger.cancelTimer = this.schedule(() => {
      finger.isRepeating = true;
      finger.sweptTo = finger.x;
      this.emit({ type: 'sweep', at: finger.start, steps: 1 });
      if (this.isDown(finger)) this.sweepOnAfterPause(finger);
    }, wait);
  }

  /** False once an answer to an event has cancelled the finger. */
  private isDown(finger: Finger): boolean {
    return [...this.fingers.values()].includes(finger);
  }

  private stopSweeps(): void {
    this.fingers.forEach((finger) => { if (finger.state === 'sweeping') this.finish(finger); });
  }

  private swipeBeside(finger: Finger, partner: Finger): void {
    const direction = finger.direction;
    if (partner.state === 'leaning' && partner.direction === direction) {
      this.finish(partner);
      this.finish(finger);
      this.emit({ type: 'twoFingers', at: finger.start, direction });
      return;
    }
    finger.cancelTimer();
    finger.state = 'leaning';
  }

  /** Fast typists press the next key before releasing the last one, so earlier fingers complete first. */
  private completeInOrder(finger: Finger): void {
    // The map keeps the order in which fingers went down; two of them can have the same time.
    const inOrder = [...this.fingers.values()];
    const earlier = inOrder.slice(0, inOrder.indexOf(finger));
    this.openFingers().filter((other) => earlier.includes(other)).forEach((other) => this.complete(other));
    this.complete(finger);
  }

  private complete(finger: Finger): void {
    const { state, start, direction } = finger;
    this.finish(finger);
    if (state === 'waiting') this.emit({ type: 'tap', at: start });
    if (state === 'leaning' || state === 'rising') this.emit({ type: 'swipe', at: start, direction });
  }

  private finish(finger: Finger): void {
    finger.cancelTimer();
    finger.state = 'finished';
  }

  private drag(finger: Finger, steps: number): void {
    if (steps === finger.steps) return;
    this.emit({ type: 'drag', at: finger.start, steps: steps - finger.steps });
    finger.steps = steps;
  }
}
