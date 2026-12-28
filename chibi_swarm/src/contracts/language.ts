/** The languages the app can be used in. What it says in each is in `src/words`. */
export const LANGUAGES = ['zh', 'en', 'ja'] as const;
export type Language = (typeof LANGUAGES)[number];
export const isLanguage = (one: unknown): one is Language => LANGUAGES.some((language) => language === one);
/** Where the language is told to what is begun: the page's address, and a process's own surroundings. */
export const LANGUAGE_QUERY = 'language';
export const LANGUAGE_ENV = 'CHIBI_SWARM_LANGUAGE';
