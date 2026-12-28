import type { Language } from '../contracts/language.ts';

/**
 * The two round types of the page are made for Taiwan: their 「、」 and 「。」 stand in the middle of the line, and their
 * “ ”, ‘ ’, … and — are as wide as a character. In Japanese the first two stand at the foot of the line, and in English
 * the others are as narrow as letters: there they are taken out of a type of Windows's own, and all else stays as it
 * is. Where there is none of those on the computer, the marks are the round types' own.
 */
const JAPANESE = [['Yu Gothic UI Regular', 'YuGothicUI-Regular', 'Meiryo UI', 'Meiryo'], ['Yu Gothic UI Bold', 'YuGothicUI-Bold', 'Meiryo UI Bold', 'Meiryo Bold'], ['Yu Gothic UI Semibold', 'YuGothicUI-Semibold', 'Meiryo UI', 'Meiryo']] as const;
const ENGLISH = [['Segoe UI', 'SegoeUI'], ['Segoe UI Bold', 'SegoeUI-Bold'], ['Segoe UI Semibold', 'SegoeUI-Semibold']] as const;
const MARKS: Readonly<Record<Language, { readonly marks: string; readonly from: readonly (readonly string[])[] } | null>> = {
  zh: null,
  en: { marks: 'U+2013-2014, U+2018-2019, U+201C-201D, U+2026', from: ENGLISH },
  ja: { marks: 'U+3001-3002, U+FF0C, U+FF0E', from: JAPANESE },
};
/** The round types, in the order of the names above. */
const FACES = [{ family: 'GenSenRounded2 TW', weight: '400' }, { family: 'GenSenRounded2 TW', weight: '700' }, { family: 'jf-openhuninn', weight: '400' }] as const;

export function marksIn(language: Language): void {
  const own = MARKS[language];
  if (own === null) return;
  FACES.forEach(({ family, weight }, i) => document.fonts.add(new FontFace(family, own.from[i]!.map((name) => `local("${name}")`).join(', '), { weight, unicodeRange: own.marks })));
}
