import { copyFile, mkdir, open, readdir, readFile, rename, rm, rmdir, stat, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { ChatId, parseChatRecord, parseChatSummary, SHOWN_TYPES, type ChatRecord, type ChatSummary } from '../contracts/chat.ts';
import { branchOf } from '../domain/chat-branch.ts';
import { summaryOf } from '../domain/chat-log.ts';
import { mayHold, searchIn } from '../domain/chat-search.ts';
import { inTurn, pathKey, patiently, readSafely, writeAll, writeSafely } from './safe-file.ts';
import { tr } from '../words/tr.ts';

/**
 * The conversations on disk: a folder each under `root`, named by the conversation's id, holding `record.jsonl` (one
 * record a line, only ever added to but for `moveChat`), `summary.json` (what the list shows, made from the record and made again
 * whenever the record has grown) and the pictures that went with its messages, each under its id. Everything done to one conversation takes its turn: two additions never mix, and a
 * summary is never made from a record that is being added to.
 *
 * One process alone reads and writes them: the one that holds the conversations (`chat-host`). The turns are taken
 * within a process, so the window's process and the main one never open this file; they ask the one that does.
 */

const RECORD = 'record.jsonl';
const SUMMARY = 'summary.json';
const LINE_END = 0x0a;

const folderOf = (root: string, chat: string): string => join(root, ChatId.parse(chat));
const missing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';
/** Whether there is something at `path`. One that cannot be looked at is there. */
const there = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    (error: unknown) => !missing(error),
  );

/**
 * Adds records to the end of a conversation's record. With `durable` it returns only once they are on the disk itself:
 * for what is written down before it is sent. A conversation begins with its `created` record and has only one. Nothing
 * is added to a conversation that is not there, and false is returned then: it was taken off this computer in the
 * meantime. Records of another conversation are the caller's mistake, and throw before anything is written: every
 * record says whose it is. All of them are added or none: when the disk takes only part, or what was added does not
 * reach it, that is taken back out.
 */
export async function appendChat(root: string, chat: string, records: readonly ChatRecord[], durable: boolean): Promise<boolean> {
  const folder = folderOf(root, chat);
  const lines = records.map((record) => {
    const read = parseChatRecord(record);
    if (read.chat !== chat) throw new Error('a record of another conversation');
    return `${JSON.stringify(read)}\n`;
  });
  const begins = records[0]?.type === 'created';
  if (records.slice(1).some((record) => record.type === 'created')) throw new Error('a conversation is created once, by its first record');
  return inTurn(pathKey(folder), async () => {
    if (lines.length === 0) return true;
    const path = join(folder, RECORD);
    let file: FileHandle | null = null;
    // Whether the record holds nothing: this addition made it, or found it empty.
    let hollow = false;
    let failed = true;
    try {
      if (begins) await mkdir(folder, { recursive: true });
      // Only its first record makes the file: anything else is added to a record that is already there, or not at all.
      // (Opened to read and write, not to add to: a file opened only to be added to cannot be cut back on Windows.)
      file = await patiently(() => open(path, 'r+')).catch(async (error: unknown) => {
        if (!missing(error)) throw error;
        if (!begins) return null;
        const made = await patiently(() => open(path, 'wx+'));
        hollow = true;
        return made;
      });
      const size = file === null ? 0 : (await file.stat()).size;
      hollow ||= size === 0;
      if (begins && size > 0) throw new Error('a conversation is created once, by its first record');
      if (file === null || (!begins && size === 0)) {
        failed = false;
        return false;
      }
      // A line cut short by a crash has no end. The next record must start a line of its own, or the two would be read as one bad line.
      const tail = Buffer.alloc(1);
      const cut = size > 0 && ((await file.read(tail, 0, 1, size - 1)).bytesRead !== 1 || tail[0] !== LINE_END);
      try {
        await writeAll(file, Buffer.from((cut ? '\n' : '') + lines.join(''), 'utf8'), size);
        if (durable) await file.sync();
      } catch (error) {
        // Part of it may be in the file, or all of it without having reached the disk: taken back out. Should that fail
        // too, what is left of a part is a line cut short, which reads as none.
        await file.truncate(size).catch(() => undefined);
        throw error;
      }
      failed = false;
      return true;
    } finally {
      try {
        await file?.close();
      } catch (error) {
        // What failed first is what is said: that the record then would not close either adds nothing to it.
        if (!failed) throw error;
      } finally {
        // A conversation that could not be begun leaves nothing behind that would look like one, at whichever step it
        // failed, the closing of its record included: a record with nothing in it is taken away, and its folder when
        // nothing else is in that. A file just made can be locked for a moment, like any other: tried again.
        if (failed && begins) {
          if (hollow) await patiently(() => rm(path, { force: true })).catch(() => undefined);
          await patiently(() => rmdir(folder)).catch(() => undefined);
        }
      }
    }
  });
}

