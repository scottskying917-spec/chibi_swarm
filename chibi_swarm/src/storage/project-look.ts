import { createHash } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstat, open, readdir, rename, rm, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { patiently, writeAll } from './safe-file.ts';

/**
 * A look at a project's files: what is there, and what is in each, kept in a folder of the app's own under the name of
 * what is in it, so that the same is kept once. Two looks side by side say what changed between them, whoever changed
 * it and with whatever. Nothing here writes into the project.
 */

/** The most files a project can have, the most one of them can hold and the most all of them can, for the app to keep them. */
export const FILES_MOST = 20_000;
export const FILE_MOST = 10 * 1024 * 1024;
export const ALL_MOST = 500 * 1024 * 1024;
/** Left free on the disk, whatever is kept. */
const LEFT_FREE = 1024 * 1024 * 1024;
/** A file changed this shortly before it was read could change again and still have the same time: it is read anew at the next look. */
const JUST_NOW = 3000;
/** Ahead of the clock by more than this, a file's time was given to it and says nothing of when it was written. */
const AHEAD = 60_000;
/** So many files are read at once. */
const AT_ONCE = 8;

/** Not looked into: what programs make by themselves and can make again, and where git and the like keep their own. */
const PASSED_BY: ReadonlySet<string> = new Set(['.git', '.hg', '.svn', 'node_modules', '.venv', 'venv', '__pycache__', '.next', '.nuxt', '.turbo', '.cache', '.parcel-cache', '.gradle', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.tox']);
/** A file with this name says of the folder it is in that all of it can be made again: Rust's `target` has one, and many more. */
const MADE_AGAIN = 'CACHEDIR.TAG';

/** Why what is in a file is not kept: it is too big; it is not on this computer but in the cloud, and looking into it would fetch it; or it could not be read. */
export type Unkept = 'big' | 'cloud' | 'unread';
/** What was in a file at one moment, by the name it is kept under, or why it is not kept. `mark`: its size and time, for telling whether one changed that is not kept. */
export type Version = { readonly hash: string; readonly size: number; readonly mark: string; readonly why: null } | { readonly hash: null; readonly size: number; readonly mark: string; readonly why: Unkept };
export type SeenFile = { readonly path: string; readonly version: Version };
export type Look = {
  /** By `keyOf`. */
  readonly files: ReadonlyMap<string, SeenFile>;
  readonly folders: ReadonlyMap<string, string>;
  /** Of these, and of all that is in them, nothing can be said: they were passed by, are links, or could not be looked into. */
  readonly unseen: ReadonlySet<string>;
};
/** Why a project was not looked at whole. */
export type NoLook = 'many' | 'heavy' | 'space' | 'trouble';

/** One name for one file of a project, however it was written: with `/`, and on Windows in small letters. */
export const keyOf = (path: string): string => (process.platform === 'win32' ? path.replaceAll('\\', '/').toLowerCase() : path);
/** Whether two versions of a file are the same, as far as can be told. */
export const isSame = (one: Version | null, other: Version | null): boolean =>
  one === null || other === null ? one === other : one.hash !== null && other.hash !== null ? one.hash === other.hash : one.mark === other.mark;

type Known = Pick<Stats, 'size' | 'mtimeMs' | 'ctimeMs' | 'ino' | 'blocks'>;
const markOf = ({ size, mtimeMs }: Known): string => `${size}:${mtimeMs}`;
/** What tells a file that was left alone: a program can give a file its old size and time back, but not the time of that. */
export const signOf = ({ size, mtimeMs, ctimeMs, ino }: Known): string => `${size}:${mtimeMs}:${ctimeMs}:${ino}`;
/** Its content is with the cloud and only its name is here: opening it would fetch it. A small file can lie in the file system's own table and take up no room either. */
export const isInCloud = ({ size, blocks }: Known): boolean => size > 4096 && blocks === 0;
export const hashOf = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** Does `work` for each, a few at a time. */
export async function eachOf<T>(all: readonly T[], work: (one: T) => Promise<void>): Promise<void> {
  let next = 0;
  const run = async (): Promise<void> => {
    while (next < all.length) await work(all[next++]!);
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, all.length) }, run));
}

