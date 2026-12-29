import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { EditQueue } from '../entry/src/main/ets/engine/edits';

interface App { text: string; read: () => Promise<string> }

const appOf = (read: (app: App) => Promise<string>): App => {
  const app: App = { text: '', read: () => read(app) };
  return app;
};
const APP = 'com.example.notes';
/** What HarmonyOS gives for an Android app. */
const ANDROID = '';
const failures: string[] = [];
const later = (callback: () => void, milliseconds: number): (() => void) => {
  const timer = setTimeout(callback, milliseconds);
  return () => clearTimeout(timer);
};
const queueFor = (app: App): EditQueue<App> => {
  failures.length = 0;
  const queue = new EditQueue<App>((error) => failures.push(error.message), later);
  queue.attach(app, APP);
  return queue;
};
const write = (queue: EditQueue<App>, text: string, milliseconds: number): void =>
  queue.send([async (app) => {
    await wait(milliseconds);
    app.text += text;
  }]);
/** Waits until everything sent so far has arrived. */
const arrived = <Client>(queue: EditQueue<Client>): Promise<void> => new Promise((resolve) => queue.send([async () => resolve()]));
const readInto = (queue: EditQueue<App>, seen: string[]): void => queue.read((app) => app.read(), (text) => seen.push(text));

test('letters reach an app that never answers a question about its text', async () => {
  let questions = 0;
  const app = appOf(() => {
    questions++;
    return new Promise(() => {});
  });
  const queue = queueFor(app);
  for (const letter of 'hi') {
    readInto(queue, []);
    await wait(5);
    write(queue, letter, 0);
  }
  await wait(20);
  assert.equal(questions, 2);
  assert.equal(app.text, 'hi');
});

test('a question that is outdated before it leaves is not asked', async () => {
  let questions = 0;
  const app = appOf(async () => {
    questions++;
    return '';
  });
  const queue = queueFor(app);
  readInto(queue, []);
  write(queue, 'a', 0);
  await wait(20);
  assert.equal(questions, 0);
});

test('edits arrive in order, also when an earlier one takes longer', async () => {
  const app = appOf(async ({ text }) => text);
  const queue = queueFor(app);
  write(queue, 'a', 10);
  write(queue, 'b', 0);
  await arrived(queue);
  assert.equal(app.text, 'ab');
});

test('a read sees all edits sent before it', async () => {
  const app = appOf(async ({ text }) => text);
  const queue = queueFor(app);
  const seen: string[] = [];
  write(queue, 'a', 10);
  readInto(queue, seen);
  await wait(30);
  assert.deepEqual(seen, ['a']);
});

test('an answer is dropped when a newer edit exists, before or after the question left', async () => {
  const app = appOf(async ({ text }) => {
    await wait(15);
    return text;
  });
  const queue = queueFor(app);
  const seen: string[] = [];
  readInto(queue, seen);
  write(queue, 'a', 0);
  await wait(30);
  readInto(queue, seen);
  await wait(5);
  write(queue, 'b', 0);
  await wait(30);
  assert.deepEqual(seen, []);
  readInto(queue, seen);
  await wait(30);
  assert.deepEqual(seen, ['ab']);
});

test('an answer from an app that the keyboard left is dropped, and nothing is sent without an app', async () => {
  const app = appOf(async () => {
    await wait(10);
    return 'old';
  });
  const queue = queueFor(app);
  const seen: string[] = [];
  readInto(queue, seen);
  await wait(0);
  queue.detach();
  write(queue, 'x', 0);
  await wait(25);
  assert.deepEqual([seen, app.text], [[], '']);
});

test('a failed edit or read is reported and the next edit still arrives', async () => {
  const app = appOf(async () => { throw new Error('no text'); });
  const queue = queueFor(app);
  queue.send([async () => { throw new Error('no edit'); }]);
  readInto(queue, []);
  await wait(5);
  write(queue, 'a', 0);
  await arrived(queue);
  assert.equal(app.text, 'a');
  assert.deepEqual(failures.sort(), ['no edit', 'no text']);
});

for (const [name, questions] of [[ANDROID, 0], [APP, 1], [undefined, 1]] as const) test(`an app with the name ${JSON.stringify(name)} is asked ${questions} times, also after the keyboard came back`, async () => {
  for (const isBack of [false, true]) {
    let asked = 0;
    const app = appOf(async () => { asked++; return ''; });
    const queue = queueFor(appOf(async () => ''));
    if (isBack) queue.detach();
    queue.attach(app, name);
    readInto(queue, []);
    await wait(5);
    assert.deepEqual([asked, queue.canRead()], [questions, questions > 0]);
  }
});

