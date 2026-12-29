const INITIALS: Partial<Record<string, string>> = {
  b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ', z: 'ㄗ',
  c: 'ㄘ', s: 'ㄙ', '': '',
};
const FINALS: Partial<Record<string, string>> = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ', an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ', i: 'ㄧ', ia: 'ㄧㄚ', io: 'ㄧㄛ', ie: 'ㄧㄝ', iao: 'ㄧㄠ', iu: 'ㄧㄡ',
  ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ', iong: 'ㄩㄥ', u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', ui: 'ㄨㄟ', uan: 'ㄨㄢ', un: 'ㄨㄣ', uang: 'ㄨㄤ', ong: 'ㄨㄥ', ueng: 'ㄨㄥ',
  v: 'ㄩ', ve: 'ㄩㄝ', ue: 'ㄩㄝ', van: 'ㄩㄢ', vn: 'ㄩㄣ',
};
/** Syllables that begin with Y or W, by their final. */
const WHOLE: Partial<Record<string, string>> = {
  yi: 'i', yu: 'v', yue: 've', yuan: 'van', yun: 'vn', you: 'iu', yan: 'ian', yin: 'in', ying: 'ing', yong: 'iong', ya: 'ia', ye: 'ie', yao: 'iao', yang: 'iang', yo: 'io',
  wu: 'u', wa: 'ua', wo: 'uo', wai: 'uai', wei: 'ui', wan: 'uan', wen: 'un', wang: 'uang', weng: 'ueng',
};

/** Zhuyin for a pinyin syllable without its tone, or null for sounds such as "hm". */
export function zhuyinOf(syllable: string): string | null {
  const whole = WHOLE[syllable];
  const [, initial, rest] = whole === undefined ? syllable.match(/^([zcs]h|[bpmfdtnlgkhjqxrzcs]?)(.*)$/) as RegExpMatchArray : ['', '', whole];
  if (rest === 'i' && /^([zcs]h?|r)$/.test(initial)) return INITIALS[initial] as string;
  const final = FINALS[/^[jqx]$/.test(initial) ? rest.replace(/^u/, 'v') : rest];
  return final === undefined ? null : INITIALS[initial] + final;
}
