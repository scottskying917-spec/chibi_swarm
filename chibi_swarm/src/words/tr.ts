import { isLanguage, LANGUAGE_ENV, LANGUAGE_QUERY, type Language } from '../contracts/language.ts';
import { EN } from './en.ts';
import { JA } from './ja.ts';

/**
 * What the app says, in the person's language. The Chinese in the source is what it says itself; `en.ts` and `ja.ts`
 * have the same in English and in Japanese, looked up by that Chinese. Each has a line for every sentence there is, and
 * none besides.
 *
 * In a sentence of theirs `{0}` is the first value that goes in, wherever it stands there, and `{0|chat|chats}` is one
 * word where that value is 1 and the other where it is not.
 *
 * Where one word of Chinese is two in the others, what stands after `‖` tells which it is: it is never said.
 *
 * What is said when a file is loaded is said in the language of that moment. The page is opened anew where the person
 * takes another one. The processes behind it know theirs before they load anything else, and go on in the words of
 * then with what they said at loading: the page puts what it is told into the language of now (`app-link.ts`).
 */

/** The name each goes by, in itself. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { zh: '繁體中文', en: 'English', ja: '日本語' };
/** As a page and a computer name them. */
export const TAGS: Readonly<Record<Language, string>> = { zh: 'zh-Hant', en: 'en', ja: 'ja' };
export type Words = Readonly<Record<string, string>>;
const WORDS: Readonly<Record<Exclude<Language, 'zh'>, Words>> = { en: EN, ja: JA };

/** What whoever began this told it, by the page's address or in the process's surroundings. */
function told(): Language {
  const { location, process } = globalThis as { readonly location?: { readonly search?: string }; readonly process?: { readonly env?: Readonly<Record<string, string | undefined>> } };
  const said = new URLSearchParams(location?.search ?? '').get(LANGUAGE_QUERY) ?? process?.env?.[LANGUAGE_ENV];
  return isLanguage(said) ? said : 'zh';
}

let now: Language = told();
export const languageNow = (): Language => now;
/** From here on everything is said in that language. */
export function speak(language: Language): void {
  now = language;
}

/** The one for whoever's computer is set to `tag` (`ja-JP`): English where it is none of the three. */
export const languageFor = (tag: string): Language => (/^zh\b/i.test(tag) ? 'zh' : /^ja\b/i.test(tag) ? 'ja' : 'en');

const SLOT = /\{(\d+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g;
/** A sentence without the note that tells it from its like. */
const bare = (key: string): string => key.split('‖', 1)[0]!;
/** Nothing is said for what is not there, as on a page. */
const shown = (value: unknown): string => (value === null || value === undefined || typeof value === 'boolean' ? '' : String(value));
const fill = (sentence: string, values: readonly unknown[]): string =>
  sentence.replace(SLOT, (_, at: string, one: string | undefined, more: string | undefined) => (one === undefined ? shown(values[Number(at)]) : (Number(values[Number(at)]) === 1 ? one : more)!));

const keys = new WeakMap<readonly string[], string>();
/** What a sentence is looked up by: `{0}` where the first value goes in. */
export function keyOf(parts: readonly string[]): string {
  let key = keys.get(parts);
  if (key === undefined) keys.set(parts, (key = parts.map((part, i) => (i === 0 ? part : `{${i - 1}}${part}`)).join('')));
  return key;
}

/** Says what is written in it, in the language of now. */
export function tr(parts: TemplateStringsArray, ...values: readonly unknown[]): string {
  const key = keyOf(parts);
  return fill((now === 'zh' ? undefined : WORDS[now][key]) ?? bare(key), values);
}

/** Whole sentences, one after another; nothing is said for one that is not there. */
export const sentences = (...each: readonly (string | false | null | undefined)[]): string => each.filter((one) => one).join(now === 'en' ? ' ' : '');

/** Names in a row, each in the marks a name stands in. */
export const quotedNames = (names: readonly string[]): string => names.map((name) => tr`「${name}」`).join(now === 'en' ? ', ' : '');

/** A sentence, given in Chinese, in each of the three: to know it by where it may have been said in another. */
export const inAll = (key: string): readonly string[] => [key, EN[key]!, JA[key]!];

/** What each sentence of the other two is in Chinese. */
let back: ReadonlyMap<string, string> | undefined;
/**
 * A name of the app's own that comes out of a file, whatever language it was put there in: a seat of the board, a room,
 * a piece of furniture. In the language of now; and as it is where it is none of the app's, as what the person named.
 */
export function ours(text: string): string {
  if (Object.hasOwn(EN, text)) return now === 'zh' ? text : WORDS[now][text]!;
  back ??= new Map([EN, JA].flatMap((words) => Object.entries(words).map(([key, said]) => [said, key] as const)).reverse());
  const key = back.get(text);
  return key === undefined ? text : now === 'zh' ? bare(key) : WORDS[now][key]!;
}
