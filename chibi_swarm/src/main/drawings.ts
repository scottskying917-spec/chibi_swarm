import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DRAWINGS_MOST, KeptDrawing, KeptDrawings, type Painter } from '../contracts/drawing.ts';
import { drawnName } from '../domain/looks.ts';
import { pictureSaid, type PictureSaid } from '../domain/picture-size.ts';
import { keptFile } from '../storage/kept-file.ts';
import { inTurn, isUnread, pathKey, patiently, readSafely, writeAll } from '../storage/safe-file.ts';
import { unreadName } from './looks.ts';

/**
 * What was drawn for the person of the characters they gave, with the picture each was drawn of: one file that tells of
 * them, and a folder with the pictures as they came. They stay until the person deletes them. A picture's file is
 * called by what is in it, so that nothing anybody says is ever part of a path.
 */
export type Drawings = {
  /** Reads what is kept: before that there is nothing. */
  load(): Promise<void>;
  /** The newest first. */
  all(): readonly KeptDrawing[];
  /** Gives its id; null when it could not be kept. */
  keep(of: { readonly vendor: Painter; readonly drawn: Uint8Array; readonly given: Uint8Array }): Promise<string | null>;
  /** False: there is none, or it could not be done. */
  remove(id: string): Promise<boolean>;
};

type OnDisk = KeptDrawing['drawn'];
const DRAWN_NAME = /^[0-9a-f]{64}\.(png|jpg|webp)(\.new)?$/;

/** Writes a picture's file into this folder, called by what is in it, unless the very same is there. Null when what came is no picture. */
export async function putPicture(folder: string, bytes: Uint8Array): Promise<(PictureSaid & { readonly file: string }) | null> {
  const said = pictureSaid(bytes);
  if (said === null) return null;
  const its = { ...said, file: createHash('sha256').update(bytes).digest('hex') };
  const path = join(folder, drawnName(its));
  if (!(await readFile(path).catch(() => null))?.equals(bytes)) {
    await mkdir(folder, { recursive: true });
    const written = await open(`${path}.new`, 'w');
    try {
      await writeAll(written, bytes, 0);
      await written.sync();
    } finally {
      await written.close();
    }
    await patiently(() => rename(`${path}.new`, path));
  }
  return its;
}

export function createDrawings({ file, folder, now, newId }: { file: string; folder: string; now(): number; newId(): string }): Drawings {
  const nothing: KeptDrawings = { v: 1, drawings: [] };
  const kept = keptFile<KeptDrawings>(file, KeptDrawings, nothing);
  /** The oldest first, as they are in the file. */
  let drawings: readonly KeptDrawing[] = [];
  /** Those of the file this app cannot read, or whose pictures are not there: they are written back as they were. */
  let strange: readonly unknown[] = [];

  /** One change at a time, each made to what the one before it left. What could not be written is not so. */
  const change = <T>(make: () => Promise<{ drawings?: readonly KeptDrawing[]; gives: T }>): Promise<T> =>
    inTurn(`drawings:${pathKey(file)}`, async () => {
      // Could the file not be read as the app began, it is now: one more is one more beside those that are in it.
      if (isUnread(file)) await read();
      const next = await make();
      if (next.drawings === undefined) return next.gives;
      await kept.write({ v: 1, drawings: [...strange, ...next.drawings] });
      drawings = next.drawings;
      return next.gives;
    });

  const put = async (bytes: Uint8Array): Promise<OnDisk | null> => {
    const its = await putPicture(folder, bytes);
    return its && { file: its.file, type: its.type, bytes: bytes.length };
  };
  const filesOf = (some: readonly KeptDrawing[]): Set<string> => new Set(some.flatMap(({ drawn, given }) => [drawnName(drawn), drawnName(given)]));

  async function read(): Promise<void> {
    const found = await readSafely(file, (text) => KeptDrawings.parse(JSON.parse(text)));
    // There, and not to be read: what it held is put by before the next change is written over it.
    if (found?.from !== 'file' && !isUnread(file)) await copyFile(file, unreadName(file), constants.COPYFILE_EXCL).catch(() => {});
    const there = new Set((await readdir(folder).catch(() => [])).map((name) => name.toLowerCase()));
    const [sound, odd]: [KeptDrawing[], unknown[]] = [[], []];
    for (const one of (found?.value ?? nothing).drawings) {
      const { success, data } = KeptDrawing.safeParse(one);
      if (success && [...filesOf([data])].every((name) => there.has(name))) sound.push(data);
      else odd.push(one);
    }
    [drawings, strange] = [sound, odd];
    // What belongs to none any more goes, but only where the file was read and all of it understood, now and ever before.
    const putBy = await readFile(unreadName(file)).then(() => true, (error: NodeJS.ErrnoException) => error.code !== 'ENOENT');
    if (found?.from !== 'file' || odd.length > 0 || putBy) return;
    const wanted = filesOf(sound);
    for (const name of there) if (DRAWN_NAME.test(name) && !wanted.has(name)) await rm(join(folder, name), { force: true }).catch(() => {});
  }

  return {
    load: read,
    all: () => drawings.toReversed(),
    keep: ({ vendor, drawn, given }) =>
      change<string | null>(async () => {
        if (drawings.length >= DRAWINGS_MOST) return { gives: null };
        const [its, of] = [await put(drawn), await put(given)];
        if (its === null || of === null) return { gives: null };
        const one: KeptDrawing = { id: newId(), vendor, at: new Date(now()).toISOString(), drawn: its, given: of };
        return { drawings: [...drawings, one], gives: one.id };
      }).catch(() => null),
    remove: async (id) => {
      const gone = drawings.find((one) => one.id === id);
      if (gone === undefined) return false;
      const done = await change(async () => ({ drawings: drawings.filter((one) => one.id !== id), gives: true })).catch(() => false);
      if (!done) return false;
      // Its pictures go with it at once, but for one that another drawing has as well: the person wants them gone, and they are large.
      // In turn with the others, for the same picture may just be on its way in again.
      return change(async () => {
        const wanted = filesOf(drawings);
        const others = JSON.stringify(strange);
        for (const { file, ...its } of [gone.drawn, gone.given]) if (!wanted.has(drawnName({ file, ...its })) && !others.includes(file)) await rm(join(folder, drawnName({ file, ...its })), { force: true, maxRetries: 3 }).catch(() => {});
        return { gives: true };
      });
    },
  };
}
