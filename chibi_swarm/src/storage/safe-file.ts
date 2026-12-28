import { copyFile, mkdir, open, readFile, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

/** Whether there is no such file: anything else that keeps one from being read says that it is there. */
export const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';

/** Whether another program has a file just then, so that it is worth another try. */
export const isBusy = (error: unknown): boolean => ['EPERM', 'EBUSY', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '');

/**
 * On Windows a file another program has just looked at (a virus scanner, the indexer) cannot be replaced, or opened to
 * be written, for a moment: tried again a few times, a little later each time. `passes`: whether what went wrong may be over soon.
 */
export async function patiently<T>(work: () => Promise<T>, passes: (error: unknown) => boolean = isBusy): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await work();
    } catch (error) {
      if (tries >= 5 || !passes(error)) throw error;
      await wait(20 * (tries + 1));
    }
  }
}

/** Has what was written to `file` reach the disk itself. */
async function flush(file: string): Promise<void> {
  const written = await open(file, 'r+');
  try {
    await written.sync();
  } finally {
    await written.close();
  }
}

/** One name for one file or folder, however its path was written: whole, and on Windows in small letters, where `A` and `a` name the same one. */
export const pathKey = (path: string): string => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path));

/** The spare copy that is kept beside a file. */
export const backupName = (file: string): string => `${file}.bak`;

/** What of an open file `writeAll` uses. */
type Written = { write(data: Uint8Array, offset: number, length: number, position: number): Promise<{ bytesWritten: number }> };

/**
 * Writes all of `data` into an open file, from `position` on. One write can take only part of what it was given: the
 * rest is given again, and a write that takes nothing is a failure, not something to try forever.
 */
export async function writeAll(file: Written, data: Uint8Array, position: number): Promise<void> {
  for (let done = 0; done < data.byteLength; ) {
    const { bytesWritten } = await file.write(data, done, data.byteLength - done, position + done);
    if (!(bytesWritten > 0)) throw new Error('nothing more of what was written was taken');
    done += bytesWritten;
  }
}

/** What is being done under each key just now: the next thing asked under the same key waits for it. */
const busy = new Map<string, Promise<void>>();

/**
 * Runs `work` once everything asked earlier under the same `key` is over, whether that worked or not. Within this
 * process only: that one process writes is the app's own doing (it runs once; a second start hands over to the first;
 * and of its processes one alone holds each kind of file). `work` must not ask for a turn under its own key: it would
 * wait for itself.
 */
export function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (busy.get(key) ?? Promise.resolve()).then(work);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  busy.set(key, settled);
  void settled.then(() => {
    if (busy.get(key) === settled) busy.delete(key);
  });
  return run;
}

/**
 * Puts `text` in `file` so that if the app goes down at any moment, `file` holds either what it held or `text`,
 * whole: the new text is written beside it, reaches the disk, and only then takes its place. Two writes of one file
 * take their turns, in the order they were asked for, and the folder is made when it is not there. What it held is kept beside it as `<file>.bak`, but only when `good` says it reads: a file gone bad
 * must not take the place of the last good copy. If the machine itself loses power, whether the last change of names
 * had reached the disk is the file system's affair; the spare copy is for then.
 *
 * The two files it writes beside `file` have fixed names, so that one left behind by a crash is written over by the
 * next write and none pile up. That holds only while one process writes a given file, which is the rule here.
 */
export function writeSafely(file: string, text: string, good: (held: string) => boolean): Promise<void> {
  return inTurn(`write:${pathKey(file)}`, async () => {
    await mkdir(dirname(file), { recursive: true });
    const held = await patiently(() => readFile(file, 'utf8')).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    });
    if (held === text) return;
    if (held !== null && good(held)) {
      // A copy, not a move: `file` stays in place the whole time. A copy cut short spoils only the spare's own spare.
      await patiently(() => copyFile(file, `${file}.bak.new`));
      await patiently(() => flush(`${file}.bak.new`));
      await patiently(() => rename(`${file}.bak.new`, backupName(file)));
    }
    const fresh = await patiently(() => open(`${file}.new`, 'w'));
    try {
      await fresh.writeFile(text, 'utf8');
      await fresh.sync();
    } finally {
      await fresh.close();
    }
    await patiently(() => rename(`${file}.new`, file));
  });
}

export type Held<T> = { value: T; from: 'file' | 'backup' };
/** As `readSafely`, and `shut`: whether one that was to be read is there and cannot be read just now, so that nobody knows what it holds. */
export async function lookSafely<T>(file: string, read: (text: string) => T): Promise<{ readonly held: Held<T> | null; readonly shut: boolean }> {
  let shut = false;
  for (const [path, from] of [[file, 'file'], [backupName(file), 'backup']] as const) {
    const text = await patiently(() => readFile(path, 'utf8'), (error) => !isMissing(error)).catch((error: unknown) => {
      shut ||= !isMissing(error);
      return null;
    });
    if (text === null) continue;
    try {
      return { held: { value: read(text), from }, shut };
    } catch {
      // Gone bad, or of another version: the next one.
    }
  }
  return { held: null, shut };
}

/** The files that were shut when they were last read. */
const unread = new Set<string>();
/** Whether what was last read of a file is not what it holds, for it could not be read: nothing made of that may be written over it before it was read once. */
export const isUnread = (file: string): boolean => unread.has(pathKey(file));

/** What `file` holds as `read` makes of it; when it is missing, cannot be read or `read` throws, the same of the copy kept beside it; else null. */
export async function readSafely<T>(file: string, read: (text: string) => T): Promise<Held<T> | null> {
  const { held, shut } = await lookSafely(file, read);
  if (shut) unread.add(pathKey(file));
  else unread.delete(pathKey(file));
  return held;
}