export type ChatRead = {
  records: ChatRecord[];
  /** Lines left out: one cut short by a crash or damaged, one that is another conversation's, a second creation. */
  dropped: number;
  /** How long the record is, in bytes. */
  bytes: number;
};

/** `isWanted`: whether it is to be read at all, by the text as it lies there. */
async function readRecord(root: string, chat: string, isWanted: (text: string) => boolean = () => true): Promise<ChatRead | null> {
  let held: Buffer;
  try {
    held = await readFile(join(folderOf(root, chat), RECORD));
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
  const text = held.toString('utf8');
  if (!isWanted(text)) return null;
  const read: ChatRead = { records: [], dropped: 0, bytes: held.byteLength };
  for (const line of text.split('\n')) {
    if (line === '') continue;
    try {
      const record = parseChatRecord(JSON.parse(line));
      if (record.chat !== chat || (record.type === 'created' && read.records.length > 0)) read.dropped += 1;
      else read.records.push(record);
    } catch {
      read.dropped += 1;
    }
  }
  return read;
}

/** A conversation's record, or null when there is none. A line that does not read, or does not belong, is left out and counted, never fatal. */
export async function readChat(root: string, chat: string): Promise<ChatRead | null> {
  return inTurn(pathKey(folderOf(root, chat)), () => readRecord(root, chat));
}

/** Where in a conversation these words were said (`searchIn`). To hold every line of it to its form takes long: only where the words can be in it at all is that done. */
export async function searchChat(root: string, chat: string, words: string): Promise<ReturnType<typeof searchIn>> {
  const read = await inTurn(pathKey(folderOf(root, chat)), () => readRecord(root, chat, (text) => mayHold(text, words)));
  return searchIn(read?.records ?? [], words);
}

const summaryText = (summary: ChatSummary): string => `${JSON.stringify(parseChatSummary(summary), null, 2)}\n`;
const readSummary = (text: string): ChatSummary => parseChatSummary(JSON.parse(text));
const reads = (text: string): boolean => {
  try {
    readSummary(text);
    return true;
  } catch {
    return false;
  }
};

export type Summarized = {
  /** Null when the record does not read as this conversation. */
  summary: ChatSummary | null;
  /** False when the summary could not be put on disk: it is right all the same, and is made again next time. */
  saved: boolean;
};

/** The same as `summarize`, for one whose turn it already is. */
async function summarizeNow(root: string, chat: string): Promise<Summarized> {
  const read = await readRecord(root, chat);
  const summary = read === null ? null : summaryOf(read.records, read.bytes);
  // Only this conversation's lines were read, so a summary there is, is of this conversation.
  if (summary === null) return { summary: null, saved: false };
  // The summary on disk is only a quicker way to the same answer: failing to keep it must not cost the answer.
  const saved = await writeSafely(join(folderOf(root, chat), SUMMARY), summaryText(summary), reads).then(
    () => true,
    () => false,
  );
  return { summary, saved };
}

/** Makes a conversation's summary again from its record and keeps it. */
export async function summarize(root: string, chat: string): Promise<Summarized> {
  return inTurn(pathKey(folderOf(root, chat)), () => summarizeNow(root, chat));
}

export type ChatList = {
  chats: ChatSummary[];
  /** Folders that look like conversations and gave nothing readable: neither a record nor a summary. */
  unreadable: number;
  /** Summaries made again that could not be kept on disk. */
  unsaved: number;
};

type Listed = { summary: ChatSummary | null; unsaved: boolean; gone: boolean };

/** What the list shows of one conversation, for one whose turn it already is. */
async function listed(root: string, chat: string): Promise<Listed> {
  const folder = join(root, chat);
  const stored = await readSafely(join(folder, SUMMARY), readSummary);
  const held = stored !== null && stored.value.chat === chat ? stored.value : null;
  const bytes = await stat(join(folder, RECORD)).then(
    (found) => found.size,
    () => null,
  );
  // No record to be seen: the summary it had, if any. With nothing at all, it may have been taken off this computer since the folders were listed.
  if (bytes === null) return { summary: held, unsaved: false, gone: held === null && !(await there(folder)) };
  if (held !== null && stored!.from === 'file' && held.bytes === bytes) return { summary: held, unsaved: false, gone: false };
  // A record that cannot be read just now, or no longer reads as this conversation, leaves the summary it had.
  const made = await summarizeNow(root, chat).catch(() => null);
  return { summary: made?.summary ?? held, unsaved: made !== null && made.summary !== null && !made.saved, gone: false };
}

/**
 * Every conversation's summary, the one last used first. A summary made from less than the record now holds, or read
 * from the spare copy, is made again from the record. A conversation whose record no longer reads is listed from the
 * summary it had. One conversation gone wrong never keeps the others from being listed. Each is looked at in one turn
 * of its own: nothing is added to it, and it is not taken off this computer, between reading its summary and its record.
 */
export async function listChats(root: string): Promise<ChatList> {
  const entries = await readdir(root, { withFileTypes: true }).catch((error: unknown) => {
    if (missing(error)) return [];
    throw error;
  });
  const list: ChatList = { chats: [], unreadable: 0, unsaved: 0 };
  for (const entry of entries) {
    if (!entry.isDirectory() || !ChatId.safeParse(entry.name).success) continue;
    try {
      const { summary, unsaved, gone } = await inTurn(pathKey(join(root, entry.name)), () => listed(root, entry.name));
      if (unsaved) list.unsaved += 1;
      if (summary !== null) list.chats.push(summary);
      else if (!gone) list.unreadable += 1;
    } catch {
      list.unreadable += 1;
    }
  }
  list.chats.sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt));
  return list;
}

