import type { Language } from '../contracts/language.ts';
import { languageNow } from '../words/tr.ts';

/**
 * How the models are told which language the person reads: the one the app speaks. All else they are told is English,
 * whatever language that is.
 */
const NAMED: Readonly<Record<Language, string>> = {
  zh: 'plain Traditional Chinese as used in Taiwan (繁體中文)',
  en: 'plain English',
  ja: 'plain, natural Japanese (日本語)',
};
export const personsLanguage = (): string => NAMED[languageNow()];
/** How long the name of a seat is best, in it. */
export const shortName = (): string => (languageNow() === 'en' ? 'one to three short words are best' : 'two to six characters are best');
