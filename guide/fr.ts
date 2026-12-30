import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const FR_SAMPLES: Samples = { typed: ['bpnjour', 'mpnde'], written: ['Bonjour', 'monde'], greeting: 'Salut', name: 'tilo' };

export const FR: GuideTexts = {
  tagline: 'Tapez à peu près. Glissez pour corriger.',
  watchTour: 'Voir la visite',
  skip: 'Passer',
  next: 'Suivant',
  start: 'Commencer',
  demo: 'Démonstration',
  steps: {
    correct: { title: 'Tapez à peu près, glissez à droite', body: 'Touchez près des lettres. Un glissement à droite écrit le mot voulu et ajoute une espace.' },
    others: { title: 'Un autre mot ? Glissez vers le bas', body: 'Chaque glissement vers le bas met la suggestion suivante à la place.' },
    back: { title: 'Gardez votre mot', body: 'Après une correction, glissez vers le haut pour retrouver votre mot. Glissez encore vers le haut, ou touchez-le au-dessus des touches, pour l’ajouter au dictionnaire.' },
    delete: { title: 'Glissez à gauche pour effacer', body: 'Un court glissement efface un mot. Gardez le doigt posé pour en effacer d’autres.' },
    emoji: { title: 'Les emoji sont sur la touche Effacer', body: 'Glissez à gauche sur cette touche pour les ouvrir. Vers le haut, elle commence une nouvelle ligne.' },
    settings: { title: 'Maintenez 123 pour les réglages', body: 'Vous y trouvez les langues, les thèmes, la taille des touches, le son et vos statistiques.' },
  },
  setUp: 'Activer Flicky',
  isOn: 'Flicky est activé',
  isOnHint: 'Dans une app, maintenez la touche globe pour le choisir.',
  iphone: {
    steps: [
      'Ouvrez les réglages et touchez Claviers.',
      'Activez Flicky.',
      'Dans une app, maintenez la touche globe et choisissez Flicky.',
    ],
    button: 'Ouvrir les réglages',
    access: 'L’accès complet est facultatif. iOS en a besoin pour le son, la vibration, couper, copier, coller et télécharger des mots.',
  },
  harmony: {
    keyboards: 'Clavier',
    inUse: 'Utilisé',
    isOff: 'Flicky est désactivé',
    isOffHint: 'Activez-le dans les réglages, sous les méthodes de saisie, puis revenez.',
    openSettings: 'Ouvrir les réglages',
    notRead: 'Les claviers n’ont pas pu être lus.',
    lookFor: 'Ouvrez les réglages, cherchez « Méthodes de saisie » et choisissez-y Flicky.',
    notChanged: 'Le clavier n’a pas changé. Choisissez-le dans les réglages, sous les méthodes de saisie.',
    chooseDefault: 'Choisissez {} comme clavier par défaut, puis revenez.',
    asksAgain: 'Votre téléphone demande encore une fois. Sa liste appelle peut-être Flicky « keyboard ».',
    settings: 'Réglages',
    settingsButton: 'Réglages du clavier',
    settingsHint: 'Ils s’ouvrent dans le clavier. Touchez OK, puis essayez-les ici. Si vous voyez des lettres, maintenez 123.',
    chooseFirst: 'Choisissez d’abord Flicky ci-dessus.',
    settingsField: 'Réglages et endroit pour les essayer',
  },
  feedback: {
    title: 'Vos avis',
    send: { title: 'Envoyer un avis', body: 'Ouvre un ticket public sur GitHub' },
    star: { title: 'Ajouter une étoile sur GitHub', body: 'Flicky est gratuit et open source' },
  },
  tryIt: 'Essayer',
  tryHint: 'Écrivez ici',
  passwordHint: 'Mot de passe : pas de correction',
  gestures: [
    {
      title: 'Sur une lettre',
      lines: [
        { sign: '→', title: 'Corriger et ajouter une espace', body: 'Encore à droite met un point. La barre d’espace fait pareil.' },
        { sign: '←', title: 'Effacer un mot', body: 'Restez posé pour d’autres mots. Revenez en arrière pour les rétablir.' },
        { sign: '↑', title: 'Suggestion précédente', body: 'Après une correction, c’est votre propre mot. Glissez encore vers le haut, ou touchez-le au-dessus des touches, pour l’ajouter au dictionnaire. Touchez-le à nouveau pour l’oublier. Glissez vers le haut et maintenez pour répéter la lettre.' },
        { sign: '↓', title: 'Suggestion suivante', body: 'Certaines lettres font autre chose : X coupe, C copie, V colle, Z annule, et A sélectionne tout sur HarmonyOS. L et H écrivent des emojis.' },
        { sign: '⟷', title: 'Déplacer le curseur', body: 'Maintenez une lettre, puis glissez sur le côté.' },
        { sign: 'é', title: 'Accents', body: 'Maintenez une lettre et relâchez : é, à, ù, ç, î et ô.' },
      ],
    },
    {
      title: 'Sur les autres touches',
      lines: [
        { sign: '⇧', title: 'Maj', body: 'Droite : symboles, encore une fois pour plus. Haut : langue suivante. Bas : clavier suivant. Maintenir : correction activée ou non.' },
        { sign: '⌫', title: 'Effacer', body: 'Gauche : emoji. Haut : nouvelle ligne. Bas : masquer le clavier. Maintenir : voir vos raccourcis.' },
        { sign: '123', title: 'Chiffres', body: 'Maintenir : réglages. Haut : textes collés.' },
      ],
    },
    {
      title: 'Avec deux doigts',
      lines: [
        { sign: '⇊', title: 'Masquer la rangée du bas', body: 'Deux doigts vers le bas ne laissent que les lettres. Deux doigts vers le haut ramènent la rangée.' },
        { sign: '⇆', title: 'Écrire d’une main', body: 'Deux doigts à gauche ou à droite déplacent les touches de ce côté. Touchez le côté libre pour revenir.' },
      ],
    },
  ],
  privacy: 'Tout ce que vous tapez reste sur votre téléphone. Flicky ne se connecte que pour télécharger les mots de certaines langues quand vous les activez. Il faut pour cela l’accès complet.',
  licence: 'Les paires de mots viennent de phrases de tatoeba.org, sous licence CC BY 2.0 FR.',
  showLicences: 'Afficher les licences',
};