/** One of the person's, or one a model shows. */
type Picture = { readonly id: string; readonly type: (typeof SHOWN_TYPES)[number] };
/** Where a conversation's picture is: a whole path. */
export const pictureFile = (root: string, chat: string, { id, type }: Picture): string => join(folderOf(root, chat), `${id}.${type}`);

/** Keeps a picture with its conversation. The same one can come again, with a message that is sent once more; another by its name does not take its place, for it is seen where it was sent. */
export async function keepPicture(root: string, chat: string, picture: Picture, bytes: Uint8Array): Promise<void> {
  await inTurn(pathKey(folderOf(root, chat)), async () => {
    const [path, whole] = [pictureFile(root, chat, picture), Buffer.from(bytes)];
    const there = await readFile(path).catch(() => null);
    if (there?.equals(whole) === true) return;
    // The app can have ended before all of it was written.
    if (there !== null && !whole.subarray(0, there.length).equals(there)) throw new Error('another picture has that name');
    const file = await open(path, 'w');
    try {
      await writeAll(file, whole, 0);
    } finally {
      await file.close();
    }
  });
}
/** What is in a conversation's picture; null when it is not there. */
export async function readPicture(root: string, chat: string, id: string): Promise<Uint8Array | null> {
  for (const type of SHOWN_TYPES) {
    const held = await readFile(pictureFile(root, chat, { id, type })).catch(() => null);
    if (held !== null) return new Uint8Array(held);
  }
  return null;
}

/**
 * Has a conversation be of the project its folder is now, and gives its new summary; null: there is no such
 * one. By what the vendors called it goes out of the record with that: they look for a
 * conversation where it was begun, and would not find it from another folder. Whoever leads it next is told what was said.
 *
 * This alone does not add to a record: all of it is written anew beside it and takes its place at once, so that
 * whatever goes wrong it is the one or the other, whole. A line that does not read is left as it is.
 */
