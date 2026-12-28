import { createHash } from 'node:crypto';
import { copyFile, link, lstat, mkdir, open, readdir, readFile, realpath, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import type { Stats } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import * as z from 'zod';
import { canBeNamed } from '../contracts/chat.ts';
import { CHANGED_BY, FILES_LISTED, type ChangedBy, type FileNow, type FileState, type FileTrouble, type KeptBefore, type Ticked, type Way, type Went } from '../contracts/undo.ts';
import { between, eachOf, hashOf, isInCloud, isSame, keep, keyOf, LIMITS, lookAt, readKept, readWhole, settle, signOf, type Difference, type Kept, type Limits, type Look, type NoLook, type Unread, type Version } from './project-look.ts';
import { inTurn, isBusy, pathKey, patiently, readSafely, writeAll, writeSafely } from './safe-file.ts';

/**
 * What the app keeps of the projects' files so that a turn's changes can be taken back: a folder for each project with
 * what was in its files (`kept`), how they looked from outside at the last look (`seen.json`), and for each turn that
 * changed something which files it was, and from what to what (`turns`). It is written by one process, the chat host.
 *
 * What is in a file at the moment is on the disk under `kept`, and was read back from there, before the file is written
 * over or removed: whatever goes wrong on the way, nothing is lost. How a file is, is found by looking at what is in it,
 * and not remembered: an app that goes down half way tells afterwards which files went back and which did not.
 */

/** So many turns of a project can be taken back, and for so long. */
export const TURNS_KEPT = 10;
export const KEPT_FOR = 14 * 24 * 60 * 60 * 1000;
/** So many of the files a turn changed are put down. */
const FILES_NOTED = 5000;

/** Written from the project's folder and staying inside it. */
const isInside = (path: string): boolean => path !== '' && !/^(?:[\\/]|[A-Za-z]:)/.test(path) && path.split(/[\\/]/).every((part) => part !== '' && part !== '..' && part !== '.');
const Inside = z.string().min(1).max(4000).refine(isInside, 'a path in the project');
const Size = z.number().nonnegative();
const Mark = z.string().max(100);
const KeptVersion = z.union([
  z.strictObject({ hash: z.string().regex(/^[0-9a-f]{64}$/), size: Size, mark: Mark, why: z.null() }),
  z.strictObject({ hash: z.null(), size: Size, mark: Mark, why: z.enum(['big', 'cloud', 'unread']) }),
]);
const TurnFiles = z.strictObject({
  v: z.literal(1),
  chat: z.string(),
  turn: z.number().int().positive(),
  at: z.number(),
  /** `own`: what it is to come forth to is not what the turn left, but what somebody had made of it since, when it was put back over that. */
  files: z.array(z.strictObject({ path: Inside, by: z.enum(CHANGED_BY), was: KeptVersion.nullable(), is: KeptVersion.nullable(), own: z.boolean() })).max(FILES_NOTED),
  made: z.array(Inside),
  gone: z.array(Inside),
});
type TurnFiles = z.infer<typeof TurnFiles>;
type TurnFile = TurnFiles['files'][number];
const Seen = z.strictObject({ v: z.literal(1), files: z.array(z.tuple([z.string(), z.string(), z.string()])) });

/** What was there before a turn. */
export type Before = { readonly kept: 'yes'; readonly look: Look; readonly from: number } | { readonly kept: Exclude<KeptBefore, 'yes'> };
/** A file a turn has changed, as the conversation's record is to have it; `change` null: it is not known, for nothing was kept. */
export type Changed = { readonly path: string; readonly change: 'added' | 'modified' | 'deleted' | null; readonly by: ChangedBy };

export type UndoStore = {
  /** Looks at all of the project and keeps what is in it, for a turn that is about to begin. */
  before(folder: string): Promise<Before>;
  /** That turn never began, or nobody waits for this any more. */
  drop(before: Before): void;
  /** Looks again now that the turn is over, and puts down what is different, or says why it could not look. `by`: who changed a file, by its path from the project. */
  after(folder: string, before: Before & { readonly kept: 'yes' }, of: { readonly chat: string; readonly turn: number }, by: (path: string) => ChangedBy): Promise<readonly Changed[] | NoLook>;
  /** How the files of a turn are now, in the order they were told of; null: nothing is kept of it (any more). */
  now(folder: string, chat: string, turn: number): Promise<readonly FileNow[] | null>;
  /** Puts these files of a turn back, or forth again. `isFree`: whether nobody is at work in the project, asked when it comes to it. Null: nothing is kept of the turn. */
  go(folder: string, chat: string, turn: number, way: Way, ticked: readonly Ticked[], isFree: () => boolean): Promise<Went | 'busy' | null>;
  /** Resolves when no files of the project are being put back. */
  still(folder: string): Promise<void>;
  /** A conversation was taken off this computer. */
  forget(chat: string, folder: string): Promise<void>;
  /** The project was taken out of the app. */
  leave(folder: string): Promise<void>;
  /** What was in the folder `from` is in `to` now: what is kept of its turns is kept of that one, beside what was already. */
  move(from: string, to: string): Promise<void>;
  /** Removes what is kept of projects nothing was asked about for long, and of the others the turns that are too old. */
  tidy(): Promise<void>;
};

type Project = { readonly id: string; readonly root: string; readonly folder: string; kept: Kept | null; unread: Unread; /** The looks of the turns under way. */ readonly open: Set<Look>; going: Promise<unknown> };
/** What is in a file's place now; `else`: a link, or something that is neither a file nor a folder. */
type Here = { readonly is: 'nothing' | 'folder' | 'else' } | { readonly is: 'file'; readonly stats: Stats; readonly version: Version };

/** Stands for what is in a file's place, for the page to say what the person was shown. */
const wordOf = (here: Here): string => (here.is === 'file' ? (here.version.hash ?? here.version.mark) : here.is);
/** The file is not what it was when what is in it was kept. */
class Moved extends Error {}
/** The name of what is in an empty file. */
const EMPTY = hashOf(new Uint8Array());

const isMissing = (error: unknown): boolean => ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '');
const troubleOf = (error: unknown): FileTrouble => (error instanceof Moved ? 'later' : (error as NodeJS.ErrnoException).code === 'ENOSPC' ? 'space' : isBusy(error) ? 'busy' : ['ENOTDIR', 'EEXIST', 'EISDIR', 'ENOTEMPTY'].includes((error as NodeJS.ErrnoException).code ?? '') ? 'blocked' : 'unknown');
const nameOf = (chat: string, turn: number): string => `${chat}.${turn}.json`;
const readTurn = (text: string): TurnFiles => TurnFiles.parse(JSON.parse(text));
const reads = (text: string): boolean => {
  try {
    readTurn(text);
    return true;
  } catch {
    return false;
  }
};
/** What a file is written as before it takes its place: known again by its name, should the app have gone down in between. */
const FRESH = /^\.[0-9a-f]{12}\.chibi-swarm\.tmp$/;

