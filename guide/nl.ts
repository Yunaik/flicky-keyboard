import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const NL_SAMPLES: Samples = { typed: ['hsllo', 'wrreld'], written: ['Hallo', 'wereld'], greeting: 'Hoi', name: 'kika' };

export const NL: GuideTexts = {
  tagline: 'Typ slordig. Veeg om te verbeteren.',
  watchTour: 'Bekijk de rondleiding',
  skip: 'Overslaan',
  next: 'Volgende',
  start: 'Aan de slag',
  demo: 'Demonstratie',
  steps: {
    correct: { title: 'Typ slordig, veeg naar rechts', body: 'Tik in de buurt van de letters. Een veeg naar rechts schrijft het woord dat je bedoelde, met een spatie.' },
    others: { title: 'Ander woord? Veeg omlaag', body: 'Elke veeg omlaag zet de volgende suggestie neer.' },
    back: { title: 'Houd je eigen woord', body: 'Veeg na een correctie omhoog om je woord terug te krijgen. Veeg nog eens omhoog, of tik het boven de toetsen aan, om het aan je woordenboek toe te voegen.' },
    delete: { title: 'Veeg naar links om te wissen', body: 'Een korte veeg wist één woord. Laat je vinger liggen om meer te wissen.' },
    emoji: { title: 'Emoji zitten op de wistoets', body: 'Veeg op de wistoets naar links om ze te openen. Omhoog begint daar een nieuwe regel.' },
    settings: { title: 'Houd 123 vast voor de instellingen', body: 'Daar vind je talen, thema’s, toetsgrootte, geluid en je statistieken.' },
  },
  setUp: 'Zet Flicky aan',
  isOn: 'Flicky staat aan',
  isOnHint: 'Houd in een app de wereldboltoets vast om het te kiezen.',
  iphone: {
    steps: [
      'Open de instellingen en tik op Toetsenborden.',
      'Zet Flicky aan.',
      'Houd in een app de wereldboltoets vast en kies Flicky.',
    ],
    button: 'Open instellingen',
    access: 'Volledige toegang is optioneel. iOS heeft het nodig voor geluid, trillen, knippen, kopiëren, plakken en het ophalen van woorden.',
  },
  harmony: {
    keyboards: 'Toetsenbord',
    inUse: 'In gebruik',
    isOff: 'Flicky staat uit',
    isOffHint: 'Zet het aan bij de invoermethoden in de instellingen en kom dan terug.',
    openSettings: 'Open instellingen',
    notRead: 'De toetsenborden konden niet worden gelezen.',
    lookFor: 'Open de instellingen, zoek “Invoermethoden” en kies daar Flicky.',
    notChanged: 'Het toetsenbord is niet gewisseld. Kies het in de instellingen, onder invoermethoden.',
    chooseDefault: 'Kies {} als standaardtoetsenbord en kom dan terug.',
    asksAgain: 'Je telefoon vraagt het nog een keer. In de lijst heet Flicky misschien “keyboard”.',
    settings: 'Instellingen',
    settingsButton: 'Toetsenbordinstellingen',
    settingsHint: 'Ze openen in het toetsenbord. Tik daar op Klaar en probeer ze hier. Zie je letters, houd dan 123 vast.',
    chooseFirst: 'Kies hierboven eerst Flicky.',
    settingsField: 'Instellingen en een plek om ze te proberen',
  },
  feedback: {
    title: 'Feedback',
    send: { title: 'Feedback sturen', body: 'Opent een openbare issue op GitHub' },
    star: { title: 'Ster geven op GitHub', body: 'Flicky is gratis en open source' },
  },
  tryIt: 'Probeer het',
  tryHint: 'Typ hier',
  passwordHint: 'Wachtwoord: geen correctie',
  gestures: [
    {
      title: 'Op een letter',
      lines: [
        { sign: '→', title: 'Verbeteren met een spatie', body: 'Nog eens naar rechts zet een punt. De spatiebalk doet hetzelfde.' },
        { sign: '←', title: 'Woord wissen', body: 'Blijf liggen voor meer woorden. Schuif terug om ze te herstellen.' },
        { sign: '↑', title: 'Vorige suggestie', body: 'Na een correctie is dit je eigen woord. Veeg nog eens omhoog, of tik het boven de toetsen aan, om het toe te voegen aan het woordenboek. Tik het opnieuw aan om het te vergeten. Veeg omhoog en houd vast om de letter te herhalen.' },
        { sign: '↓', title: 'Volgende suggestie', body: 'Sommige letters doen meer: X knipt, C kopieert, V plakt, Z maakt ongedaan, en A selecteert alles op HarmonyOS. L en H schrijven emoji.' },
        { sign: '⟷', title: 'Cursor verplaatsen', body: 'Houd een letter vast en schuif opzij.' },
        { sign: 'é', title: 'Accenten', body: 'Houd een letter vast en laat los: é, ï, ó en ü.' },
      ],
    },
    {
      title: 'Op de andere toetsen',
      lines: [
        { sign: '⇧', title: 'Shift', body: 'Rechts: symbolen, nog eens voor meer. Omhoog: volgende taal. Omlaag: volgend toetsenbord. Vasthouden: correctie aan of uit.' },
        { sign: '⌫', title: 'Wissen', body: 'Links: emoji. Omhoog: nieuwe regel. Omlaag: toetsenbord verbergen. Vasthouden: je snelteksten zien.' },
        { sign: '123', title: 'Cijfers', body: 'Vasthouden: instellingen. Omhoog: geplakte teksten.' },
      ],
    },
    {
      title: 'Met twee vingers',
      lines: [
        { sign: '⇊', title: 'Onderste rij verbergen', body: 'Twee vingers omlaag laten alleen letters over. Twee vingers omhoog halen de rij terug.' },
        { sign: '⇆', title: 'Typen met één hand', body: 'Twee vingers naar links of rechts schuiven de toetsen naar die kant. Tik op de vrije kant om terug te gaan.' },
      ],
    },
  ],
  privacy: 'Alles wat je typt blijft op je telefoon. Flicky gaat alleen online om de woorden van sommige talen op te halen als je ze aanzet. Daarvoor is volledige toegang nodig.',
  licence: 'Woordparen zijn geteld uit zinnen van tatoeba.org, met licentie CC BY 2.0 FR.',
  showLicences: 'Licenties tonen',
};