export async function moveChat(root: string, chat: string, to: { readonly project: NonNullable<ChatSummary['project']>; readonly folder: string }): Promise<ChatSummary | null> {
  const place = folderOf(root, chat);
  const path = join(place, RECORD);
  return inTurn(pathKey(place), async () => {
    const held = await readFile(path, 'utf8').catch((error: unknown) => {
      if (missing(error)) return null;
      throw error;
    });
    let begun = false;
    const lines = (held ?? '').split('\n').map((line) => {
      const record = recordIn(line);
      if (record?.chat !== chat) return line;
      if (record.type === 'created' && !begun) {
        begun = true;
        return JSON.stringify(parseChatRecord({ ...record, ...to }));
      }
      return record.type === 'event' && record.event.type === 'session' && record.event.vendorSession !== null ? JSON.stringify(parseChatRecord({ ...record, event: { ...record.event, vendorSession: null } })) : line;
    });
    if (!begun) {
      // Its record is gone, or does not say how it began: it is in the list by its summary alone, and goes by that.
      const stored = await readSafely(join(place, SUMMARY), readSummary);
      if (stored === null || stored.value.chat !== chat) return null;
      const summary: ChatSummary = { ...stored.value, ...to, vendorSession: null };
      await writeSafely(join(place, SUMMARY), summaryText(summary), reads);
      await patiently(() => rm(join(place, `${SUMMARY}.bak`), { force: true }));
      return summary;
    }
    const file = await patiently(() => open(`${path}.new`, 'w'));
    try {
      await writeAll(file, Buffer.from(lines.join('\n'), 'utf8'), 0);
      await file.sync();
    } finally {
      await file.close();
    }
    // First the summary, and its spare: one of the old record that is as long as the new one would pass for it, should the app go down here.
    for (const end of ['', '.bak']) await patiently(() => rm(join(place, `${SUMMARY}${end}`), { force: true }));
    await patiently(() => rename(`${path}.new`, path));
    return (await summarizeNow(root, chat)).summary;
  });
}
const recordIn = (line: string): ChatRecord | null => {
  try {
    return parseChatRecord(JSON.parse(line));
  } catch {
    return null;
  }
};

/** The folder in which branches are put together: no conversation can have its name, so that none of it is in a list, and nobody but the app puts anything there. */
const UNDER_WAY = '.branches-under-way';

/**
 * Begins the conversation `to.chat` with all that was said in `from` up to the end of a turn, and gives its summary;
 * null: there is no such turn that is over. It is put together beside the others, its pictures and films copied, and
 * has its name only once all of it is there; where that is another one's already, that fails. The first one is only
 * read, and nothing is added to it meanwhile.
 */
export async function branchChat(root: string, from: string, turn: number, to: { readonly chat: string; readonly at: string }): Promise<ChatSummary | null> {
  const place = folderOf(root, to.chat);
  return inTurn(pathKey(folderOf(root, from)), async () => {
    const read = await readRecord(root, from);
    const summary = read === null ? null : summaryOf(read.records, read.bytes);
    const branch = summary === null ? null : branchOf(read!.records, turn, { ...to, title: summary.title ?? tr`新的對話` });
    if (branch === null) return null;
    const held = Buffer.from(branch.records.map((record) => `${JSON.stringify(parseChatRecord(record))}\n`).join(''), 'utf8');
    const made = summaryOf(branch.records, held.byteLength)!;
    const making = join(root, UNDER_WAY, to.chat);
    try {
      await rm(making, { recursive: true, force: true });
      await mkdir(making, { recursive: true });
      for (const { id, type } of branch.pictures) {
        // One that is not there any more is not to be seen in the first one either.
        await patiently(() => copyFile(pictureFile(root, from, { id, type }), join(making, `${id}.${type}`))).catch((error: unknown) => {
          if (!missing(error)) throw error;
        });
      }
      await writeSafely(join(making, SUMMARY), summaryText(made), reads);
      const file = await patiently(() => open(join(making, RECORD), 'wx'));
      try {
        await writeAll(file, held, 0);
        await file.sync();
      } finally {
        await file.close();
      }
      await patiently(() => rename(making, place));
    } catch (error) {
      await patiently(() => rm(making, { recursive: true, force: true })).catch(() => undefined);
      throw error;
    }
    return made;
  });
}
/** Takes away what is left of branches that were being put together when the app went down. Only before any is begun. */
export async function tidyChats(root: string): Promise<void> {
  await rm(join(root, UNDER_WAY), { recursive: true, force: true });
}

/** Takes a conversation off this computer: its folder and all in it. The vendor's own copy is not touched. */
export async function removeChat(root: string, chat: string): Promise<void> {
  const folder = folderOf(root, chat);
  return inTurn(pathKey(folder), () => rm(folder, { recursive: true, force: true }));
}
