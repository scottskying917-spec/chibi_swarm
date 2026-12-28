import type { ChatRecord } from '../contracts/chat.ts';
import { filesOf, readMarkdown } from './markdown.ts';

/**
 * Whether a conversation tells of a file by this place: in what a model said, in what a teammate was asked or came back
 * with, or among the files that were changed. No other file is read for the page.
 */
export function tellsOfFile(records: readonly ChatRecord[], place: string): boolean {
  /** What each message says: it is kept in pieces, and a teammate is told of anew each time it is further. */
  const said = new Map<string, string>();
  for (const record of records) {
    if (record.type !== 'event') continue;
    const e = record.event;
    if (e.type === 'text') said.set(`text ${e.message}`, (said.get(`text ${e.message}`) ?? '') + e.text);
    if (e.type === 'teammate') {
      said.set(`task ${e.ask}`, e.task);
      said.set(`answer ${e.ask}`, e.answer ?? '');
    }
    if (e.type === 'turn-files' && e.files.some(({ path }) => path === place)) return true;
    if (e.type === 'files-changed' && e.files.some(({ path, inProject }) => inProject && path === place)) return true;
  }
  return [...said.values()].some((words) => words.includes(place) && filesOf(readMarkdown(words)).includes(place));
}
