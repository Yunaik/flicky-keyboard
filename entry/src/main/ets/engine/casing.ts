import type { Language } from './languages';
import { LANGUAGES } from './languages';

/** Small letters; Turkish pairs I with ı and İ with i. */
export function lower(text: string, language: Language): string {
  return (LANGUAGES[language].hasDotlessI ? text.replace(/I/g, 'ı').replace(/İ/g, 'i') : text).toLowerCase();
}

export function upper(text: string, language: Language): string {
  return (LANGUAGES[language].hasDotlessI ? text.replace(/i/g, 'İ') : text).toUpperCase();
}

/** Small letters without their accents, to compare words. */
export function withoutAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function capitalize(word: string, language: Language): string {
  return upper(word.charAt(0), language) + word.slice(1);
}

/** What a key writes with shift: a capital, or another letter in scripts without capitals. */
export function shifted(letter: string, language: Language): string {
  return LANGUAGES[language].shifted[letter] ?? upper(letter, language);
}
