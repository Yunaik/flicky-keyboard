import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { letterLayout } from '../entry/src/main/ets/engine/layout';
import { Session, TEXT_FIELD } from '../entry/src/main/ets/engine/session';
import { WordBook } from '../entry/src/main/ets/engine/wordbook';
import { wordFile } from '../scripts/word-files';
import { LIBRARY } from './full';
import { native } from './native';
import { shapeOf } from './shape';

const ROOT = join(import.meta.dirname, '..');
const RIGHT_AT_LEAST: Partial<Record<Language, number>> = { en: 0.93, de: 0.9 };

/** What people type without accents, and what they mean. */
const ACCENTS: Partial<Record<Language, string>> = {
  nl: 'ideeen:ideeën cafe:café geinteresseerd:geïnteresseerd coordinatie:coördinatie',
  fr: "francais:français etait:était tres:très meme:même deja:déjà coeur:cœur soeur:sœur aout:août lhomme:l'homme jai:j'ai aujourdhui:aujourd'hui",
  it: "perche:perché piu:più cosi:così citta:città puo:può lunedi:lunedì universita:università lacqua:l'acqua",
  es: 'tambien:también espanol:español telefono:teléfono musica:música pinguino:pingüino ultimo:último',
  pt: 'nao:não coracao:coração voce:você entao:então informacoes:informações ultimo:último portugues:português',
};

for (const [language, cases] of Object.entries(ACCENTS) as [Language, string][]) {
  test(`the full ${language} dictionary puts accents and apostrophes on plain letters`, () => {
    const session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });
    session.setLanguage(language);
    const wrong = cases.split(' ').map((pair) => pair.split(':')).flatMap(([typed, wanted]) => {
      session.start('x ', TEXT_FIELD);
      for (const letter of typed) session.type(letter, null);
      const { words, index } = session.options();
      const best = words[index];
      return best === wanted ? [] : [`${typed}: ${best}`];
    });
    session.close();
    assert.deepEqual(wrong, []);
  });
}

for (const [language, least] of Object.entries(RIGHT_AT_LEAST) as [Language, number][]) {
  test(`the full ${language} dictionary corrects common misspellings`, () => {
    const packed = new Uint8Array(readFileSync(wordFile(`${language}.dict`))).buffer;
    const book = new WordBook(native, { dictionary: packed, pairs: null, characters: null }, language, letterLayout(language, shapeOf(0, true)));
    const lines = readFileSync(join(ROOT, 'core/tests/typos.txt'), 'utf8').split('\n').filter((line) => line.startsWith(language));
    const cases = lines.map((line) => line.split(' ')).map(([, typed, ...wanted]) => ({ typed, wanted: wanted.join(' ') }));
    const wrong = cases.filter(({ typed, wanted }) => {
      if (typed === wanted) return false;
      const letters = typed.split('').map((letter) => ({ letter, point: null }));
      const best = book.suggest(letters).find(({ word }) => word.toLowerCase() !== typed);
      return best?.word.toLowerCase() !== wanted.toLowerCase();
    });
    assert.ok(cases.length > 60);
    assert.ok(1 - wrong.length / cases.length >= least, JSON.stringify(wrong));
  });
}

/** Writes every word with a swipe to the right and returns the text and the words that were learned. */
function write(language: Language, typed: string): { text: string; learned: string[] } {
  const learned: string[] = [];
  const session = new Session(native, LIBRARY, [], { learned: (words) => { learned.push(...words); }, committed: () => {} });
  session.setLanguage(language);
  session.start('', TEXT_FIELD);
  let text = '';
  const apply = ({ deleteBefore, insert }: { deleteBefore: number; insert: string }): void => {
    text = text.slice(0, text.length - deleteBefore) + insert;
  };
  for (const word of typed.split(' ')) {
    for (const letter of word) apply(session.type(letter, null));
    apply(session.swipeRight());
  }
  session.close();
  return { text, learned };
}

