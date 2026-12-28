import * as z from 'zod';

/** The sentences the person says often and has kept (「常用的話」), to be put into the input with one press. */

/** So many of them, and so long at most. */
export const PHRASES_MOST = 30;
export const PHRASE_MOST = 2000;
/** The ones there are to begin with. */
export const FIRST_PHRASES = ['about', 'sum-up', 'ask-first', 'what-changed'] as const;
export type FirstPhrase = (typeof FIRST_PHRASES)[number];
const isFirst = (id: string): boolean => (FIRST_PHRASES as readonly string[]).includes(id);

/** `words`: null in one that is as it came, which is said in the language of the app. */
export const Phrase = z
  .strictObject({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), words: z.string().max(PHRASE_MOST).refine((words) => words.trim() !== '', 'words that are some').nullable() })
  .refine(({ id, words }) => words !== null || isFirst(id), 'only the ones there are to begin with have words of the app');
export type Phrase = z.infer<typeof Phrase>;
export const Phrases = z
  .array(Phrase)
  .max(PHRASES_MOST)
  .refine((all) => new Set(all.map(({ id }) => id)).size === all.length, 'each once');

/** As it lies on the disk: all of them, so that one the person took away stays away. */
export const KeptPhrases = z.strictObject({ v: z.literal(1), phrases: Phrases });
export type KeptPhrases = z.infer<typeof KeptPhrases>;
export const TO_BEGIN_WITH: KeptPhrases = { v: 1, phrases: FIRST_PHRASES.map((id) => ({ id, words: null })) };
