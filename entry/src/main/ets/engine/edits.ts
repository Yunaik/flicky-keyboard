/** How long an edit waits for the answer to the one before it. */
const PATIENCE = 250;

type Result = 'done' | 'failed' | 'late';
export type Step<Client> = (client: Client) => Promise<void> | Promise<boolean>;

/** The app that the keyboard writes to, from one opening of the keyboard to the next. */
interface Target<Client> {
  client: Client;
  isReadable: boolean;
  isAnswering: boolean;
}

/** Sends edits to an app one after another, without blocking the keyboard. */
export class EditQueue<Client> {
  private target: Target<Client> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private calls = 0;
  private readonly report: (error: Error) => void;
  private readonly schedule: (callback: () => void, milliseconds: number) => () => void;

  constructor(report: (error: Error) => void, schedule: (callback: () => void, milliseconds: number) => () => void) {
    this.report = report;
    this.schedule = schedule;
  }

  /**
   * HarmonyOS gives an empty name for Android apps, and no name at all before API 14. Android apps never answer a
   * question about their text, and HarmonyOS then answers no later call either.
   */
  attach(client: Client, appName: string | undefined): void {
    this.target = { client, isReadable: appName !== '', isAnswering: true };
  }

  detach(): void {
    this.target = null;
  }

  canRead(): boolean {
    return this.target !== null && this.target.isReadable;
  }

  /** Sends the steps of one edit; the app refusing a step stops the rest, so that no text is written twice. */
  send(steps: Step<Client>[]): void {
    const target = this.target;
    if (target === null) return;
    this.calls++;
    this.queue = this.queue
      .then(async () => {
        for (const step of steps) if (await this.resultOf(step(target.client), target) === 'failed') return;
      })
      .catch((error: Error) => this.report(error));
  }

  /** Asks for text after all edits sent so far, and drops the answer when a newer call exists. */
  read(ask: (client: Client) => Promise<string>, use: (text: string) => void): void {
    const target = this.target;
    if (target === null || !target.isReadable) return;
    const call = ++this.calls;
    const isCurrent = (): boolean => call === this.calls && target === this.target;
    this.queue
      .then(async () => {
        if (!isCurrent()) return;
        const text = await ask(target.client);
        if (isCurrent()) use(text);
      })
      .catch((error: Error) => this.report(error));
  }

  private async resultOf(answer: Promise<void> | Promise<boolean>, target: Target<Client>): Promise<Result> {
    const settled = this.settled(answer);
    const result = await (target.isAnswering ? Promise.race([settled, this.late()]) : 'late');
    target.isAnswering = result !== 'late';
    return result;
  }

  /** The step itself has left by then and keeps its place before the next one. */
  private late(): Promise<Result> {
    return new Promise<Result>((resolve) => { this.schedule(() => resolve('late'), PATIENCE); });
  }

  /** Reports a failure also when nobody waits any more: HarmonyOS rejects unanswered edits when the field closes. */
  private async settled(answer: Promise<void> | Promise<boolean>): Promise<Result> {
    try {
      await answer;
      return 'done';
    } catch (error) {
      this.report(error as Error);
      return 'failed';
    }
  }
}