/** What is on the way to a file: folders and nothing else (what is not there yet can still be made), a file where a folder was to be, or something that leads somewhere else. */
async function wayTo(root: string, path: string): Promise<'plain' | 'file' | 'else'> {
  const parts = path.split('/');
  for (let count = 1; count < parts.length; count++) {
    const stats = await lstat(join(root, ...parts.slice(0, count))).catch((error: unknown) => (isMissing(error) ? null : undefined));
    if (stats === null) return 'plain';
    if (stats === undefined || !stats.isDirectory()) return stats?.isFile() === true ? 'file' : 'else';
  }
  return 'plain';
}
const isPlainWay = async (root: string, path: string): Promise<boolean> => (await wayTo(root, path)) === 'plain';

/** What a folder that is not there any more is really called: as much of the way to it as there still is may go by other names, a short one of Windows' or a link's. */
async function goneRoot(folder: string): Promise<string> {
  let [there, rest] = [folder, ''];
  while (dirname(there) !== there) {
    [there, rest] = [dirname(there), join(basename(there), rest)];
    const real = await realpath(there).catch(() => null);
    if (real !== null) return join(real, rest);
  }
  return folder;
}

export function createUndoStore({ root: own, now, limits = LIMITS }: { readonly root: () => string; readonly now: () => number; readonly limits?: Limits }): UndoStore {
  const projects = new Map<string, Project>();

  const idOf = (root: string): string => createHash('sha256').update(pathKey(root)).digest('hex').slice(0, 32);
  async function projectOf(folder: string): Promise<Project> {
    const root = await realpath(folder);
    const id = idOf(root);
    const known = projects.get(id);
    if (known !== undefined) return known;
    const made: Project = { id, root, folder: join(own(), id), kept: null, unread: new Map(), open: new Set(), going: Promise.resolve() };
    projects.set(id, made);
    return made;
  }
  /** The project of this name, or, when nothing was done with it since the app began, one whose `root` is not known. */
  const unopened = (id: string): Project => projects.get(id) ?? { id, root: '', folder: join(own(), id), kept: null, unread: new Map(), open: new Set(), going: Promise.resolve() };
  const maybeGone = (folder: string): Promise<Project> => projectOf(folder).catch(async () => unopened(idOf(await goneRoot(folder))));
  /** Everything done with what is kept of one project takes its turn. */
  const inLine = <T>(project: Project, work: () => Promise<T>): Promise<T> => inTurn(`undo:${project.id}`, work);

  /** What is kept of the project, with its folder there. */
  async function opened(project: Project): Promise<Kept> {
    if (project.kept !== null) return project.kept;
    const folder = join(project.folder, 'kept');
    await mkdir(folder, { recursive: true });
    await mkdir(join(project.folder, 'turns'), { recursive: true });
    const names = await readdir(folder);
    // One that was being written when the app went down.
    await eachOf(names.filter((name) => name.endsWith('.new')), (name) => rm(join(folder, name), { force: true }));
    const kept: Kept = { folder, names: new Set(names.filter((name) => /^[0-9a-f]{64}$/.test(name))) };
    // After a power cut a file can be there by name with nothing in it: it is kept anew where that is still to be had.
    await eachOf([...kept.names].filter((name) => name !== EMPTY), async (name) => {
      if ((await stat(join(folder, name)).catch(() => null))?.size !== 0) return;
      kept.names.delete(name);
      await rm(join(folder, name), { force: true }).catch(() => undefined);
    });
    project.unread = await readFile(join(project.folder, 'seen.json'), 'utf8').then(
      (text) => new Map(Seen.parse(JSON.parse(text)).files.map(([key, sign, hash]) => [key, { sign, hash }])),
      () => new Map(),
    ).catch(() => new Map());
    return (project.kept = kept);
  }
  async function look(project: Project): Promise<Look | NoLook> {
    const seen = await lookAt(project.root, await opened(project), project.unread, limits);
    if (typeof seen === 'string') return seen;
    const { unread } = seen;
    const isAsBefore = unread.size === project.unread.size && [...unread].every(([key, { sign }]) => project.unread.get(key)?.sign === sign);
    project.unread = unread;
    if (!isAsBefore) {
      // Only to be spared reading the files again: when this cannot be written, or is lost, they are.
      const [file, text] = [join(project.folder, 'seen.json'), JSON.stringify({ v: 1, files: [...unread].map(([key, { sign, hash }]) => [key, sign, hash]) } satisfies z.infer<typeof Seen>)];
      await writeFile(`${file}.new`, text).then(() => patiently(() => rename(`${file}.new`, file))).catch(() => undefined);
    }
    return seen.look;
  }

  const turnFile = (project: Project, chat: string, turn: number): string => join(project.folder, 'turns', nameOf(chat, turn));
  const turnOf = async (project: Project, chat: string, turn: number): Promise<TurnFiles | null> => (await readSafely(turnFile(project, chat, turn), readTurn))?.value ?? null;
  const write = (project: Project, record: TurnFiles): Promise<void> => writeSafely(turnFile(project, record.chat, record.turn), JSON.stringify(record), reads);
  async function dropTurn(project: Project, name: string): Promise<void> {
    for (const end of ['', '.bak', '.new', '.bak.new']) await rm(join(project.folder, 'turns', `${name}${end}`), { force: true });
  }
  const turnNames = async (project: Project): Promise<string[]> => (await readdir(join(project.folder, 'turns')).catch(() => [])).filter((name) => name.endsWith('.json'));

  /** Keeps the last turns only, and of what was in files only what one of them, the last look, or a turn under way still needs. */
  async function trim(project: Project): Promise<void> {
    const kept = await opened(project);
    const all: { name: string; record: TurnFiles }[] = [];
    for (const name of await turnNames(project)) {
      const record = (await readSafely(join(project.folder, 'turns', name), readTurn))?.value;
      if (record === undefined) await dropTurn(project, name);
      else all.push({ name, record });
    }
    const last = all.toSorted((a, b) => b.record.at - a.record.at).filter(({ record }, at) => at < TURNS_KEPT && now() - record.at < KEPT_FOR);
    for (const one of all) if (!last.includes(one)) await dropTurn(project, one.name);
    const needed = new Set<string | null>([...project.unread.values()].map(({ hash }) => hash));
    for (const { record } of last) for (const { was, is } of record.files) needed.add(was?.hash ?? null).add(is?.hash ?? null);
    for (const { files } of project.open) for (const { version } of files.values()) needed.add(version.hash);
    await eachOf([...kept.names].filter((name) => !needed.has(name)), async (name) => {
      kept.names.delete(name);
      await rm(join(kept.folder, name), { force: true }).catch(() => undefined);
    });
  }

  /** What is in a file's place now, and what is in it. Throws when that cannot be read. */
  async function hereAt(root: string, path: string): Promise<Here> {
    const place = join(root, path);
    const stats = await lstat(place).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    });
    if (stats === null) return { is: 'nothing' };
    if (!stats.isFile()) return { is: stats.isDirectory() ? 'folder' : 'else' };
    const { size } = stats;
    const mark = `${size}:${stats.mtimeMs}`;
    if (size > limits.file || isInCloud(stats)) return { is: 'file', stats, version: { hash: null, size, mark, why: size > limits.file ? 'big' : 'cloud' } };
    const { bytes, stats: read } = await readWhole(place);
    return { is: 'file', stats: read, version: { hash: hashOf(bytes), size: bytes.length, mark, why: null } };
  }
  /** `later` for one that has come forth to what somebody made of it after the turn, as well: `asLeft` tells the two apart. */
  const stateOf = (file: TurnFile, here: Here): FileState => {
    const state = asLeft(file, here);
    return state === 'changed' && file.own ? 'later' : state;
  };
  const asLeft = ({ was, is }: TurnFile, here: Here): FileState => {
    if (here.is === 'else') return 'later';
    const version = here.is === 'file' ? here.version : null;
    return isSame(version, is) ? 'changed' : isSame(version, was) ? 'back' : 'later';
  };
  /** Why a file cannot be put to how it was, or how it was left: that was not kept, or what is there now could not be. `out`: the folders that are to go with it. */
  const noOf = (path: string, target: Version | null, here: Here, out: readonly string[]): FileTrouble | null =>
    here.is === 'else' || (here.is === 'folder' && target !== null && !out.includes(path)) ? 'blocked' : target !== null && target.hash === null ? target.why : here.is === 'file' && here.version.hash === null ? here.version.why : null;

  async function filesNow(project: Project, { files, made, gone }: TurnFiles): Promise<FileNow[]> {
    // The same as the conversation tells of.
    const listed = files.filter(({ path }) => canBeNamed(path)).slice(0, FILES_LISTED);
    const states = new Map<string, FileNow>();
    await eachOf(listed, async (file) => {
      const { path } = file;
      const here = await hereAt(project.root, path).catch(() => null);
      if (here === null) return void states.set(path, { path, state: 'later', no: 'unread', is: 'unread' });
      const state = stateOf(file, here);
      states.set(path, { path, state, is: wordOf(here), no: (await wayTo(project.root, path)) === 'else' ? 'blocked' : state === 'back' ? noOf(path, file.is, here, gone) : noOf(path, file.was, here, made) });
    });
    return listed.map(({ path }) => states.get(path)!);
  }

  /** Whether a file's place is still as it was when what is in it was kept. */
  async function isStill(root: string, path: string, here: Here): Promise<boolean> {
    const stats = await lstat(join(root, path)).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    });
    return here.is === 'file' ? stats !== null && signOf(stats) === signOf(here.stats) : stats === null;
  }
  /** Puts `bytes` in a file's place: written beside it, on the disk itself, and only then under its name. `sure` throws when the file is not to be written over any more. */
  async function put(root: string, path: string, bytes: Uint8Array, sure: () => Promise<void>): Promise<void> {
    const place = join(root, path);
    await mkdir(dirname(place), { recursive: true });
    const fresh = join(dirname(place), `.${hashOf(Buffer.from(`${path} ${now()}`)).slice(0, 12)}.chibi-swarm.tmp`);
    try {
      const file = await patiently(() => open(fresh, 'wx'));
      try {
        await writeAll(file, bytes, 0);
        await file.sync();
      } finally {
        await file.close();
      }
      await patiently(() => sure().then(() => rename(fresh, place)));
    } catch (error) {
      await patiently(() => rm(fresh, { force: true })).catch(() => undefined);
      throw error;
    }
  }

  async function went(project: Project, record: TurnFiles, way: Way, ticked: readonly Ticked[]): Promise<Went> {
    const { root } = project;
    const kept = await opened(project);
    const not: { path: string; why: FileTrouble }[] = [];
    const ready: { readonly path: string; readonly target: Version | null; readonly here: Here }[] = [];
    const [out, back] = way === 'back' ? [record.made, record.gone] : [record.gone, record.made];
    let isNoted = true;
    const done: string[] = [];
    // What an app that went down half way left beside the files it was at.
    for (const folder of new Set(ticked.filter(({ path }) => record.files.some((one) => one.path === path)).map(({ path }) => dirname(path)))) {
      if (!(await isPlainWay(root, `${folder}/.`))) continue;
      for (const name of await readdir(join(root, folder)).catch(() => [])) if (FRESH.test(name)) await rm(join(root, folder, name), { force: true }).catch(() => undefined);
    }
    // First, what is in each of them now is kept, and what is to be in it is there.
    for (const { path, is: shown } of ticked) {
      const file = record.files.find((one) => one.path === path);
      if (file === undefined) continue;
      const target = way === 'back' ? file.was : file.is;
      const why = await (async (): Promise<FileTrouble | null> => {
        const here = await hereAt(root, path);
        const state = asLeft(file, here);
        if (state === (way === 'back' ? 'back' : 'changed')) {
          // There already: pressed twice, or done by hand.
          done.push(path);
          return null;
        }
        const no = (await wayTo(root, path)) === 'else' ? 'blocked' : noOf(path, target, here, out);
        if (no !== null) return no;
        // Forth again only from how it was before: what came later has no other place it is kept for. And neither way when it is not what the person was shown.
        if (wordOf(here) !== shown || (state === 'later' && way === 'forth')) return 'later';
        if (here.is === 'file' && (here.stats.mode & 0o200) === 0) return 'read-only';
        if (target !== null && (await readKept(kept, target.hash!)) === null) return 'lost';
        if (here.is === 'file') {
          const hash = here.version.hash!;
          // Kept by an earlier look it may be there by name only: a power cut can leave a file with nothing in it.
          if ((await readKept(kept, hash)) === null) {
            kept.names.delete(hash);
            const { bytes } = await readWhole(join(root, path));
            if (hashOf(bytes) !== hash) return 'later';
            await keep(kept, hash, bytes);
            if ((await readKept(kept, hash)) === null) return 'unknown';
          }
          await settle(kept, hash);
        }
        if (state === 'later') {
          file.is = here.is === 'file' ? here.version : null;
          file.own = true;
          isNoted = false;
        }
        ready.push({ path, target, here });
        return null;
      })().catch(troubleOf);
      if (why !== null) not.push({ path, why });
    }
    // What a file is to come back to is on the disk before the file is touched.
    if (!isNoted) await write(project, record);

    const does = async ({ path, target, here }: (typeof ready)[number]): Promise<void> => {
      const why = await (async (): Promise<FileTrouble | null> => {
        if (!(await isPlainWay(root, path)) || (here.is === 'folder' && !(await isStill(root, path, here)))) return 'blocked';
        // Asked right before each try, not once: what makes one wait is a program that is at the file.
        const sure = async (): Promise<void> => {
          if (!(await isStill(root, path, here))) throw new Moved();
        };
        await sure();
        if (target === null) await patiently(() => sure().then(() => rm(join(root, path))));
        else {
          const bytes = await readKept(kept, target.hash!);
          if (bytes === null) return 'lost';
          await put(root, path, bytes, sure);
        }
        return null;
      })().catch(troubleOf);
      if (why === null) done.push(path);
      else not.push({ path, why });
    };
    // A folder can have come in a file's place, or a file in a folder's: room is made before anything is put anywhere.
    for (const one of ready) if (one.target === null) await does(one);
    const left = done.map(keyOf);
    for (const folder of out.toSorted((a, b) => b.length - a.length)) {
      // Only when it is empty. One the turn made may be the person's: it goes only with what was just taken out of it. One the turn took away was put back here.
      const goes = way === 'forth' || left.some((key) => key.startsWith(`${keyOf(folder)}/`));
      if (goes && (await isPlainWay(root, `${folder}/.`))) await rmdir(join(root, folder)).catch(() => undefined);
    }
    for (const one of ready) if (one.target !== null) await does(one);
    if (done.length > 0) for (const folder of back) if (await isPlainWay(root, `${folder}/.`)) await mkdir(join(root, folder), { recursive: true }).catch(() => undefined);
    return { done, not, files: await filesNow(project, record) };
  }

  const order = (by: ChangedBy): number => CHANGED_BY.indexOf(by);
  const store: UndoStore = {
    async before(folder) {
      try {
        const project = await projectOf(folder);
        return await inLine(project, async (): Promise<Before> => {
          const seen = await look(project);
          if (typeof seen === 'string') return { kept: seen };
          project.open.add(seen);
          return { kept: 'yes', look: seen, from: now() };
        });
      } catch (error) {
        return { kept: (error as NodeJS.ErrnoException).code === 'ENOSPC' ? 'space' : 'trouble' };
      }
    },
    drop(before) {
      if (before.kept === 'yes') for (const { open: looks } of projects.values()) looks.delete(before.look);
    },
    async after(folder, before, { chat, turn }, by) {
      const project = await projectOf(folder).catch(() => null);
      // The folder is not there any more, or is another one now.
      if (project === null || !project.open.has(before.look)) {
        store.drop(before);
        return 'trouble';
      }
      return inLine(project, async () => {
        try {
          const seen = await look(project);
          if (typeof seen === 'string') return seen;
          const { files, made, gone } = between(before.look, seen);
          if (files.length === 0) return [];
          const noted = files
            .map((file: Difference) => ({ ...file, by: by(file.path) }))
            .filter(({ path }) => Inside.safeParse(path).success)
            .toSorted((a, b) => order(a.by) - order(b.by) || (keyOf(a.path) < keyOf(b.path) ? -1 : 1));
          await write(project, { v: 1, chat, turn, at: now(), files: noted.slice(0, FILES_NOTED).map(({ path, by: who, was, is }) => ({ path, by: who, was, is, own: false })), made: [...made], gone: [...gone] });
          return noted.map(({ path, was, is, by: who }): Changed => ({ path, by: who, change: was === null ? 'added' : is === null ? 'deleted' : 'modified' }));
        } catch (error) {
          return (error as NodeJS.ErrnoException).code === 'ENOSPC' ? 'space' : 'trouble';
        } finally {
          project.open.delete(before.look);
          await trim(project).catch(() => undefined);
        }
      });
    },
    async now(folder, chat, turn) {
      const project = await projectOf(folder).catch(() => null);
      if (project === null) return null;
      return inLine(project, async () => {
        const record = await turnOf(project, chat, turn);
        return record === null ? null : filesNow(project, record);
      });
    },
    async go(folder, chat, turn, way, ticked, isFree) {
      const project = await projectOf(folder).catch(() => null);
      if (project === null) return null;
      const going = inLine(project, async () => {
        const record = await turnOf(project, chat, turn);
        if (record === null) return null;
        return isFree() ? went(project, record, way, ticked) : 'busy';
      });
      const over = going.catch(() => undefined);
      project.going = Promise.all([project.going, over]);
      return going;
    },
    async still(folder) {
      await (await projectOf(folder).catch(() => null))?.going;
    },
    async forget(chat, folder) {
      const its = await projectOf(folder).catch(() => null);
      await atEach(async (project) => {
        const names = await turnNames(project);
        const gone = names.filter((name) => name.startsWith(`${chat}.`));
        for (const name of gone) await dropTurn(project, name);
        if ((gone.length > 0 || project === its) && gone.length === names.length && project.open.size === 0) await clear(project);
        else if (gone.length > 0) await trim(project);
      });
    },
    async leave(folder) {
      const project = await maybeGone(folder);
      await inLine(project, () => clear(project));
    },
    async move(from, to) {
      const [old, project] = [await maybeGone(from), await projectOf(to)];
      if (old.id === project.id) return;
      await inLine(old, () =>
        inLine(project, async () => {
          await opened(project);
          const placesOf = async (part: 'kept' | 'turns'): Promise<{ name: string; from: string; to: string }[]> => {
            const names = await readdir(join(old.folder, part)).catch((error: unknown) => {
              if (isMissing(error)) return [];
              throw error;
            });
            return names.map((name) => ({ name, from: join(old.folder, part, name), to: join(project.folder, part, name) }));
          };
          // What was in the files stays under the old name as well until the turns are here, too: cut off half way, it is thrown away here for want of a turn, and there it is still.
          await eachOf((await placesOf('kept')).filter(({ name }) => /^[0-9a-f]{64}$/.test(name)), async ({ from: was, to: here }) => {
            const isHere = await link(was, here).then(() => true, (error: NodeJS.ErrnoException) => error.code === 'EEXIST');
            // Not every disk can have one file under two names.
            if (!isHere) await copyFile(was, `${here}.new`).then(() => patiently(() => rename(`${here}.new`, here)));
          });
          await eachOf(await placesOf('turns'), ({ from: was, to: here }) => patiently(() => rename(was, here)));
          await clear(old);
          project.kept = null;
          await trim(project);
        }),
      );
    },
    async tidy() {
      await atEach(async (project) => {
        // By the turns and the last look, not by the folders: dropping a turn makes those new again. For a project still in use this only means that the next look reads its files again.
        const looked = await stat(join(project.folder, 'seen.json')).then(({ mtimeMs }) => mtimeMs, () => 0);
        const turns = await Promise.all((await turnNames(project)).map(async (name) => (await readSafely(join(project.folder, 'turns', name), readTurn))?.value.at ?? 0));
        if (now() - Math.max(looked, ...turns) >= KEPT_FOR && project.open.size === 0) await clear(project);
        else await trim(project);
      });
    },
  };
  return store;

  /** Does this to every project something is kept of, whether it was opened since the app began (then its `root` is known) or not. */
  async function atEach(work: (project: Project) => Promise<void>): Promise<void> {
    for (const id of await readdir(own()).catch(() => [])) {
      // Which of the two it is, is asked when its turn has come: a project may be opened while this waits, and only one may know what is kept of it.
      await inTurn(`undo:${id}`, () => work(unopened(id))).catch(() => undefined);
    }
  }
  /** Removes all that is kept of a project. */
  async function clear(project: Project): Promise<void> {
    project.kept = null;
    project.unread = new Map();
    await rm(project.folder, { recursive: true, force: true });
  }
}
