import * as z from 'zod';
import { plainLine } from './plain-text.ts';

/**
 * A newer one of the app than the one that runs: the little file on the download page that tells of the newest
 * (`latest.json`, written by `tools/update-file.ts`), and how far the app is with putting it in its own place.
 */

/** How a version is written, the app's own and those of the vendors' programs. */
export const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
/** What the program that installs one version is called, on the download page and on this computer. */
export const setupName = (version: string): string => `Chibi-Swarm-Setup-${version}.exe`;
/** No such program is larger, in bytes. */
export const SETUP_MOST = 1024 * 1024 * 1024;
/** So many lines tell what is new, and so long is each at the most. */
export const NEWS_MOST = 8;
const newsOf = (longest: number) => z.array(z.string().min(1).max(longest).refine((text) => plainLine(text) === text, 'one plain line')).min(1).max(NEWS_MOST);
export const News = newsOf(80);
/** The same in the app's other languages. A line of English takes up to twice the letters. */
export const NewsElsewhere = z.object({ en: newsOf(160), ja: News }).partial();
export type NewsElsewhere = z.infer<typeof NewsElsewhere>;

/** Later versions may tell more in it: what is not known here is left out, and not held against it. */
export const Newest = z.object({
  v: z.literal(1),
  version: z.string().regex(VERSION),
  size: z.number().int().positive().max(SETUP_MOST),
  sha512: z.string().regex(/^[0-9a-f]{128}$/),
  news: News,
  // One that cannot be read holds nobody back from the newer one: it is told as it was first written.
  elsewhere: NewsElsewhere.optional().catch(undefined),
});
export type Newest = z.infer<typeof Newest>;

/** Whether `version` is a newer one than `than`. What is no version is newer than nothing, and nothing is newer than it. */
export function isNewer(version: string, than: string): boolean {
  if (!VERSION.test(version) || !VERSION.test(than)) return false;
  const [ours, theirs] = [version, than].map((one) => one.split('.').map(Number));
  const at = ours!.findIndex((part, i) => part !== theirs![i]);
  return at !== -1 && ours![at]! > theirs![at]!;
}

/** Why it did not work: the way there was cut off, what came is not what it is to be, it could not be written down here, or it would not start. */
export const UPDATE_TROUBLES = ['net', 'file', 'disk', 'start'] as const;
export type UpdateTrouble = (typeof UPDATE_TROUBLES)[number];

export type About = { readonly version: string; readonly news: readonly string[]; readonly elsewhere?: NewsElsewhere };
/**
 * `there`: a newer one can be had; `byItself`: the app can put it in its own place, and else the person fetches it.
 * `taking`: it is being fetched, while everything goes on. `ready`: it is on this computer and takes over once the app
 * is closed for it. `failed`: what the person asked for did not work, and can be asked for again.
 */
export type UpdateNow =
  | { readonly is: 'none' }
  | (About & { readonly is: 'there'; readonly byItself: boolean })
  | (About & { readonly is: 'taking'; /** 0 to 100. */ readonly percent: number })
  | (About & { readonly is: 'ready' })
  | (About & { readonly is: 'failed'; readonly why: UpdateTrouble });
export const NO_UPDATE: UpdateNow = { is: 'none' };

/** What looking for a newer one came to. `unknown`: the download page could not be reached, or tells of none. */
export type Looked = 'newer' | 'newest' | 'unknown';
