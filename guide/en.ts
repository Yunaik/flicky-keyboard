import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const EN_SAMPLES: Samples = { typed: ['hwllo', 'wprld'], written: ['Hello', 'world'], greeting: 'Hi', name: 'miko' };

export const EN: GuideTexts = {
  tagline: 'Type roughly. Swipe to correct.',
  watchTour: 'Watch the tour',
  skip: 'Skip',
  next: 'Next',
  start: 'Get started',
  demo: 'Demonstration',
  steps: {
    correct: { title: 'Type roughly, swipe right', body: 'Tap near the letters. A swipe to the right writes the word you meant and adds a space.' },
    others: { title: 'Another word? Swipe down', body: 'Each swipe down puts the next suggestion in its place.' },
    back: { title: 'Keep your own word', body: 'Swipe up after a correction to get your word back. Swipe up again, or tap it above the keys, to add it to your dictionary.' },
    delete: { title: 'Swipe left to delete', body: 'A short swipe deletes one word. Keep your finger down to delete more.' },
    emoji: { title: 'Emoji are on backspace', body: 'Swipe left on backspace to open them. Swipe up there for a new line.' },
    settings: { title: 'Hold 123 for the settings', body: 'You find languages, themes, key size, sound and your statistics there.' },
  },
  setUp: 'Turn on Flicky',
  isOn: 'Flicky is on',
  isOnHint: 'Hold the globe key in any app to choose it.',
  iphone: {
    steps: [
      'Open the settings and tap Keyboards.',
      'Turn on Flicky.',
      'In any app, hold the globe key and choose Flicky.',
    ],
    button: 'Open settings',
    access: 'Full Access is optional. iOS needs it for sound, vibration, cut, copy and paste, and to fetch words.',
  },
  harmony: {
    keyboards: 'Keyboard',
    inUse: 'In use',
    isOff: 'Flicky is turned off',
    isOffHint: 'Turn it on under input methods in the settings, then come back.',
    openSettings: 'Open settings',
    notRead: 'The keyboards could not be read.',
    lookFor: 'Open the settings, look for “Input methods” and choose Flicky there.',
    notChanged: 'The keyboard did not change. Choose it in the settings, under input methods.',
    chooseDefault: 'Choose {} as the default keyboard, then come back.',
    asksAgain: 'Your phone asks once more. Its list may call Flicky “keyboard”.',
    settings: 'Settings',
    settingsButton: 'Keyboard settings',
    settingsHint: 'They open in the keyboard. Tap Done there and try them here. If you see letters, hold 123.',
    chooseFirst: 'Choose Flicky above first.',
    settingsField: 'Settings and a place to try them',
  },
  feedback: {
    title: 'Feedback',
    send: { title: 'Send feedback', body: 'Opens a public issue on GitHub' },
    star: { title: 'Star on GitHub', body: 'Flicky is free and open source' },
  },
  tryIt: 'Try it',
  tryHint: 'Type here',
  passwordHint: 'Password: no correction',
  gestures: [
    {
      title: 'On a letter',
      lines: [
        { sign: '→', title: 'Correct and add a space', body: 'Swipe right again for a full stop. The space bar does the same.' },
        { sign: '←', title: 'Delete a word', body: 'Stay down for more words. Slide back to restore them.' },
        { sign: '↑', title: 'Previous suggestion', body: 'After a correction this is your own word. Swipe up again, or tap it above the keys, to add it to the dictionary. Tap it once more to forget it. Swipe up and hold to repeat the letter.' },
        { sign: '↓', title: 'Next suggestion', body: 'Some letters do more: X cuts, C copies, V pastes, Z undoes, and A selects all on HarmonyOS. L and H write emoji.' },
        { sign: '⟷', title: 'Move the cursor', body: 'Hold a letter, then slide sideways.' },
        { sign: 'é', title: 'Accents', body: 'Hold a letter and let go: ä in German, é in French.' },
      ],
    },
    {
      title: 'On the other keys',
      lines: [
        { sign: '⇧', title: 'Shift', body: 'Right: symbols, again for more. Up: next language. Down: next keyboard. Hold: correction on or off.' },
        { sign: '⌫', title: 'Backspace', body: 'Left: emoji. Up: new line. Down: hide the keyboard. Hold: see your shortcuts.' },
        { sign: '123', title: 'Numbers', body: 'Hold: settings. Up: pasted texts.' },
      ],
    },
    {
      title: 'With two fingers',
      lines: [
        { sign: '⇊', title: 'Hide the bottom row', body: 'Two fingers down leave only letters. Two fingers up bring the row back.' },
        { sign: '⇆', title: 'Type with one hand', body: 'Two fingers left or right move the keys to that side. Tap the free side to return.' },
      ],
    },
  ],
  privacy: 'Everything you type stays on your phone. Flicky goes online only to fetch the words of some languages when you turn them on. That needs full access.',
  licence: 'Word pairs are counted from sentences of tatoeba.org, licensed under CC BY 2.0 FR.',
  showLicences: 'Show the licences',
};
