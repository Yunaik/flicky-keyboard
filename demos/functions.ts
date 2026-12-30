import type { Direction } from '../entry/src/main/ets/engine/gesture';
import type { Settings } from '../entry/src/main/ets/engine/settings';

/** Keys are named by their label, or by their kind: shift, page, back, space, layer, action. */
export type Step =
  | { do: 'type'; keys: string }
  | { do: 'tap'; key: string; nth?: number }
  /** A tap just inside the left edge of a key. */
  | { do: 'edge'; key: string }
  | { do: 'swipe'; key: string; to: Direction }
  /** see is a label that must be visible while the finger is down; slide moves the finger by cursor steps. */
  | { do: 'hold'; key: string; see?: string; slide?: number }
  | { do: 'raise'; key: string }
  /** Taps between the keys of two words of the same length, nearer to the wrong one, as without looking. */
  | { do: 'blind'; hit: string; meant: string }
  /** From now on every tap lands this far from the middle of its key, in key sizes. */
  | { do: 'aim'; x: number; y: number }
  /** A tap on the bar above the keys. */
  | { do: 'bar'; nth: number }
  /** Chooses an option of a setting, or taps a row without options, on a page. */
  | { do: 'choose'; row: string; option?: string }
  /** A tap in the emoji panel, on an emoji, on ABC, on backspace or on the search field. */
  | { do: 'emoji'; pick: string }
  /** Swipes to the left and stays down for further words. */
  | { do: 'sweep'; key: string; words: number }
  | { do: 'pair'; to: Direction }
  | { do: 'fold'; half: boolean }
  | { do: 'dark'; on: boolean }
  | { do: 'field'; kind: 'text' | 'password' | 'number' }
  | { do: 'expect'; that: Expectation };

export interface Expectation {
  text?: string;
  matches?: RegExp;
  notice?: string;
  key?: string;
  /** A line on a page, such as "Words: 2". */
  line?: string;
  noLine?: string;
  noKey?: string;
  /** How many keys have this label. */
  count?: [string, number];
  /** What the keyboard asked the system for. */
  call?: 'hide' | 'switch';
  setting?: Partial<Settings>;
}

export interface Demo {
  id: string;
  group: string;
  title: string;
  how: string;
  screen?: [number, number];
  /** What differs from the usual settings at the start. */
  settings?: Partial<Settings>;
  /** What the clipboard has at the start. */
  clipboard?: string;
  steps: Step[];
}

const ENGLISH_AND_GERMAN: Partial<Settings> = { letters: { en: 'qwerty', de: 'qwertz' } };

/** Without a gap between the keys, a part of a key on the screen is the same part of its touch area. */
const FLAT: Partial<Settings> = { keyLayout: 'flat' };

const type = (keys: string): Step => ({ do: 'type', keys });
const tap = (key: string, nth = 0): Step => ({ do: 'tap', key, nth });
const swipe = (key: string, to: Direction): Step => ({ do: 'swipe', key, to });
const hold = (key: string): Step => ({ do: 'hold', key });
const expect = (that: Expectation): Step => ({ do: 'expect', that });
const text = (value: string): Step => expect({ text: value });
/** Types a word and corrects it. */
const word = (keys: string): Step[] => [type(keys), swipe('g', 'right')];
const choose = (row: string, option?: string): Step => ({ do: 'choose', row, option });
const pick = (emoji: string): Step => ({ do: 'emoji', pick: emoji });
/** Opens the settings, chooses options written as "Row: option" and returns to the keys. */
const set = (...choices: string[]): Step[] => [hold('layer'), ...choices.map((choice) => choose(...(choice.split(': ') as [string, string?]))), choose('Done')];
/** Opens the themes and taps their pictures, looking through the groups for each. */
const theme = (...names: string[]): Step[] => [hold('layer'), choose('Theme'), ...names.map((name) => choose(name))];

