import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const DE_SAMPLES: Samples = { typed: ['hsllo', 'wrlt'], written: ['Hallo', 'Welt'], greeting: 'Hallo', name: 'kika' };

export const DE: GuideTexts = {
  tagline: 'Tippe ungenau. Wische zum Korrigieren.',
  watchTour: 'Tour ansehen',
  skip: 'Überspringen',
  next: 'Weiter',
  start: 'Los geht’s',
  demo: 'Vorführung',
  steps: {
    correct: { title: 'Ungenau tippen, nach rechts wischen', body: 'Tippe in die Nähe der Buchstaben. Wischen nach rechts schreibt das gemeinte Wort und setzt ein Leerzeichen.' },
    others: { title: 'Anderes Wort? Nach unten wischen', body: 'Jedes Wischen nach unten setzt den nächsten Vorschlag ein.' },
    back: { title: 'Dein eigenes Wort behalten', body: 'Wische nach einer Korrektur nach oben, um dein Wort zurückzuholen. Wische noch einmal nach oben oder tippe es über den Tasten an, um es ins Wörterbuch aufzunehmen.' },
    delete: { title: 'Zum Löschen nach links wischen', body: 'Kurzes Wischen löscht ein Wort. Lass den Finger liegen, um mehr zu löschen.' },
    emoji: { title: 'Emojis liegen auf der Löschtaste', body: 'Wische auf der Löschtaste nach links, um sie zu öffnen. Nach oben beginnt dort eine neue Zeile.' },
    settings: { title: 'Halte 123 für die Einstellungen', body: 'Dort findest du Sprachen, Designs, Tastengröße, Ton und deine Statistik.' },
  },
  setUp: 'Flicky einschalten',
  isOn: 'Flicky ist an',
  isOnHint: 'Halte in einer App die Globus-Taste, um es zu wählen.',
  iphone: {
    steps: [
      'Öffne die Einstellungen und tippe auf Tastaturen.',
      'Schalte Flicky ein.',
      'Halte in einer App die Globus-Taste und wähle Flicky.',
    ],
    button: 'Einstellungen öffnen',
    access: 'Vollzugriff ist freiwillig. iOS braucht ihn für Ton, Vibration, Ausschneiden, Kopieren, Einfügen und das Laden von Wörtern.',
  },
  harmony: {
    keyboards: 'Tastatur',
    inUse: 'In Benutzung',
    isOff: 'Flicky ist ausgeschaltet',
    isOffHint: 'Schalte es in den Einstellungen unter Eingabemethoden ein und komm dann zurück.',
    openSettings: 'Einstellungen öffnen',
    notRead: 'Die Tastaturen ließen sich nicht lesen.',
    lookFor: 'Öffne die Einstellungen, suche „Eingabemethoden“ und wähle dort Flicky.',
    notChanged: 'Die Tastatur hat nicht gewechselt. Wähle sie in den Einstellungen unter Eingabemethoden.',
    chooseDefault: 'Wähle {} als Standardtastatur und komm dann zurück.',
    asksAgain: 'Dein Telefon fragt noch einmal nach. In der Liste heißt Flicky vielleicht „keyboard“.',
    settings: 'Einstellungen',
    settingsButton: 'Tastatureinstellungen',
    settingsHint: 'Sie öffnen sich in der Tastatur. Tippe dort auf Fertig und probiere sie hier aus. Wenn du Buchstaben siehst, halte 123.',
    chooseFirst: 'Wähle zuerst oben Flicky.',
    settingsField: 'Einstellungen und Platz zum Ausprobieren',
  },
  feedback: {
    title: 'Feedback',
    send: { title: 'Feedback senden', body: 'Öffnet ein öffentliches Issue auf GitHub' },
    star: { title: 'Stern auf GitHub geben', body: 'Flicky ist kostenlos und quelloffen' },
  },
  tryIt: 'Ausprobieren',
  tryHint: 'Hier tippen',
  passwordHint: 'Passwort: keine Korrektur',
  gestures: [
    {
      title: 'Auf einem Buchstaben',
      lines: [
        { sign: '→', title: 'Korrigieren und Leerzeichen', body: 'Noch einmal nach rechts setzt einen Punkt. Die Leertaste tut dasselbe.' },
        { sign: '←', title: 'Wort löschen', body: 'Liegen lassen löscht mehr Wörter. Zurückschieben holt sie wieder.' },
        { sign: '↑', title: 'Voriger Vorschlag', body: 'Nach einer Korrektur ist das dein eigenes Wort. Wische noch einmal nach oben oder tippe es über den Tasten an, um es ins Wörterbuch aufzunehmen. Tippe es erneut an, um es zu vergessen. Nach oben wischen und halten wiederholt den Buchstaben.' },
        { sign: '↓', title: 'Nächster Vorschlag', body: 'Manche Buchstaben können mehr: X schneidet aus, C kopiert, V fügt ein, Z macht rückgängig, und A wählt auf HarmonyOS alles aus. L und H schreiben Emojis.' },
        { sign: '⟷', title: 'Cursor bewegen', body: 'Halte einen Buchstaben und schiebe seitwärts.' },
        { sign: 'ä', title: 'Umlaute und Akzente', body: 'Halte einen Buchstaben und lass los: ä, ö, ü und ß.' },
      ],
    },
    {
      title: 'Auf den anderen Tasten',
      lines: [
        { sign: '⇧', title: 'Umschalten', body: 'Rechts: Symbole, noch einmal für weitere. Oben: nächste Sprache. Unten: nächste Tastatur. Halten: Korrektur an oder aus.' },
        { sign: '⌫', title: 'Löschen', body: 'Links: Emojis. Oben: neue Zeile. Unten: Tastatur ausblenden. Halten: deine Kürzel sehen.' },
        { sign: '123', title: 'Zahlen', body: 'Halten: Einstellungen. Oben: eingefügte Texte.' },
      ],
    },
    {
      title: 'Mit zwei Fingern',
      lines: [
        { sign: '⇊', title: 'Untere Reihe ausblenden', body: 'Zwei Finger nach unten lassen nur Buchstaben übrig. Zwei Finger nach oben holen die Reihe zurück.' },
        { sign: '⇆', title: 'Mit einer Hand tippen', body: 'Zwei Finger nach links oder rechts schieben die Tasten auf diese Seite. Ein Tipp auf die freie Seite führt zurück.' },
      ],
    },
  ],
  privacy: 'Alles, was du tippst, bleibt auf deinem Telefon. Flicky geht nur online, um die Wörter mancher Sprachen zu laden, wenn du sie einschaltest. Das braucht Vollzugriff.',
  licence: 'Die Wortpaare sind aus Sätzen von tatoeba.org gezählt, lizenziert unter CC BY 2.0 FR.',
  showLicences: 'Lizenzen anzeigen',
};