test('a text whose old word could not be deleted is not written', async () => {
  const app = appOf(async ({ text }) => text);
  const queue = queueFor(app);
  write(queue, 'hwllo', 0);
  queue.send([async () => { throw new Error('no delete'); }, async () => { app.text += 'hello '; }]);
  write(queue, '!', 0);
  await arrived(queue);
  assert.deepEqual([app.text, failures], ['hwllo!', ['no delete']]);
});

/** Claude on HarmonyOS: takes edits, but answers no question and then no later call either. */
class SilentApp {
  text = '';
  questions = 0;

  async insert(letter: string): Promise<void> {
    this.text += letter;
    if (this.questions > 0) await new Promise(() => {});
  }

  ask(): Promise<string> {
    this.questions++;
    return new Promise(() => {});
  }
}

for (const name of [ANDROID, APP]) test(`every letter reaches an app that never answers, ${name === APP ? 'also after it was asked' : 'and it is not asked'}`, async () => {
  const app = new SilentApp();
  const queue = new EditQueue<SilentApp>(() => {}, later);
  queue.attach(app, name);
  queue.read((client) => client.ask(), () => {});
  await wait(5);
  for (const letter of 'hello') queue.send([(client) => client.insert(letter)]);
  await wait(name === APP ? 400 : 20);
  assert.deepEqual([app.text, app.questions], ['hello', name === APP ? 1 : 0]);
});

test('a slow app keeps the order of its edits and the next app is waited for again', async () => {
  const app = new SilentApp();
  app.questions = 1;
  const queue = new EditQueue<SilentApp | App>(() => {}, later);
  queue.attach(app, ANDROID);
  queue.send([() => app.insert('x'), () => app.insert('a')]);
  await wait(300);
  const next = appOf(async ({ text }) => text);
  assert.equal(app.text, 'xa');
  queue.attach(next, APP);
  queue.send([async () => { await wait(30); next.text += 'b'; }]);
  queue.send([async () => { next.text += 'c'; }]);
  await arrived(queue);
  assert.equal(next.text, 'bc');
});

test('edits that an app rejects long after it stopped answering are reported and stop nothing', async () => {
  const rejects: ((error: Error) => void)[] = [];
  const queue = new EditQueue<string>((error) => failures.push(error.message), later);
  failures.length = 0;
  queue.attach('app', ANDROID);
  for (let i = 0; i < 3; i++) queue.send([() => new Promise((_resolve, reject) => { rejects.push(reject); })]);
  await wait(300);
  assert.equal(rejects.length, 3);
  rejects.forEach((reject, i) => reject(new Error(`closed ${i}`)));
  await wait(5);
  assert.deepEqual(failures, ['closed 0', 'closed 1', 'closed 2']);
});

test('an app that fails an edit is still waited for', async () => {
  const app = appOf(async ({ text }) => text);
  const queue = queueFor(app);
  queue.send([async () => { throw new Error('no edit'); }]);
  write(queue, 'a', 20);
  write(queue, 'b', 0);
  await arrived(queue);
  assert.equal(app.text, 'ab');
});

test('edits left over from an app that never answers cost the next app one wait at most', async () => {
  const app = new SilentApp();
  app.questions = 1;
  let waits = 0;
  const queue = new EditQueue<SilentApp | App>(() => {}, (callback) => {
    waits++;
    setImmediate(callback);
    return () => {};
  });
  queue.attach(app, ANDROID);
  for (const letter of 'hello') queue.send([() => app.insert(letter)]);
  const next = appOf(async ({ text }) => text);
  queue.attach(next, APP);
  await arrived(queue);
  assert.deepEqual([app.text, waits], ['hello', 2]);
});

test('an old word that the last app refuses to delete is not written again after the keyboard moved on', async () => {
  const app = appOf(async ({ text }) => text);
  const queue = queueFor(app);
  queue.send([async () => { throw new Error('no delete'); }, async () => { app.text += 'hello '; }]);
  queue.attach(appOf(async () => ''), APP);
  await arrived(queue);
  assert.equal(app.text, '');
});
