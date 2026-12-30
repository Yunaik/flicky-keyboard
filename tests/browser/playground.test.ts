import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import type { Playground } from '../playground';
import { startPlayground } from '../playground';
import type { BrowserTab } from './chrome';
import { Chrome } from './chrome';

let playground: Playground | undefined;
let chrome: Chrome | undefined;
let phone: BrowserTab;
before(async () => {
  playground = await startPlayground();
  chrome = await Chrome.start();
});
// Either one is missing when it did not start; the other must still stop, or the run never ends.
after(() => Promise.all([chrome?.stop(), playground?.stop()]));
beforeEach(async () => {
  assert.ok(chrome && playground);
  phone = await chrome.phone(playground.address);
});
afterEach(() => phone?.close());

const isHidden = (): Promise<boolean> => phone.evaluate("document.querySelector('#keyboard').offsetParent === null");
const storage = (): Promise<string> => phone.evaluate('JSON.stringify(localStorage)');

async function chooseField(kind: string): Promise<void> {
  await phone.evaluate(`(() => {
    const choice = document.querySelector('#kind');
    choice.value = '${kind}';
    choice.dispatchEvent(new Event('change'));
  })()`);
}

/** Fills the field and selects from start to end. */
async function write(text: string, start: number, end: number): Promise<void> {
  await phone.evaluate(`(() => {
    const field = document.querySelector('#text');
    field.value = ${JSON.stringify(text)};
    field.setSelectionRange(${start}, ${end});
  })()`);
}

/** Gives the page a picture as its file dialog does; blob is a script that makes it. */
async function pick(blob: string): Promise<void> {
  await phone.evaluate(`${blob}.then((blob) => {
    const chosen = new DataTransfer();
    chosen.items.add(new File([blob], 'photo.png', { type: 'image/png' }));
    const picture = document.querySelector('#picture');
    picture.files = chosen.files;
    picture.dispatchEvent(new Event('change'));
  })`);
}

/** Width, height and the brightness of the first corner of the photo behind the keys. */
async function photoSeen(): Promise<[number, number, number]> {
  await phone.until("document.querySelector('#keyboard').style.background.includes('data:image/')");
  return phone.evaluate(`(async () => {
    const photo = new Image();
    [, photo.src] = document.querySelector('#keyboard').style.background.match(/url\\("(.*?)"\\)/);
    await photo.decode();
    const canvas = new OffscreenCanvas(1, 1).getContext('2d');
    canvas.drawImage(photo, 0, 0);
    return [photo.width, photo.height, canvas.getImageData(0, 0, 1, 1).data[0]];
  })()`);
}

test('touches write corrected text into the page', async () => {
  await phone.tap(...'hwllo');
  assert.equal(await phone.text(), 'Hwllo');
  await phone.swipe('g', [40, 0]);
  await phone.tap(...'wrold', 'space');
  assert.equal(await phone.text(), 'Hello world ');
  await phone.swipe('g', [-40, 0]);
  assert.equal(await phone.text(), 'Hello ');
});

test('the bar shows the swipe of each word, and the word of the last swipe is marked', async () => {
  const shows = (start: string): Promise<void> => phone.until(`[...document.querySelector('#strip').children].map(({ textContent }) => textContent).join(' | ').startsWith('${start}')`);
  await shows('Type roughly, swipe right →');
  await phone.tap(...'hwllo');
  await shows('↑ Hwllo | Hello →');
  await phone.swipe('g', [40, 0]);
  await phone.swipe('g', [0, -40]);
  await phone.until("document.querySelector('#strip .chosen')?.textContent === 'Hwllo'");
});

test('a long word gets smaller letters until it fits, and short words keep theirs', async () => {
  const sizes = (): Promise<number[]> => phone.evaluate("[...document.querySelectorAll('#strip span')].map((word) => parseFloat(word.style.fontSize))");
  await phone.tap(...'hwllo', 'space');
  assert.deepEqual(new Set(await sizes()), new Set([16]));
  await phone.resize(200, 780);
  await phone.tap(...'internationalizatoin');
  await phone.until("document.querySelector('#strip').textContent.includes('nternationalizatoin')");
  assert.equal(Math.min(...await sizes()), 10);
});