type Found = { readonly files: Map<string, { readonly path: string; readonly stats: Stats }>; readonly folders: Map<string, string>; readonly unseen: Set<string> };
/** All there is in a project; null when that is too much. Throws when the project's folder itself cannot be looked into. */
async function walk(root: string, most: number): Promise<Found | null> {
  const [files, folders, unseen]: [Found['files'], Found['folders'], Found['unseen']] = [new Map(), new Map(), new Set()];
  let count = 0;
  const into = async (at: string): Promise<void> => {
    const entries = await readdir(join(root, at), { withFileTypes: true }).catch((error: unknown) => {
      if (at === '') throw error;
      return null;
    });
    if (entries === null || (at !== '' && entries.some((entry) => entry.name === MADE_AGAIN))) return void unseen.add(keyOf(at));
    count += entries.length;
    if (count > most) return;
    const within: string[] = [];
    await Promise.all(
      entries.map(async (entry) => {
        const path = at === '' ? entry.name : `${at}/${entry.name}`;
        const key = keyOf(path);
        const stats = PASSED_BY.has(entry.name.toLowerCase()) ? null : await lstat(join(root, path)).catch(() => null);
        // Two names that are one here, in a folder that tells `A` from `a`: which of them a change is of could not be said.
        if (stats === null || !(stats.isFile() || stats.isDirectory()) || files.has(key) || folders.has(key)) unseen.add(key);
        else if (stats.isFile()) files.set(key, { path, stats });
        else {
          folders.set(key, path);
          within.push(path);
        }
      }),
    );
    await Promise.all(within.map(into));
  };
  await into('');
  return count > most ? null : { files, folders, unseen };
}

/** What is kept of a project's files, each under the name of what is in it. */
export type Kept = {
  readonly folder: string;
  readonly names: Set<string>;
};
/** Has these bytes kept. */
export async function keep(kept: Kept, hash: string, bytes: Uint8Array): Promise<void> {
  if (kept.names.has(hash)) return;
  const fresh = join(kept.folder, `${hash}.${Math.random().toString(36).slice(2)}.new`);
  try {
    const file = await open(fresh, 'wx');
    try {
      await writeAll(file, bytes, 0);
    } finally {
      await file.close();
    }
    await patiently(() => rename(fresh, join(kept.folder, hash)));
  } catch (error) {
    await rm(fresh, { force: true }).catch(() => undefined);
    throw error;
  }
  kept.names.add(hash);
}
/** Has what is kept under this name reach the disk itself. */
export async function settle(kept: Kept, hash: string): Promise<void> {
  const file = await patiently(() => open(join(kept.folder, hash), 'r+'));
  try {
    await file.sync();
  } finally {
    await file.close();
  }
}
/** What was kept under this name; null when it is not there, or is not what it was: then it goes, so that it is kept anew where that is still to be had. */
export async function readKept(kept: Kept, hash: string): Promise<Uint8Array | null> {
  const place = join(kept.folder, hash);
  const read = await readWhole(place).catch(() => null);
  if (read === null) return null;
  if (hashOf(read.bytes) === hash) return read.bytes;
  kept.names.delete(hash);
  await rm(place, { force: true }).catch(() => undefined);
  return null;
}

/** All that is in a file, and how the file was right after that was read. */
export async function readWhole(path: string): Promise<{ readonly bytes: Uint8Array; readonly stats: Stats }> {
  const file = await open(path, 'r');
  try {
    const bytes = await file.readFile();
    return { bytes, stats: await file.stat() };
  } finally {
    await file.close();
  }
}

/** What is known from the last look of the files that need not be read again: by `keyOf`, how each looked from outside and what was in it. */
export type Unread = ReadonlyMap<string, { readonly sign: string; readonly hash: string }>;

export type Limits = { readonly files: number; readonly file: number; readonly all: number; readonly justNow: number };
export const LIMITS: Limits = { files: FILES_MOST, file: FILE_MOST, all: ALL_MOST, justNow: JUST_NOW };

