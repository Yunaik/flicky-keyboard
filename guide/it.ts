import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const IT_SAMPLES: Samples = { typed: ['cuao', 'mpndo'], written: ['Ciao', 'mondo'], greeting: 'Ciao', name: 'kika' };

export const IT: GuideTexts = {
  tagline: 'Scrivi alla buona. Scorri per correggere.',
  watchTour: 'Guarda il tour',
  skip: 'Salta',
  next: 'Avanti',
  start: 'Inizia',
  demo: 'Dimostrazione',
  steps: {
    correct: { title: 'Scrivi alla buona, scorri a destra', body: 'Tocca vicino alle lettere. Scorrere a destra scrive la parola che volevi e aggiunge uno spazio.' },
    others: { title: 'Un’altra parola? Scorri in basso', body: 'Ogni scorrimento in basso mette al suo posto il suggerimento successivo.' },
    back: { title: 'Tieni la tua parola', body: 'Dopo una correzione scorri in alto per riavere la tua parola. Scorri di nuovo in alto, o toccala sopra i tasti, per aggiungerla al dizionario.' },
    delete: { title: 'Scorri a sinistra per cancellare', body: 'Uno scorrimento breve cancella una parola. Tieni giù il dito per cancellarne altre.' },
    emoji: { title: 'Le emoji sono sul tasto Cancella', body: 'Scorri a sinistra su quel tasto per aprirle. In alto va a capo.' },
    settings: { title: 'Tieni premuto 123 per le impostazioni', body: 'Lì trovi lingue, temi, dimensione dei tasti, suono e le tue statistiche.' },
  },
  setUp: 'Attiva Flicky',
  isOn: 'Flicky è attiva',
  isOnHint: 'In un’app tieni premuto il tasto globo per sceglierla.',
  iphone: {
    steps: [
      'Apri le impostazioni e tocca Tastiere.',
      'Attiva Flicky.',
      'In un’app tieni premuto il tasto globo e scegli Flicky.',
    ],
    button: 'Apri le impostazioni',
    access: 'L’accesso completo è facoltativo. iOS lo richiede per suono, vibrazione, taglia, copia, incolla e per scaricare le parole.',
  },
  harmony: {
    keyboards: 'Tastiera',
    inUse: 'In uso',
    isOff: 'Flicky è disattivata',
    isOffHint: 'Attivala nelle impostazioni, tra i metodi di immissione, poi torna qui.',
    openSettings: 'Apri le impostazioni',
    notRead: 'Non è stato possibile leggere le tastiere.',
    lookFor: 'Apri le impostazioni, cerca “Metodi di immissione” e scegli lì Flicky.',
    notChanged: 'La tastiera non è cambiata. Sceglila nelle impostazioni, tra i metodi di immissione.',
    chooseDefault: 'Scegli {} come tastiera predefinita, poi torna qui.',
    asksAgain: 'Il telefono chiede ancora una volta. Nella lista Flicky può chiamarsi “keyboard”.',
    settings: 'Impostazioni',
    settingsButton: 'Impostazioni della tastiera',
    settingsHint: 'Si aprono nella tastiera. Tocca Fine e provale qui. Se vedi le lettere, tieni premuto 123.',
    chooseFirst: 'Scegli prima Flicky qui sopra.',
    settingsField: 'Impostazioni e spazio per provarle',
  },
  feedback: {
    title: 'Feedback',
    send: { title: 'Invia feedback', body: 'Apre una segnalazione pubblica su GitHub' },
    star: { title: 'Metti una stella su GitHub', body: 'Flicky è gratuito e open source' },
  },
  tryIt: 'Prova',
  tryHint: 'Scrivi qui',
  passwordHint: 'Password: nessuna correzione',
  gestures: [
    {
      title: 'Su una lettera',
      lines: [
        { sign: '→', title: 'Correggi e aggiungi uno spazio', body: 'Ancora a destra mette un punto. La barra spaziatrice fa lo stesso.' },
        { sign: '←', title: 'Cancella una parola', body: 'Resta giù per altre parole. Torna indietro per ripristinarle.' },
        { sign: '↑', title: 'Suggerimento precedente', body: 'Dopo una correzione è la tua parola. Scorri di nuovo in alto, o toccala sopra i tasti, per aggiungerla al dizionario. Toccala ancora per dimenticarla. Scorri in alto e tieni premuto per ripetere la lettera.' },
        { sign: '↓', title: 'Suggerimento successivo', body: 'Alcune lettere fanno altro: X taglia, C copia, V incolla, Z annulla, e A seleziona tutto su HarmonyOS. L e H scrivono emoji.' },
        { sign: '⟷', title: 'Sposta il cursore', body: 'Tieni premuta una lettera, poi scorri di lato.' },
        { sign: 'à', title: 'Accenti', body: 'Tieni premuta una lettera e lascia: à, è, ì, ò e ù.' },
      ],
    },
    {
      title: 'Sugli altri tasti',
      lines: [
        { sign: '⇧', title: 'Maiusc', body: 'Destra: simboli, ancora per altri. Alto: lingua successiva. Basso: tastiera successiva. Tieni premuto: correzione sì o no.' },
        { sign: '⌫', title: 'Cancella', body: 'Sinistra: emoji. Alto: a capo. Basso: nascondi la tastiera. Tieni premuto: vedi le scorciatoie.' },
        { sign: '123', title: 'Numeri', body: 'Tieni premuto: impostazioni. Alto: testi incollati.' },
      ],
    },
    {
      title: 'Con due dita',
      lines: [
        { sign: '⇊', title: 'Nascondi la fila in basso', body: 'Due dita in basso lasciano solo le lettere. Due dita in alto riportano la fila.' },
        { sign: '⇆', title: 'Scrivi con una mano', body: 'Due dita a sinistra o a destra spostano i tasti da quel lato. Tocca il lato libero per tornare.' },
      ],
    },
  ],
  privacy: 'Tutto ciò che scrivi resta sul telefono. Flicky va online solo per scaricare le parole di alcune lingue quando le attivi. Serve l’accesso completo.',
  licence: 'Le coppie di parole sono contate da frasi di tatoeba.org, con licenza CC BY 2.0 FR.',
  showLicences: 'Mostra le licenze',
};