const TYPING = 'Typing';
const SIDES = 'Shift and backspace';
const SHORTCUTS = 'Shortcuts';
const PANELS = 'Panels';
const LOOK = 'Look and layout';
const FIELDS = 'Fields and placeholders';

export const DEMOS: Demo[] = [
  {
    id: 'type', group: TYPING, title: 'Type', how: 'Tap letters; a sentence starts with a capital',
    steps: [type('hello'), text('Hello')],
  },
  {
    id: 'correct', group: TYPING, title: 'Correct and space', how: 'Swipe right, or tap the space bar',
    steps: [...word('hwllo'), text('Hello '), type('wrold'), tap('space'), text('Hello world ')],
  },
  {
    id: 'full-stop', group: TYPING, title: 'Full stop', how: 'Swipe right again after a space',
    steps: [...word('thanks'), swipe('g', 'right'), text('Thanks. ')],
  },
  {
    id: 'suggestions', group: TYPING, title: 'Other suggestions', how: 'Swipe down for the next word, up to go back',
    steps: [
      ...word('hwllo'), swipe('g', 'down'), expect({ matches: /^(?!Hello )\S+ $/ }), swipe('g', 'up'), text('Hello '),
      swipe('g', 'right'), text('Hello. '), swipe('g', 'right'), text('Hello, '),
    ],
  },
  {
    id: 'delete-word', group: TYPING, title: 'Delete a word', how: 'Swipe left',
    steps: [...word('good'), ...word('morning'), text('Good morning '), swipe('g', 'left'), text('Good ')],
  },
  {
    id: 'delete-more', group: TYPING, title: 'Delete more words', how: 'Swipe left and stay down; go back to bring words back',
    steps: [
      ...word('good'), ...word('morning'), ...word('dear'), ...word('people'), text('Good morning dear people '), { do: 'sweep', key: 'l', words: 3 }, text('Good '),
    ],
  },
  {
    id: 'umlauts', group: TYPING, title: 'Umlauts and accents', how: 'Hold a letter: in German A, O, U or S', settings: ENGLISH_AND_GERMAN,
    steps: [swipe('shift', 'up'), { do: 'hold', key: 'u', see: 'u' }, type('b'), hold('o'), hold('s'), text('Üböß')],
  },
  {
    id: 'backspace', group: TYPING, title: 'Delete a character', how: 'Tap backspace',
    steps: [type('hellp'), tap('back'), text('Hell'), type('o'), text('Hello')],
  },
  {
    id: 'shift', group: TYPING, title: 'Capitals', how: 'Tap shift once for one letter, twice to lock',
    steps: [
      ...word('from'), tap('shift'), type('usa'), text('From Usa'), swipe('g', 'left'),
      tap('shift'), tap('shift'), type('usa'), text('From USA'),
    ],
  },
  {
    id: 'repairs', group: TYPING, title: 'Repairs', how: 'Apostrophes, missing spaces, umlauts, ß and compounds', settings: ENGLISH_AND_GERMAN,
    steps: [
      ...word('dont'), ...word('eat'), ...word('alot'), text("Don't eat a lot "), swipe('shift', 'up'), swipe('g', 'right'),
      ...word('schone'), ...word('strasse'), expect({ matches: /schöne Straße $/i }), ...word('haustur'), expect({ matches: /Haustür $/ }),
    ],
  },
  {
    id: 'two-words', group: TYPING, title: 'Missing space', how: 'Type two words as one; each may have a typing error',
    steps: [...word('wouldyou'), text('Would you '), ...word('helpus'), text('Would you help us ')],
  },
  {
    id: 'blind', group: TYPING, title: 'Type without looking', how: 'Hit the area of a word; most letters may be wrong',
    steps: [
      { do: 'blind', hit: 'jrkkp', meant: 'hello' }, swipe('g', 'right'), text('Hello '),
      { do: 'blind', hit: 'wpykfuou', meant: 'wouldyou' }, swipe('g', 'right'), text('Hello would you '),
      { do: 'blind', hit: 'kije', meant: 'like' }, swipe('g', 'right'), text('Hello would you like '),
    ],
  },
  {
    id: 'previous-word', group: TYPING, title: 'Use the previous word', how: 'The same touches give "wind" alone and "wine" after "red"',
    steps: [
      { do: 'blind', hit: 'wind', meant: 'wine' }, swipe('g', 'right'), text('Wind '), swipe('g', 'left'), ...word('red'),
      { do: 'blind', hit: 'wind', meant: 'wine' }, swipe('g', 'right'), text('Red wine '),
    ],
  },
  {
    id: 'bar', group: TYPING, title: 'Swipes in the bar', how: 'Each word has the arrow of its swipe; without a word the bar has more actions',
    steps: [
      type('hwllo'), expect({ notice: 'Hwllo Hello' }), swipe('g', 'right'), swipe('g', 'up'), text('Hwllo '), swipe('g', 'down'), text('Hello '), swipe('g', 'left'),
      { do: 'bar', nth: 1 }, text('Hello '), swipe('g', 'left'), { do: 'bar', nth: 3 }, expect({ line: 'Theme: Teal' }), choose('Done'),
    ],
  },
  {
    id: 'pick', group: TYPING, title: 'Tap a suggestion', how: 'Tap a word in the top bar',
    steps: [type('hwllo'), { do: 'bar', nth: 2 }, expect({ matches: /^(?!Hello )\S+ $/ }), { do: 'bar', nth: 1 }, text('Hello ')],
  },
  {
    id: 'next-words', group: TYPING, title: 'Next words (experimental)', how: 'Hold 123, Next words; tap a word in the top bar before you type one',
    steps: [
      ...set('Next words: on'), { do: 'bar', nth: 0 }, text('I '), { do: 'bar', nth: 1 }, text('I think '), { do: 'bar', nth: 0 }, text('I think that '),
    ],
  },
  {
    id: 'phrases', group: TYPING, title: 'Pinned phrases (experimental)', how: 'Hold 123, Pinned phrases; tap a phrase, or the word where it should end',
    steps: [
      ...word('see'), ...word('you'), ...word('soon'), ...set('Pinned phrases: on'), hold('layer'), choose('Your phrases'), choose('Pin what you wrote'),
      expect({ notice: 'Pinned: See you soon' }), { do: 'sweep', key: 'g', words: 3 }, text(''), { do: 'bar', nth: 0 }, text('See you soon'),
      { do: 'sweep', key: 'g', words: 3 }, ...word('see'), { do: 'bar', nth: 0 }, text('See you '),
    ],
  },
  {
    id: 'undo', group: TYPING, title: 'Undo', how: 'Swipe down on Z',
    steps: [...word('good'), ...word('morning'), swipe('g', 'left'), text('Good '), swipe('z', 'down'), text('Good morning ')],
  },
  {
    id: 'learn', group: TYPING, title: 'Add a word to the dictionary', how: 'Swipe up on your own word, tap it in the top bar, or keep it twice',
    steps: [
      type('zorgblat'), swipe('g', 'up'), { do: 'bar', nth: 0 }, expect({ notice: 'Added to dictionary: zorgblat' }), text('Zorgblat '), ...word('zorgblst'),
      text('Zorgblat zorgblat '),
    ],
  },
  {
    id: 'undo-correction', group: TYPING, title: 'Undo a correction', how: 'Swipe up for your own word; also after deleting back to it',
    steps: [
      ...word('hihi'), expect({ matches: /^(?!Hihi )/ }), swipe('g', 'up'), text('Hihi '), expect({ notice: 'Back to Hihi' }),
      swipe('g', 'down'), expect({ matches: /^(?!Hihi )/ }), ...word('good'), swipe('g', 'left'), swipe('g', 'up'), text('Hihi '),
    ],
  },
  {
    id: 'forget', group: TYPING, title: 'Forget a word', how: 'Tap your own word in the top bar again',
    steps: [
      type('zorgblat'), swipe('g', 'up'), { do: 'bar', nth: 0 }, { do: 'bar', nth: 0 }, expect({ notice: 'Forgot from dictionary: zorgblat' }), text('Zorgblat '),
    ],
  },
  {
    id: 'repeat', group: TYPING, title: 'Repeat a letter', how: 'Swipe up and hold',
    steps: [type('n'), { do: 'raise', key: 'o' }, expect({ matches: /^No{3,}$/ })],
  },
  {
    id: 'cursor', group: TYPING, title: 'Move the cursor', how: 'Hold a letter or the space bar and slide',
    steps: [type('helo'), { do: 'hold', key: 'g', slide: -1 }, type('l'), text('Hello')],
  },
  {
    id: 'touch-zones', group: TYPING, title: 'Smart touch zones', how: 'A tap on a border gives the likelier letter', settings: FLAT,
    steps: [type('th'), { do: 'edge', key: 'r' }, text('The')],
  },
  {
    id: 'my-touch', group: TYPING, title: 'Learn my touch', how: 'Type as usual; the keyboard learns where your finger lands', settings: FLAT,
    steps: [
      { do: 'aim', x: 0.35, y: 0.3 }, ...'the people have some good time here'.split(' ').flatMap(word),
      hold('layer'), choose('All statistics'), expect({ line: 'Aim: 35% right, 30% low' }), choose('Done'), choose('Done'), ...word('great'), expect({ matches: / great $/ }),
    ],
  },
  {
    id: 'correction', group: TYPING, title: 'Correction off or on', how: 'Hold shift',
    steps: [
      hold('shift'), expect({ notice: 'Correction is off' }), ...word('teh'), text('Teh '), hold('shift'),
      expect({ notice: 'Correction is on' }), ...word('teh'), text('Teh the '),
    ],
  },
  {
    id: 'symbols', group: SIDES, title: 'Symbols', how: 'Swipe right on shift, or tap 123',
    steps: [swipe('shift', 'right'), type('24/7'), text('24/7'), tap('layer'), expect({ key: 'q' }), tap('layer'), expect({ key: '1' })],
  },
  {
    id: 'more-symbols', group: SIDES, title: 'More symbols', how: 'Tap #+= beside the symbols, or swipe right on it',
    steps: [
      tap('layer'), tap('page'), type('[%]'), text('[%]'), tap('page'), expect({ key: '1' }),
      swipe('page', 'right'), expect({ key: '{' }), swipe('page', 'right'), expect({ key: 'q' }),
    ],
  },
  {
    id: 'language', group: SIDES, title: 'Next language', how: 'Swipe up on shift', settings: ENGLISH_AND_GERMAN,
    steps: [swipe('shift', 'up'), expect({ key: 'z' }), ...word('hallo'), ...word('zusamen'), text('Hallo zusammen ')],
  },
  {
    id: 'languages', group: SIDES, title: '32 languages', how: 'Hold 123, Languages; choose a layout for a language, or off', settings: ENGLISH_AND_GERMAN,
    steps: [
      ...set('Languages', 'Français: AZERTY', 'Deutsch: off', 'Done'), expect({ setting: { letters: { en: 'qwerty', fr: 'azerty' } } }),
      swipe('shift', 'up'), ...word('francais'), ...word('tres'), ...word('jai'), text("Français très j'ai "),
    ],
  },
  {
    id: 'accents', group: TYPING, title: 'Letters with accents', how: 'Tap 123, then a letter in the top row; plain letters are repaired too', settings: ENGLISH_AND_GERMAN,
    steps: [
      ...set('Languages', 'Español: QWERTY', 'Done'), swipe('shift', 'up'), swipe('shift', 'up'),
      tap('layer'), tap('¿'), ...word('como'), ...word('esta'), type('jos'), tap('layer'), tap('é'), expect({ matches: /^¿Cómo \S+ josé$/ }),
    ],
  },
  {
    id: 'next-keyboard', group: SIDES, title: 'Next keyboard', how: 'Swipe down on shift',
    steps: [swipe('shift', 'down'), expect({ call: 'switch' })],
  },
  {
    id: 'enter', group: SIDES, title: 'Enter', how: 'Tap the enter key, or swipe up on backspace',
    steps: [type('hwllo'), tap('action'), text('Hello\n'), type('anna'), swipe('back', 'up'), text('Hello\nAnna\n')],
  },
  {
    id: 'hide', group: SIDES, title: 'Hide the keyboard', how: 'Swipe down on backspace',
    steps: [swipe('back', 'down'), expect({ call: 'hide' })],
  },
  {
    id: 'emoji', group: SIDES, title: 'Emoji', how: 'Swipe left on backspace; scroll through all emoji or tap a group; swipe left on it again for the letters',
    steps: [...word('party'), swipe('back', 'left'), pick('🎉'), pick('🔥'), text('Party 🎉🔥'), tap('back'), text('Party 🎉'), tap('2'), pick('🦄'), text('Party 🎉🦄'), swipe('back', 'left'), expect({ key: 'q' })],
  },
  {
    id: 'edit', group: SHORTCUTS, title: 'Select all, cut, copy, paste', how: 'Swipe down on A, X, C, V',
    steps: [
      ...word('hello'), swipe('a', 'down'), swipe('x', 'down'), text(''), swipe('v', 'down'), swipe('v', 'down'), text('Hello Hello '),
      swipe('a', 'down'), swipe('c', 'down'), swipe('v', 'down'), text('Hello Hello '),
    ],
  },
  {
    id: 'own-shortcut', group: SHORTCUTS, title: 'Your own shortcuts', how: 'Hold 123, New shortcut, then a key',
    steps: [
      type('berlin'), hold('layer'), choose('New shortcut'), expect({ notice: 'Tap a key for “Berlin”' }), tap('b'), swipe('g', 'left'), text(''),
      swipe('b', 'down'), text('Berlin'), swipe('g', 'left'), hold('layer'), choose('New shortcut'), expect({ notice: 'remove its shortcut' }),
      tap('b'), swipe('b', 'down'), text(''),
    ],
  },
  {
    id: 'hold-shortcut', group: SHORTCUTS, title: 'Shortcut by holding', how: 'Hold 123, Hold for shortcut; then hold a key',
    steps: [
      ...set('Hold for shortcut: on'), hold('l'), text('😂'), hold('h'), text('😂❤️'), { do: 'hold', key: 'g', slide: -1 }, type('a'), text('😂a❤️'),
    ],
  },
  {
    id: 'see-shortcuts', group: SHORTCUTS, title: 'See all shortcuts', how: 'Hold backspace',
    steps: [{ do: 'hold', key: 'back', see: 'copy' }, expect({ noKey: 'copy' })],
  },
  {
    id: 'clipboard', group: PANELS, title: 'Pasted texts', how: 'Swipe up on 123; swipe left on a text to remove it',
    clipboard: 'Hauptstraße 5, Berlin',
    steps: [
      swipe('layer', 'up'), tap('paste'), text('Hauptstraße 5, Berlin'), tap('Done'), tap('space'), swipe('layer', 'up'),
      tap('Hauptstraße 5, Berlin'), expect({ matches: /Berlin.*Berlin$/ }), swipe('Hauptstraße 5, Berlin', 'left'), expect({ noKey: 'Hauptstraße 5, B' }),
    ],
  },
  {
    id: 'recent-emoji', group: PANELS, title: 'Last used emoji', how: 'The emoji you used last come first',
    steps: [
      swipe('back', 'left'), pick('🦄'), tap('layer'), swipe('back', 'left'), pick('🦄'), text('🦄🦄'),
    ],
  },
  {
    id: 'emoji-search', group: PANELS, title: 'Search emoji', how: 'Tap the magnifying glass beside the emoji and write an English word',
    steps: [
      ...word('dinner'), swipe('back', 'left'), tap('search'), type('pizza'), expect({ notice: 'pizza' }), { do: 'bar', nth: 0 }, text('Dinner 🍕'),
      swipe('g', 'left'), type('fire'), { do: 'bar', nth: 0 }, text('Dinner 🍕🔥'), tap('layer'), tap('layer'), expect({ key: 'q' }),
    ],
  },
  {
    id: 'skin-tone', group: PANELS, title: 'Emoji skin tone', how: 'Hold 123, Skin tone',
    steps: [
      ...set('Skin tone: 👍🏽'), swipe('back', 'left'), pick('👍'), pick('👋'), text('👍🏽👋🏽'),
    ],
  },
  {
    id: 'dictionary', group: PANELS, title: 'Your dictionary', how: 'Hold 123, Dictionary; add a word, or tap one to forget it',
    steps: [
      type('zorgblat'), swipe('g', 'up'), { do: 'bar', nth: 0 }, hold('layer'), choose('Dictionary'), expect({ line: 'zorgblat' }), choose('Add a word'), type('flimsoid'),
      expect({ notice: 'New word: flimsoid' }), swipe('g', 'right'), expect({ line: 'flimsoid' }), choose('zorgblat'), expect({ noLine: 'zorgblat' }),
      choose('Done'), choose('Done'), text('Zorgblat '),
    ],
  },
  {
    id: 'statistics', group: PANELS, title: 'Typing statistics', how: 'Hold 123; tap All statistics for more',
    steps: [
      ...word('hwllo'), ...word('world'), swipe('g', 'left'), swipe('l', 'down'), hold('layer'), choose('All statistics'),
      expect({ line: 'Words: 2' }), expect({ line: 'Corrected: 1 (50%)' }), expect({ line: 'Letters: 10' }), expect({ line: 'Deleted words: 1' }),
      expect({ line: 'Shortcuts: 1' }), choose('Done'), choose('Done'),
    ],
  },
  {
    id: 'settings', group: PANELS, title: 'Settings', how: 'Hold 123',
    steps: [...word('hwllo'), ...word('world'), hold('layer'), choose('Autocorrect'), expect({ line: 'Autocorrect: off' }), expect({ setting: { corrects: false } }), choose('Done'), expect({ key: 'q' })],
  },
  {
    id: 'themes', group: LOOK, title: '69 themes', how: 'Hold 123, Theme; Key layout changes the key shape',
    steps: [
      ...theme('Signal blue', 'Rose', 'Paper', 'Tuxedo', 'Sky', 'Petrol', 'Dawn', 'Cobalt'),
      expect({ setting: { theme: 'cobalt', keyLayout: 'theme' } }), choose('Done'), expect({ key: 'q' }),
    ],
  },
  {
    id: 'my-colour', group: LOOK, title: 'My colour', how: 'Tap My colour again for the next colour',
    steps: [
      ...theme('My colour'), expect({ setting: { theme: 'color', hue: 180 } }), choose('My colour'), choose('My colour'), choose('My colour'),
      expect({ setting: { theme: 'color', hue: 270 } }), choose('Done'),
    ],
  },
  {
    id: 'my-photo', group: LOOK, title: 'My photo', how: 'Tap My photo and pick a picture',
    steps: [...theme('My photo'), expect({ setting: { theme: 'photo' } }), choose('Done'), expect({ key: 'q' })],
  },
  {
    id: 'colours', group: LOOK, title: 'Light, dark or automatic', how: 'Hold 123, Light or dark',
    steps: [
      ...theme('Keys', 'Done'), { do: 'dark', on: true }, { do: 'dark', on: false },
      ...set('Light or dark: light', 'Light or dark: dark'), expect({ setting: { scheme: 'dark' } }),
    ],
  },
  {
    id: 'number-row', group: LOOK, title: 'Number row', how: 'Hold 123, Number row',
    steps: [...set('Number row: on'), type('4'), swipe('g', 'right'), ...word('peopel'), text('4 people ')],
  },
  {
    id: 'full-stop-key', group: LOOK, title: 'Full stop key', how: 'Hold 123, Full stop key; hold it and slide for other marks',
    steps: [
      ...set('Full stop key: on'), ...word('fine'), tap('period'), text('Fine.'), tap('space'), ...word('really'),
      { do: 'hold', key: 'period', slide: 2 }, text('Fine. Really?'),
    ],
  },
  {
    id: 'letters', group: LOOK, title: 'Six letter layouts', how: 'Hold 123, Languages; choose a layout', settings: ENGLISH_AND_GERMAN,
    steps: [
      ...set('Languages', 'English: DVORAK', 'Done'), expect({ setting: { letters: { en: 'dvorak', de: 'qwertz' } } }), ...word('hwllo'), text('Hello '),
    ],
  },
  {
    id: 'split', group: LOOK, title: 'Split keys', how: 'Open the phone; QWERTY, QWERTZ and AZERTY have G and V on both sides', screen: [1008, 560],
    steps: [
      expect({ count: ['g', 2] }), expect({ count: ['v', 2] }), tap('g', 0), type('oin'), tap('g', 1), swipe('h', 'right'), text('Going '),
      tap('v', 1), type('ery'), text('Going very'),
    ],
  },
  {
    id: 'half-folded', group: LOOK, title: 'Half folded', how: 'Fold the open phone halfway: one block of taller keys', screen: [712, 900],
    steps: [expect({ count: ['g', 2] }), { do: 'fold', half: true }, expect({ count: ['g', 1] }), ...word('hello'), text('Hello ')],
  },
  {
    id: 'sideways', group: LOOK, title: 'Sideways', how: 'Turn the phone', screen: [809, 376],
    steps: [expect({ count: ['g', 2] }), ...word('hello'), text('Hello ')],
  },
  {
    id: 'one-hand', group: LOOK, title: 'One-handed keys', how: 'Swipe left or right with two fingers',
    steps: [
      { do: 'pair', to: 'right' }, expect({ setting: { hand: 'right' } }), { do: 'pair', to: 'left' }, expect({ setting: { hand: 'both' } }),
      { do: 'pair', to: 'left' }, expect({ setting: { hand: 'left' } }), ...word('hello'), text('Hello '),
    ],
  },
  {
    id: 'bottom-row', group: LOOK, title: 'Bottom row off or on', how: 'Swipe down or up with two fingers',
    steps: [{ do: 'pair', to: 'down' }, expect({ count: ['space', 0] }), ...word('hello'), { do: 'pair', to: 'up' }, expect({ count: ['space', 1] }), text('Hello ')],
  },
  {
    id: 'minimal', group: LOOK, title: 'Only letters', how: 'Hold 123, Bottom row: action button only, or hidden',
    steps: [
      ...set('Bottom row: action button only'), expect({ count: ['space', 0] }), ...word('hwllo'), text('Hello '), hold('action'), choose('Action button', 'Undo'),
      choose('Done'), tap('action'), text('Hwllo'), swipe('shift', 'right'), expect({ key: '1' }), tap('layer'), expect({ key: 'q' }),
    ],
  },
  {
    id: 'action-button', group: LOOK, title: 'Action button', how: 'Hold 123, Action button: enter, emoji, undo, agent and more',
    steps: [...set('Action button: Undo'), type('hwllo'), tap('space'), text('Hello '), tap('action'), text('Hwllo'), ...set('Action button: Language'), tap('action'), expect({ key: 'z' })],
  },
  {
    id: 'icons', group: LOOK, title: 'Three sets of icons', how: 'Hold 123, Icons: rounded line, two-tone or arrows',
    steps: [...set('Icons: two-tone'), expect({ setting: { icons: 'tone' } }), ...set('Icons: arrows'), expect({ setting: { icons: 'arrow' } }), type('hi'), swipe('back', 'left'), swipe('back', 'left'), text('Hi')],
  },
  {
    id: 'sound', group: LOOK, title: 'Sound and vibration', how: 'Hold 123, Sound or Vibration',
    steps: [...set('Sound: off', 'Vibration: strong'), expect({ setting: { sound: false, vibration: 'strong' } }), ...word('hello'), text('Hello ')],
  },
  {
    id: 'suggestion-bar', group: LOOK, title: 'Top bar', how: 'Hold 123, Line above the keys: words, shortcuts or off',
    steps: [
      type('hwllo'), expect({ notice: 'Hello' }), ...set('Line above the keys: shortcuts'), expect({ notice: '😂' }), ...set('Line above the keys: off'),
      expect({ setting: { bar: 'off' } }), swipe('g', 'right'), text('Hello '),
    ],
  },
  {
    id: 'shortcut-bar', group: SHORTCUTS, title: 'Shortcut bar', how: 'Hold 123, Line above the keys: shortcuts; tap one to use it',
    steps: [
      ...set('Line above the keys: shortcuts'), type('hi'), { do: 'bar', nth: 1 }, text('Hi😂'), { do: 'bar', nth: 0 }, text('Hi'),
    ],
  },
  {
    id: 'size', group: LOOK, title: 'Keyboard size', how: 'Hold 123, Key height: tiny to huge', screen: [390, 780],
    steps: [...set('Key height: large', 'Key height: huge', 'Key height: tiny'), expect({ setting: { size: 0 } }), ...word('hello'), text('Hello ')],
  },
  {
    id: 'middle-row', group: LOOK, title: 'Darker middle row', how: 'Hold 123, Darker middle row',
    steps: [...theme('Flat', 'Done'), ...set('Darker middle row: off'), expect({ setting: { highlightsRow: false } })],
  },
  {
    id: 'pop-ups', group: LOOK, title: 'Letter above the finger', how: 'Hold 123, Letter above the finger',
    steps: [...word('hello'), ...set('Letter above the finger: off'), expect({ setting: { popUps: false } }), ...word('hello'), text('Hello hello ')],
  },
  {
    id: 'feel', group: LOOK, title: 'Swipe length and hold time', how: 'Hold 123, Swipe length or Hold time',
    steps: [
      ...set('Swipe length: long', 'Hold time: long'), expect({ setting: { swipeReach: 1, holdTime: 2 } }), ...word('hwllo'), text('Hello '),
    ],
  },
  {
    id: 'helpers', group: LOOK, title: 'Automatic help', how: 'Hold 123, section Typing',
    steps: [
      ...set('Automatic capitals: off', 'Autocorrect: off'), ...word('teh'), text('teh '), ...set('Autocorrect: on'), ...word('teh'),
      text('teh the '),
    ],
  },
  {
    id: 'position', group: LOOK, title: 'Keyboard position', how: 'Hold 123, Keyboard position',
    steps: [...set('Keyboard position: high'), expect({ setting: { lift: 2 } }), ...word('hello'), text('Hello ')],
  },
  {
    id: 'password', group: FIELDS, title: 'Password, email and web address', how: 'No correction, no capitals, nothing stored',
    clipboard: 'secret',
    steps: [
      { do: 'field', kind: 'password' }, ...word('teh'), text('teh '), swipe('layer', 'up'), tap('paste'), text('teh secret'),
      expect({ noKey: 'secret' }), expect({ setting: { clips: [] } }),
    ],
  },
  {
    id: 'number', group: FIELDS, title: 'Number fields', how: 'Open with numbers',
    steps: [{ do: 'field', kind: 'number' }, expect({ key: '1' }), type('2026'), text('2026')],
  },
  {
    id: 'agent', group: FIELDS, title: 'Agent button', how: 'Placeholder; hold 123, Action button', 
    steps: [...set('Action button: Agent'), tap('action'), expect({ notice: 'The agent is not connected yet' })],
  },
  {
    id: 'talk', group: FIELDS, title: 'Hold space to talk', how: 'Placeholder', steps: [hold('space'), expect({ notice: 'Voice typing is not connected yet' })],
  },
];
