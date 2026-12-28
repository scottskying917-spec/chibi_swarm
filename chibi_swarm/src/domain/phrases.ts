import { PHRASE_MOST, PHRASES_MOST, type FirstPhrase, type Phrase } from '../contracts/phrases.ts';
import { tr } from '../words/tr.ts';

/** What the person's own sentences say, and how the list of them changes. */

const FIRST_WORDS: Readonly<Record<FirstPhrase, string>> = {
  about: tr`用三句話說明這個專案在做什麼`,
  'sum-up': tr`把剛剛說的整理成重點`,
  'ask-first': tr`哪裡看不懂就先問我，不要自己猜`,
  'what-changed': tr`做完後告訴我改了什麼、怎麼確認`,
};
export const phraseWords = ({ id, words }: Phrase): string => words ?? FIRST_WORDS[id as FirstPhrase];

/** Why these words cannot be kept as one more (`among` the ones there are), or in the place of `id`: too long, there already, or there are as many as there can be. Null: they can. */
export function notKept(among: readonly Phrase[], words: string, id: string | null = null): 'long' | 'there' | 'full' | null {
  if (words.trim().length > PHRASE_MOST) return 'long';
  if (among.some((one) => one.id !== id && phraseWords(one) === words.trim())) return 'there';
  return id === null && among.length >= PHRASES_MOST ? 'full' : null;
}

export const withPhrase = (all: readonly Phrase[], id: string, words: string): readonly Phrase[] => [...all, { id, words: words.trim() }];
export const withoutPhrase = (all: readonly Phrase[], id: string): readonly Phrase[] => all.filter((one) => one.id !== id);
/** One with other words. Left as it was, it is not the person's own yet: it goes on in the language of the app. */
export const phraseChanged = (all: readonly Phrase[], id: string, words: string): readonly Phrase[] => all.map((one) => (one.id === id && phraseWords(one) !== words.trim() ? { id, words: words.trim() } : one));
