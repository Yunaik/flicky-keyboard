import { readFileSync } from 'node:fs';
import type { Language } from '../entry/src/main/ets/engine/languages';
import { TEXT_FIELD, Session } from '../entry/src/main/ets/engine/session';
import { libraryOf } from '../tests/library';
import { native } from '../tests/native';
import { wordFile } from './word-files';

/** Lower-case typing and the text that swipes to the right should make of it. */
const SENTENCES: Partial<Record<Language, [string, string][]>> = {
  en: [
    ['i dont thnik thats a good idae', "I don't think that's a good idea"],
    ['can yuo send me teh adress tomorow', 'Can you send me the address tomorrow'],
    ['we definately recieved yoir mesage yesterdau', 'We definitely received your message yesterday'],
    ['becuase of the wether the trian was delayd', 'Because of the weather the train was delayed'],
    ['let me knwo wehn you are redy', 'Let me know when you are ready'],
    ['its alot of wrok but its worht it', "It's a lot of work but it's worth it"],
    ['please chekc the documnet befroe friday', 'Please check the document before Friday'],
    ['im going to lodnon in janury', "I'm going to London in January"],
    ['she cant come becasue shes sick', "She can't come because she's sick"],
    ['hwo are yuo doign today', 'How are you doing today'],
  ],
  de: [
    ['ich komme heute etwas spater nach hause', 'Ich komme heute etwas später nach Hause'],
    ['kannst du mir bitte die adrese schciken', 'Kannst du mir bitte die Adresse schicken'],
    ['wir trefen uns morgen um acht am bahnhof', 'Wir treffen uns morgen um acht am Bahnhof'],
    ['das wetetr ist heute sehr schon', 'Das Wetter ist heute sehr schön'],
    ['viele grusse aus munchen', 'Viele Grüße aus München'],
    ['ich habe den schlussel vergesen', 'Ich habe den Schlüssel vergessen'],
    ['die strasse ist wegen einer baustelle gesperrt', 'Die Straße ist wegen einer Baustelle gesperrt'],
    ['haustur und kuchentisch sind neu', 'Haustür und Küchentisch sind neu'],
    ['er hat mir gestren geschriben', 'Er hat mir gestern geschrieben'],
    ['nachste woche habe ich urlaub', 'Nächste Woche habe ich Urlaub'],
  ],
};

function dictionary(language: Language): ArrayBuffer {
  return new Uint8Array(readFileSync(wordFile(`${language}.dict`))).buffer;
}

const openStart = performance.now();
const session = new Session(native, libraryOf({ en: dictionary('en'), de: dictionary('de') }, {}), [], { learned: () => {}, committed: () => {} });
console.log(`both dictionaries opened in ${(performance.now() - openStart).toFixed(1)} ms`);

for (const [language, sentences] of Object.entries(SENTENCES) as [Language, [string, string][]][]) {
  session.setLanguage(language);
  const times: number[] = [];
  let right = 0;
  let total = 0;
  for (const [typed, wanted] of sentences) {
    let text = '';
    session.start('', TEXT_FIELD);
    for (const word of typed.split(' ')) {
      for (const letter of word) session.type(letter, null);
      const start = performance.now();
      session.options();
      times.push(performance.now() - start);
      const { deleteBefore, insert } = session.swipeRight();
      const before = `${text}${word}`;
      text = before.slice(0, before.length - deleteBefore) + insert;
    }
    const got = text.trimEnd().split(' ');
    const want = wanted.split(' ');
    total += want.length;
    right += want.filter((word, i) => got[i]?.toLowerCase() === word.toLowerCase()).length;
    if (got.join(' ').toLowerCase() !== wanted.toLowerCase()) console.log(`  typed  ${typed}\n  got    ${got.join(' ')}\n  wanted ${wanted}`);
  }
  times.sort((a, b) => a - b);
  const at = (share: number): string => times[Math.floor((times.length - 1) * share)].toFixed(2);
  console.log(`${language}: ${right} of ${total} words right; correction p50 ${at(0.5)} p95 ${at(0.95)} max ${at(1)} ms`);
}
