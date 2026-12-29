import type { Language, Library } from '../entry/src/main/ets/engine/languages';

/** A library of dictionaries in memory; a language without one cannot be used. */
export function libraryOf(dictionaries: Partial<Record<Language, ArrayBuffer>>, pairs: Partial<Record<Language, ArrayBuffer>>): Library {
  return {
    has: () => true,
    dictionary: (language) => {
      const dictionary = dictionaries[language];
      if (dictionary === undefined) throw new Error(`no words for ${language}`);
      return dictionary;
    },
    pairs: (language) => pairs[language] ?? null,
    characters: (language) => { throw new Error(`no characters for ${language}`); },
  };
}
