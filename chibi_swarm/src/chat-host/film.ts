import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isFilm } from '../contracts/chat.ts';
import type { ShownNow } from '../contracts/host.ts';
import { namesFilm, picturesOf, readMarkdown } from '../domain/markdown.ts';
import { readChat } from '../storage/chat-store.ts';
import { pictureAt, pictureWhere } from '../storage/shown-picture.ts';

/** Films that the models tell of by a place nobody else would know, and those that were told of before the app kept films. */

/**
 * The folders in which Grok keeps what it made in these conversations of its own. Its tools have it tell the person of a
 * picture or a film by its place in there and nothing more, as `videos/1.mp4` (seen on 2026-12-25).
 */
export async function grokFolders(env: Readonly<Record<string, string | undefined>>, conversations: readonly string[]): Promise<readonly string[]> {
  const person = env.USERPROFILE ?? env.HOME;
  const home = env.GROK_HOME ?? (person === undefined ? null : join(person, '.grok'));
  if (home === null || conversations.length === 0) return [];
  const root = join(home, 'sessions');
  // One folder for each project, by a name of Grok's own making, and in it one for each conversation.
  const projects = await readdir(root).catch(() => []);
  const all = conversations.flatMap((one) => projects.map((project) => join(root, project, one)));
  const are = await Promise.all(all.map((folder) => stat(folder).then((is) => is.isDirectory(), () => false)));
  return all.filter((_, at) => are[at]);
}

/** What is now in the film a conversation tells of by this place; null: it tells of none by it, or there is none to be played. */
export async function filmNow(root: string, chat: string, place: string, folder: string, env: Readonly<Record<string, string | undefined>>): Promise<ShownNow | null> {
  if (!namesFilm(place)) return null;
  const read = await readChat(root, chat);
  /** What each message says, and which conversation of the vendor's it was said in. */
  const said = new Map<string, { words: string; in: string | null }>();
  let conversation: string | null = null;
  for (const record of read?.records ?? []) {
    if (record.type !== 'event') continue;
    const e = record.event;
    if (e.type === 'text') said.set(e.message, { words: (said.get(e.message)?.words ?? '') + e.text, in: conversation });
    if (e.type === 'session' && e.vendorSession !== null) conversation = e.vendorSession;
  }
  // The page has no say over which files are read: only what the models have shown in it is.
  // Told of more than once, the last is meant: each conversation counts what it makes from one again.
  const telling = [...said.values()].filter(({ words }) => words.includes('](') && picturesOf(readMarkdown(words)).includes(place)).reverse();
  if (telling.length === 0) return null;
  const inThose = async (some: typeof telling): Promise<string | null> => pictureWhere(folder, place, await grokFolders(env, [...new Set(some.flatMap((one) => one.in ?? []))]));
  // An older one of Grok's is meant only where there is none of the project's.
  const whole = (await inThose(telling.slice(0, 1))) ?? (await inThose(telling.slice(1)));
  const found = whole === null ? null : await pictureAt(whole);
  return found === null || !isFilm(found.type) ? null : { type: found.type, bytes: found.bytes };
}