test('a long word keeps the size of its letters when its shape appears', async () => {
  const size = (): Promise<string> => phone.evaluate("document.querySelector('#strip .chosen').style.fontSize");
  await phone.resize(320, 780);
  await phone.tap(...'definately');
  await phone.until("document.querySelector('#strip .chosen')?.textContent === 'Definitely →'");
  const before = await size();
  assert.ok(parseFloat(before) < 16, before);
  await phone.lean('g', [18, 0], async () => {
    await phone.until("document.querySelector('#strip span[style*=gradient]') !== null");
    assert.equal(await size(), before);
  });
});

test('the tools in the bar have pictures, and words have none', async () => {
  const seen = (): Promise<string> => phone.evaluate("[...document.querySelector('#strip').children].map((place) => `${place.textContent}: ${place.querySelectorAll('.icon').length}`).join(', ')");
  await phone.loadWith(JSON.stringify({ hasChosenLanguage: true, hasSwiped: true }));
  assert.equal(await seen(), 'Emoji: 1, Undo: 1, Paste: 1, Settings: 1');
  await phone.tap(...'hwllo');
  await phone.until("document.querySelector('#strip .chosen')?.textContent === 'Hello →'");
  assert.match(await seen(), /^↑ Hwllo: 0, Hello →: 0/);
});

/** The words of the bar with the part that is filled, or an empty text without a shape. */
const fills = (): Promise<string[]> => phone.evaluate("[...document.querySelectorAll('#strip span')].map((word) => `${word.textContent} ${/[\\d.]+%/.exec(getComputedStyle(word).backgroundImage) ?? ''}`)");

test('a word has a shape only while a swipe goes to it, and a finger to the left changes nothing', async () => {
  await phone.tap(...'hwllo');
  await phone.until("document.querySelector('#strip .chosen')?.textContent === 'Hello →'");
  const quiet = await fills();
  assert.ok(quiet.every((word) => word.endsWith(' ')), quiet.join(', '));
  await phone.lean('g', [18, 0], async () => {
    await phone.until("document.querySelector('#strip span[style*=gradient]')?.textContent === 'Hello →'");
    assert.match((await fills())[1], /^Hello → 57\.\d+%$/);
  });
  await phone.lean('g', [-18, 0], async () => assert.deepEqual(await fills(), quiet));
  assert.equal(await phone.text(), 'Hwllo');
});

test('the page of settings stands above the keys, covers them on a low screen and starts each tab at its top', async () => {
  const above = (): Promise<boolean> => phone.evaluate("(({ bottom }, keys) => !keys.hidden && bottom <= keys.getBoundingClientRect().top)(document.querySelector('#panel').getBoundingClientRect(), document.querySelector('#keys'))");
  await phone.hold('layer');
  await phone.until("document.querySelector('.chip[aria-pressed=true]')?.textContent === 'Look'");
  assert.equal(await above(), true);
  assert.equal(await phone.evaluate("document.querySelector('#panel header b')"), null);
  await phone.evaluate("document.querySelector('#panel .scroll').scrollTop = 200");
  await phone.choose('Darker middle row');
  await phone.until(`document.querySelector('[data-line="Darker middle row: off"]') !== null`);
  assert.ok(await phone.evaluate<number>("document.querySelector('#panel .scroll').scrollTop") > 100);
  await phone.openTab('Statistics');
  await phone.until("document.querySelector('.chip[aria-pressed=true]')?.textContent === 'Statistics'");
  assert.equal(await phone.evaluate("document.querySelector('#panel .scroll').scrollTop"), 0);
  await phone.choose('All statistics');
  await phone.until("document.querySelector('#panel header b')?.textContent === 'Statistics'");
  await phone.press('.done');
  await phone.resize(780, 360);
  await phone.until("document.querySelector('#keys').hidden && !document.querySelector('#panel').hidden");
  // A page that covers the keys takes 58% of a low screen.
  assert.equal(await phone.evaluate("Math.round(document.querySelector('#panel').getBoundingClientRect().height)"), Math.round(0.58 * 360));
});

test('a page reports the row that was tapped, with option 0 for one without options', async () => {
  const reported = await phone.evaluate(`(async () => {
    const [{ Panel }, { themesPage }, { defaultSettings }, { EN }] = await Promise.all(['/playground/panels', '/entry/src/main/ets/engine/page', '/entry/src/main/ets/engine/settings', '/entry/src/main/ets/engine/texts/en'].map((path) => import(path)));
    const calls = [];
    const panel = new Panel(document.createElement('div'), (row, option) => calls.push([row, option]));
    panel.draw({ page: themesPage(defaultSettings(), 1, false, EN), labels: EN.labels, stripHeight: 48, boardHeight: 200, pageHeight: 0 });
    for (const button of ['.theme', '.done', '[data-tab]:nth-child(3)']) panel.place.querySelector(button).click();
    return calls;
  })()`);
  assert.deepEqual(reported, [['theme signalBlue', 0], ['done', 0], ['tab', 2]]);
});

