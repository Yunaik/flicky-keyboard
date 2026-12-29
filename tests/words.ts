import type { WordEntry } from '../scripts/lexicon';

function entries(text: string): WordEntry[] {
  return text.trim().split(/\s+/).map((pair) => {
    const [word, freq] = pair.split(':');
    return { word, freq: Number(freq) };
  });
}

export const ENGLISH = entries(`
the:222 and:215 of:214 to:213 in:210 is:200 I:210 you:200 that:198 it:199 for:197 this:190 with:190
hello:150 help:165 held:140 hero:120 world:170 word:160 would:180 work:175 worked:150 don't:170 can't:160
keyboard:120 typing:115 their:180 there:185 they:188 receive:130 because:175 people:170 tomorrow:140
letter:140 better:165 butter:110 coming:145 iPhone:120 NASA:100 USA:130 London:140 quick:135 brown:130
fox:110 jumps:90 over:180 lazy:100 dog:140 good:180 going:175 what:185 when:182 we:190 he:195 on:195 an:190
damn:1 wont:60 won't:170 separate:125 definitely:125 a:220 at:190 as:192 or:190 are:195
`);

export const GERMAN = entries(`
der:222 die:222 und:220 ich:200 nicht:195 das:215 ist:210 für:195 über:180 schön:140 Haus:160 Tür:130
Schlüssel:110 Straße:137 Strasse:92 Masse:114 Maße:111 Bahn:120 Hof:115 Arbeit:150 Zeit:170 gehen:150 essen:140 Essen:120 haben:180 hatte:170
heute:165 morgen:155 Morgen:140 größer:130 Mädchen:125 zwischen:150 dass:190 fahren:130 Auto:145 zu:200 zum:180
hast:98 Gast:108 Rast:64 Last:65 Lasthofs:60 du:200 Rasen:90 e:150 Kost:100 Kosthofs:60 ma:150 Schiene:90 Maschine:90
`);

export const FRENCH = entries('il:200 ne:210 né:120 été:180 et:215');
export const SPANISH = entries('cómo:190 qué:200');