test('an apostrophe at the end of a known word stays, and one in the wrong place is moved', () => {
  const cases: [Language, string, string][] = [
    ['it', "aspetta un po' di tempo", "Aspetta un po' di tempo "], ['it', "di' la verita", "Di' la verità "],
    ['en', "the dogs' food", "The dogs' food "], ['en', "i dont' know", "I don't know "],
    ['en', "i cant' and wont' go", "I can't and won't go "], ['en', "its' late and lets' go", "It's late and let's go "],
    ['en', "the boys' room", "The boys' room "],
  ];
  for (const [language, typed, wanted] of cases) assert.equal(write(language, typed).text, wanted);
});

test('words before a name start with a capital, and a name with a small first letter keeps that', () => {
  const session = new Session(native, LIBRARY, [], { learned: () => {}, committed: () => {} });
  const cases: [Language, string, string][] = [
    ['en', 'Whati', 'What I'], ['en', 'whati', 'What I'], ['en', 'Iphone', 'iPhone'], ['fr', 'Litalie', "L'Italie"], ['it', 'Dellitalia', "Dell'Italia"],
  ];
  for (const [language, typed, wanted] of cases) {
    session.setLanguage(language);
    session.start('', TEXT_FIELD);
    for (const letter of typed) session.type(letter, null);
    const { words, index } = session.options();
    assert.equal(words[index], wanted);
  }
  session.close();
});
test('a possessive that is used often is not learned and leaves the plain word alone', () => {
  const cases: [Language, string, string][] = [
    ['de', "x max' auto max' haus max ist", "X max' auto max' Haus max ist "],
    ['de', "x hans' auto hans' haus hans' ball hans ist", "X Hans' auto Hans' Haus Hans' ball Hans ist "],
    ['en', "x friends' house friends' food friends are", "X friends' house friends' food friends are "],
  ];
  for (const [language, typed, wanted] of cases) assert.deepEqual(write(language, typed), { text: wanted, learned: [] });
});

test('German words without the space between them become two words', () => {
  const joined = {
    wirhaben: 'wir haben', michnicht: 'mich nicht', istnicht: 'ist nicht', wirgehen: 'wir gehen', ichkomme: 'ich komme', derhund: 'der Hund',
    dashaus: 'das Haus', unddann: 'und dann', keinezeit: 'keine Zeit', meinemutter: 'meine Mutter', nichtgesehen: 'nicht gesehen', fürimmer: 'für immer',
    kannsehen: 'kann sehen', diesesbuch: 'dieses Buch',
  };
  for (const [typed, wanted] of Object.entries(joined)) assert.equal(write('de', `gut ${typed}`).text, `Gut ${wanted} `);
});

test('German compounds that the dictionary does not contain are kept, also behind a word that is no noun', () => {
  const compounds = [
    'überleben', 'übernehmen', 'überprüfen', 'hierbleiben', 'rausfinden', 'reingehen', 'aufregen', 'nachdenke', 'mitkomme', 'einschläft', 'ausschlafen',
    'fertigmachen', 'saubermachen', 'schiefgehen', 'wohlfühlen', 'zusammenbleiben', 'Schwachkopf', 'Großmaul', 'Vordertür', 'Zwischenprüfungen',
    'fünfundsiebzig', 'selbstgemacht', 'überraschenderweise', 'Eisenwarengeschäft', 'Bauchgefühl', 'Sternenflotte', 'Einkaufsliste', 'Warnlicht',
  ];
  for (const word of compounds) assert.equal(write('de', `gut ${word.toLowerCase()}`).text, `Gut ${word} `);
});

test('two exactly typed words without their space win over more common words, also when one of them is rarer', () => {
  const cases: [Language, string, string][] = [
    ['de', 'hastdu', 'hast du'], ['de', 'dasauto', 'das auto'], ['de', 'heuteabend', 'heute abend'], ['de', 'wasmachst', 'was machst'],
    ['de', 'jedenmorgen', 'jeden morgen'], ['en', 'sallyoffensive', 'Sally offensive'], ['en', 'letsfourteenth', 'lets fourteenth'],
  ];
  for (const [language, typed, wanted] of cases) assert.equal(write(language, `x ${typed}`).text, `X ${wanted} `);
});