test('the picture of a theme has the colours of its keys, and its letters where it has no keys', async () => {
  const colours = (theme: string): Promise<string[]> => phone.evaluate(`[...document.querySelectorAll('[data-row="${theme}"] .picture > span')].map((row) => [...row.children].map((cap) => {
    const { backgroundColor, backgroundImage } = getComputedStyle(cap);
    return backgroundImage === 'none' ? backgroundColor : 'letter';
  }).join(' '))`);
  await phone.hold('layer');
  await phone.choose('Theme');
  await phone.until(`document.querySelector('[data-row="Teal"][aria-pressed=true]') !== null`);
  const [white, tint, accent] = ['rgb(255, 255, 255)', 'rgb(207, 233, 237)', 'rgb(11, 114, 133)'];
  assert.deepEqual(await colours('Teal'), [Array(10).fill(white).join(' '), Array(9).fill(white).join(' '), [tint, ...Array(7).fill(white), tint].join(' '), [tint, white, accent].join(' ')]);
  assert.deepEqual((await colours('Blue ink'))[3], 'letter letter rgb(10, 79, 176)');
  assert.equal(await phone.evaluate("document.querySelectorAll('.theme[aria-pressed=true]').length"), 1);
});

test('a chosen theme and a taught word are still there after a reload', async () => {
  await phone.tap(...'zorgblat');
  await phone.swipe('g', [0, -40]);
  await phone.tapWord('Zorgblat');
  await phone.hold('layer');
  await phone.choose('Theme');
  await phone.openTab('Classic');
  await phone.choose('Cobalt');
  await phone.press('.done');
  await phone.load();
  await phone.tap(...'zorgblst');
  await phone.swipe('g', [40, 0]);
  assert.equal(await phone.text(), 'Zorgblat ');
  await phone.hold('layer');
  await phone.until(`document.querySelector('[data-line="Theme: Cobalt"]') !== null`);
});

test('the emoji search says what it is for until the first letter', async () => {
  const finder = (): Promise<string> => phone.evaluate("document.querySelector('#finder').textContent");
  await phone.swipe('back', [-40, 0]);
  await phone.until("document.querySelector('#emoji:not([hidden]) .emoji') !== null");
  await phone.tap('search');
  assert.equal(await finder(), '🔍 Search emoji');
  await phone.tap(...'cat');
  assert.equal(await finder(), '🔍 cat');
  await phone.press('#finder');
  await phone.until("document.querySelector('#emoji:not([hidden])') !== null");
});

test('the emoji scroll on from the last used ones through all groups, and the heading follows', async () => {
  const heading = (name: string): Promise<unknown> => phone.until(`document.querySelector('#strip').textContent === ${JSON.stringify(name)}`);
  const scrollTo = (where: string): Promise<unknown> => phone.evaluate(`(() => { const grid = document.querySelector('#emoji'); grid.scrollTop = ${where}; })()`);
  await phone.swipe('back', [-40, 0]);
  await heading('Recently used');
  await scrollTo('grid.children[1].offsetTop');
  await heading('Smileys & People');
  await scrollTo('grid.scrollHeight');
  await heading('Flags');
  await phone.tap('3');
  await heading('Food & Drink');
  assert.equal(await phone.text(), '');
  await phone.tap('layer');
  await phone.swipe('back', [-40, 0]);
  await heading('Recently used');
  assert.equal(await phone.evaluate("document.querySelector('#emoji').scrollTop"), 0);
  await phone.evaluate("document.querySelector('#emoji').scrollTop = 30");
  await heading('Recently used');
  await phone.press('#emoji .emoji');
  assert.equal(await phone.evaluate("document.querySelector('#emoji').scrollTop"), 30);
});

test('a scroll into the middle of a group of emoji stays there when the heading changes', async () => {
  await phone.swipe('back', [-40, 0]);
  const middle = await phone.evaluate<number>("(() => { const grid = document.querySelector('#emoji'); return grid.scrollTop = grid.children[3].offsetTop + 100; })()");
  await phone.until("document.querySelector('#strip').textContent === 'Food & Drink'");
  assert.equal(await phone.evaluate("document.querySelector('#emoji').scrollTop"), middle);
});

