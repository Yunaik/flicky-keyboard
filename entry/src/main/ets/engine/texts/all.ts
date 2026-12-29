import { DE } from './de';
import { EN } from './en';
import { ES } from './es';
import { FR } from './fr';
import { IT } from './it';
import { NL } from './nl';
import { PT } from './pt';
import type { Texts } from './texts';

/** The languages of the settings and the notices; the keyboard types in more. */
export type InterfaceLanguage = 'en' | 'de' | 'nl' | 'fr' | 'it' | 'es' | 'pt';

const TEXTS: Record<InterfaceLanguage, Texts> = { en: EN, de: DE, nl: NL, fr: FR, it: IT, es: ES, pt: PT };
export const INTERFACE_LANGUAGES = Object.keys(TEXTS) as InterfaceLanguage[];

/** The language of the phone, such as "pt-BR" or "de_CH", or English when the keyboard does not have it. */
export function interfaceLanguage(locale: string): InterfaceLanguage {
  const [code] = locale.toLowerCase().split(/[-_]/);
  return INTERFACE_LANGUAGES.find((language) => language === code) ?? 'en';
}

export function textsFor(locale: string): Texts {
  return TEXTS[interfaceLanguage(locale)];
}