/**
 * Looks at all of a project and keeps what is in its files. Only those that look different from outside than at the last
 * look are read. Says why not when it is too much; nothing is kept of it then.
 */
export async function lookAt(root: string, kept: Kept, last: Unread, limits: Limits = LIMITS): Promise<{ readonly look: Look; readonly unread: Unread } | NoLook> {
  const found = await walk(root, limits.files);
  if (found === null) return 'many';
  const files = new Map<string, SeenFile>();
  const unread = new Map<string, { sign: string; hash: string }>();
  const toRead: { key: string; path: string; stats: Stats }[] = [];
  let [all, fresh] = [0, 0];
  for (const [key, { path, stats }] of found.files) {
    const { size } = stats;
    const why: Unkept | null = size > limits.file ? 'big' : isInCloud(stats) ? 'cloud' : null;
    if (why !== null) {
      files.set(key, { path, version: { hash: null, size, mark: markOf(stats), why } });
      continue;
    }
    all += size;
    const known = last.get(key);
    if (known !== undefined && known.sign === signOf(stats) && kept.names.has(known.hash)) {
      files.set(key, { path, version: { hash: known.hash, size, mark: markOf(stats), why: null } });
      unread.set(key, known);
      continue;
    }
    fresh += size;
    toRead.push({ key, path, stats });
  }
  if (all > limits.all) return 'heavy';
  if (fresh > 0) {
    const { bavail, bsize } = await statfs(kept.folder);
    if (bavail * bsize < fresh + LEFT_FREE) return 'space';
  }
  const from = Date.now();
  await eachOf(toRead, async ({ key, path, stats: before }) => {
    const read = await readWhole(join(root, path)).catch((error: unknown) => error as NodeJS.ErrnoException);
    if (read instanceof Error) {
      // Gone since it was found, perhaps only for the moment in which a program puts a new one in its place: whether it is there cannot be said. Or another program will not let it be read.
      if (read.code === 'ENOENT') found.unseen.add(key);
      else files.set(key, { path, version: { hash: null, size: before.size, mark: markOf(before), why: 'unread' } });
      return;
    }
    const { bytes, stats } = read;
    if (bytes.length > limits.file) return void files.set(key, { path, version: { hash: null, size: stats.size, mark: markOf(stats), why: 'big' } });
    const hash = hashOf(bytes);
    await keep(kept, hash, bytes);
    files.set(key, { path, version: { hash, size: bytes.length, mark: markOf(stats), why: null } });
    const written = Math.max(stats.ctimeMs, stats.mtimeMs > Date.now() + AHEAD ? 0 : stats.mtimeMs);
    if (bytes.length === stats.size && written < from - limits.justNow) unread.set(key, { sign: signOf(stats), hash });
  });
  return { look: { files, folders: found.folders, unseen: found.unseen }, unread };
}

/** A file that is another than before: what it was and what it is; null: there was none, or is none. */
export type Difference = { readonly path: string; readonly was: Version | null; readonly is: Version | null };
/** What is different between two looks. Of what could not be looked into in one of them nothing is said: a file is not new for having been hidden before. */
export function between(before: Look, after: Look): { readonly files: readonly Difference[]; readonly made: readonly string[]; readonly gone: readonly string[] } {
  const isUnseen = (key: string): boolean => {
    for (let end = key.length; end > 0; end = key.lastIndexOf('/', end - 1)) {
      const upTo = key.slice(0, end);
      if (before.unseen.has(upTo) || after.unseen.has(upTo)) return true;
    }
    return false;
  };
  const files: Difference[] = [];
  for (const [key, { path, version }] of after.files) {
    const was = before.files.get(key)?.version ?? null;
    if (!isSame(was, version) && !isUnseen(key)) files.push({ path, was, is: version });
  }
  for (const [key, { path, version }] of before.files) if (!after.files.has(key) && !isUnseen(key)) files.push({ path, was: version, is: null });
  const only = (these: Look, those: Look): string[] => [...these.folders].flatMap(([key, path]) => (those.folders.has(key) || isUnseen(key) ? [] : [path]));
  return { files, made: only(after, before), gone: only(before, after) };
}