test('a jump to a group of emoji ends at its first row on every width', async () => {
  // Two frames after a jump, the groups that came into view have been laid out.
  const missedBy = (group: number): Promise<number> => phone.evaluate(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const grid = document.querySelector('#emoji');
    done(Math.round(grid.children[${group}].getBoundingClientRect().top - grid.getBoundingClientRect().top));
  })))`);
  for (const width of [390, 340, 700]) {
    await phone.resize(width, 780);
    await phone.load();
    await phone.swipe('back', [-40, 0]);
    for (const group of [7, 3, 5, 2, 6]) {
      await phone.tap(`${group}`);
      assert.equal(await missedBy(group), 0, `group ${group} at ${width}`);
    }
  }
});

test('keys with a picture have a name, and letters are text', async () => {
  const seen = (kind: string): Promise<unknown> => phone.evaluate(`(() => {
    const key = document.querySelector('[data-kind=${kind}]');
    return [key.querySelectorAll('.icon').length, key.getAttribute('aria-label'), key.textContent.length > 0].join();
  })()`);
  assert.equal(await seen('back'), '1,Delete,false');
  assert.equal(await seen('letter'), '0,,true');
});

test('the settings have an icon in each row and tiles for the options with pictures', async () => {
  await phone.hold('layer');
  await phone.until("document.querySelector('#panel .pictures') !== null");
  const count = (what: string): Promise<number> => phone.evaluate(`document.querySelectorAll(${JSON.stringify(what)}).length`);
  for (const [tab, pictures] of [['Look', 3], ['Keys', 10], ['Touch', 0], ['Typing', 0], ['Words', 0]] as const) {
    await phone.openTab(tab);
    await phone.until(`document.querySelector('.chip[aria-pressed=true]').dataset.tab === '${tab}'`);
    assert.ok(await count('#panel .row') > 0, tab);
    assert.deepEqual([await count('.tile'), await count('.tile .icon')], [await count('#panel .row'), await count('#panel .row')], tab);
    assert.deepEqual([await count('.pictures .option'), await count('.pictures .option .icon')], [pictures, pictures], tab);
    assert.equal(await count('.options .icon'), 0, tab);
  }
  await phone.openTab('Statistics');
  await phone.until("document.querySelector('.chart') !== null");
  assert.equal(await count('.tile'), 0);
});

test('backspace opens and closes the emoji in one place, and nothing moves', async () => {
  const places = (): Promise<string> => phone.evaluate(`JSON.stringify(['[data-kind=back]', '[data-kind=layer]', '#keyboard'].map((name) => {
    const { x, y, width, height } = document.querySelector(name).getBoundingClientRect();
    return [x, y, width, height];
  }))`);
  await phone.tap(...'hi');
  const before = await places();
  await phone.swipe('back', [-40, 0]);
  await phone.until("document.querySelector('#emoji:not([hidden]) .emoji') !== null");
  assert.equal(await places(), before);
  await phone.swipe('back', [-40, 0]);
  await phone.until("document.querySelector('#emoji[hidden]') !== null");
  assert.equal(await places(), before);
  assert.equal(await phone.text(), 'Hi');
});

test('a password is written as typed and leaves nothing in the storage', async () => {
  await chooseField('password');
  const before = await storage();
  await phone.tap(...'zorgblst', 'space', ...'zorgblst', 'space');
  assert.equal(await phone.text(), 'zorgblst zorgblst ');
  assert.equal(await storage(), before);
});

test('typing continues where the user puts the cursor', async () => {
  await phone.tap(...'good', 'space', ...'day');
  await phone.evaluate("document.querySelector('#text').setSelectionRange(5, 5)");
  await phone.tap(...'hwllo', 'space');
  assert.equal(await phone.text(), 'Good hello day');
});

test('the keyboard hides, comes back with a touch on the text and still types', async () => {
  await phone.swipe('back', [0, 40]);
  assert.equal(await isHidden(), true);
  await phone.touchField();
  assert.equal(await isHidden(), false);
  await phone.tap(...'plan');
  assert.equal(await phone.text(), 'Plan');
});

test('a keyboard that was hidden while the phone turned fits the new screen', async () => {
  await phone.swipe('back', [0, 40]);
  await phone.resize(780, 390);
  // The new board is drawn while it is hidden, and showing it does not measure the screen again.
  await phone.until("Math.max(...[...document.querySelectorAll('.key')].map(({ style }) => parseFloat(style.left) + parseFloat(style.width))) > 700");
  await phone.evaluate("document.querySelector('#text').dispatchEvent(new PointerEvent('pointerdown'))");
  await phone.tap(...'plan');
  assert.equal(await phone.text(), 'Plan');
});

test('the keys for one hand are where the touches land', async () => {
  for (const hand of ['left', 'right']) {
    await phone.loadWith(`{"hand":"${hand}"}`);
    await phone.tap(...'plan');
    assert.equal(await phone.text(), 'Plan', hand);
  }
});

test('sliding the cursor goes over whole characters', async () => {
  await write('Hi 👩‍👧', 8, 8);
  await phone.slideCursor('g', -10);
  await phone.tap('a');
  assert.equal(await phone.text(), 'Hi a👩‍👧');
});

test('statistics are still there after a reload', async () => {
  await phone.tap(...'plan', 'space');
  await phone.load();
  await phone.hold('layer');
  await phone.openTab('Statistics');
  await phone.until(`document.querySelector('[data-line="Today: 1"]') !== null`);
});

test('a tab that changed nothing leaves the settings of another tab alone when it closes', async () => {
  const monthAgo = "new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10)";
  await phone.evaluate(`localStorage.setItem('flicky.settings', JSON.stringify({ days: [{ day: ${monthAgo}, words: 3 }] }))`);
  await phone.load();
  const other = await phone.another();
  await other.hold('layer');
  await other.openTab('Keys');
  await other.choose('Number row');
  await other.close();
  const newer = await storage();
  assert.match(newer, /numberRow/);
  await phone.load();
  assert.equal(await storage(), newer);
  await phone.evaluate('localStorage.clear()');
  await phone.load();
  assert.equal(await storage(), '{}');
});

test('a tab that already stored its change leaves newer settings alone', async () => {
  await phone.hold('layer');
  await phone.openTab('Keys');
  await phone.choose('Number row');
  await phone.evaluate("localStorage.setItem('flicky.settings', '{}')");
  await phone.load();
  assert.match(await storage(), /"{}"/);
});

test('a large photo is stored, and later settings still work', async () => {
  await pick(`(async () => {
    const canvas = new OffscreenCanvas(2400, 1400);
    const pixels = new ImageData(2400, 1400);
    for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    canvas.getContext('2d').putImageData(pixels, 0, 0);
    return canvas.convertToBlob();
  })()`);
  assert.deepEqual((await photoSeen()).slice(0, 2), [1600, 933]);
  await phone.hold('layer');
  await phone.openTab('Keys');
  await phone.choose('Number row');
  await phone.press('.done');
  await phone.tap('7');
  assert.equal(await phone.text(), '7');
  await phone.load();
  await phone.until("document.querySelector('#keyboard').style.background.includes('data:image/')");
  await phone.tap('7');
});

test('a small photo keeps its size and fills it to the corner', async () => {
  await pick(`(async () => {
    const canvas = new OffscreenCanvas(20, 10);
    canvas.getContext('2d').fillStyle = 'white';
    canvas.getContext('2d').fillRect(0, 0, 20, 10);
    return canvas.convertToBlob();
  })()`);
  const [width, height, corner] = await photoSeen();
  assert.deepEqual([width, height, corner > 250], [20, 10, true]);
});

test('a photo that the browser cannot open changes nothing but the notice', async () => {
  const background = (): Promise<string> => phone.evaluate("document.querySelector('#keyboard').style.background");
  const before = await background();
  await pick("Promise.resolve(new Blob(['no picture']))");
  await phone.until("document.querySelector('#strip').textContent.includes('photo')");
  assert.equal(await background(), before);
});

test('a number field opens with digits', async () => {
  await chooseField('number');
  await phone.tap('1', '2');
  assert.equal(await phone.text(), '12');
});

test('the words of a language that is on are fetched at the start, and pinyin becomes characters', async () => {
  await phone.loadWith('{"letters":{"zh":"qwerty"}}');
  await phone.until("document.body.innerText.includes('The words are ready')");
  await phone.tap(...'nihao');
  await phone.swipe('g', [0, 40]);
  await phone.tap('你好');
  assert.equal(await phone.text(), '你好');
});
