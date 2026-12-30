import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { KeptPieces, OWN_PIECES_MOST, OwnPiece, type NewPiece } from '../contracts/own-pieces.ts';
import { keptFile } from '../storage/kept-file.ts';
import { inTurn, isUnread, pathKey, readSafely } from '../storage/safe-file.ts';
import { putPicture } from './drawings.ts';
import { unreadName } from './looks.ts';

/**
 * The furniture that was drawn for the person: one file that tells of it, and a folder with the pictures, each called by
 * what is in it. A piece stays until the person deletes it.
 */
export type OwnPieces = {
  /** Reads what is kept: before that there is nothing. */
  load(): Promise<void>;
  /** The newest first. */
  all(): readonly OwnPiece[];
  /** It was not deleted, but its picture is not there now: what is said of it is kept until it is. */
  isMissing(id: string): boolean;
  /** Gives its id, which is that of a kind of furniture; null when it could not be kept. */
  keep(piece: NewPiece): Promise<string | null>;
  /** False: there is none, or it could not be done. */
  remove(id: string): Promise<boolean>;
};

const PICTURE_NAME = /^[0-9a-f]{64}\.webp(\.new)?$/;

export function createOwnPieces({ file, folder, now, newId }: { file: string; folder: string; now(): number; newId(): string }): OwnPieces {
  const nothing: KeptPieces = { v: 1, pieces: [] };
  const kept = keptFile<KeptPieces>(file, KeptPieces, nothing);
  /** The oldest first, as they are in the file. */
  let pieces: readonly OwnPiece[] = [];
  /** Those of the file this app cannot read, or whose picture is not there: they are written back as they were. */
  let strange: readonly unknown[] = [];

  /** One change at a time, each made to what the one before it left. What could not be written is not so. */
  const change = <T>(make: () => Promise<{ pieces?: readonly OwnPiece[]; gives: T }>): Promise<T> =>
    inTurn(`pieces:${pathKey(file)}`, async () => {
      if (isUnread(file)) await read();
      const next = await make();
      if (next.pieces === undefined) return next.gives;
      await kept.write({ v: 1, pieces: [...strange, ...next.pieces] });
      pieces = next.pieces;
      return next.gives;
    });

  async function read(): Promise<void> {
    const found = await readSafely(file, (text) => KeptPieces.parse(JSON.parse(text)));
    // There, and not to be read: what it held is put by before the next change is written over it.
    if (found?.from !== 'file' && !isUnread(file)) await copyFile(file, unreadName(file), constants.COPYFILE_EXCL).catch(() => {});
    const there = new Set((await readdir(folder).catch(() => [])).map((name) => name.toLowerCase()));
    const [sound, odd]: [OwnPiece[], unknown[]] = [[], []];
    for (const one of (found?.value ?? nothing).pieces) {
      const { success, data } = OwnPiece.safeParse(one);
      if (success && there.has(`${data.file}.webp`)) sound.push(data);
      else odd.push(one);
    }
    [pieces, strange] = [sound, odd];
    // What belongs to none any more goes, but only where the file was read and all of it understood, now and ever before.
    const putBy = await readFile(unreadName(file)).then(() => true, (error: NodeJS.ErrnoException) => error.code !== 'ENOENT');
    if (found?.from !== 'file' || odd.length > 0 || putBy) return;
    const wanted = new Set(sound.map((one) => `${one.file}.webp`));
    for (const name of there) if (PICTURE_NAME.test(name) && !wanted.has(name)) await rm(join(folder, name), { force: true }).catch(() => {});
  }

  return {
    load: read,
    all: () => pieces.toReversed(),
    isMissing: (id) => strange.some((one) => (one as { id?: unknown } | null)?.id === id),
    keep: ({ picture, ...its }) =>
      change<string | null>(async () => {
        if (pieces.length >= OWN_PIECES_MOST) return { gives: null };
        const put = await putPicture(folder, picture);
        // It is drawn by the size it says it has: another one would never be shown.
        if (put === null || put.type !== 'webp' || put.width !== its.w || put.height !== its.h) return { gives: null };
        const id = `own_${createHash('sha256').update(newId()).digest('hex').slice(0, 12)}`;
        if (pieces.some((one) => one.id === id)) return { gives: null };
        return { pieces: [...pieces, { id, at: new Date(now()).toISOString(), ...its, file: put.file }], gives: id };
      }).catch(() => null),
    remove: async (id) => {
      const gone = pieces.find((one) => one.id === id);
      if (gone === undefined) return false;
      const done = await change(async () => ({ pieces: pieces.filter((one) => one.id !== id), gives: true })).catch(() => false);
      if (!done) return false;
      return change(async () => {
        if (!pieces.some((one) => one.file === gone.file) && !JSON.stringify(strange).includes(gone.file)) await rm(join(folder, `${gone.file}.webp`), { force: true, maxRetries: 3 }).catch(() => {});
        return { gives: true };
      });
    },
  };
}
