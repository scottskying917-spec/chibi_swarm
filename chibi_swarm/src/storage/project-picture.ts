import { mkdir, open, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { kindAt, whereReally } from './real-place.ts';
import { pathKey, patiently, writeAll } from './safe-file.ts';

/** A picture the person had made outside the app, put into their project's folder: beside those the models make. */

/** Where the models put theirs as well (`MAKES` in `domain/team-words.ts`). */
const FOLDER = 'pictures';
/** So many names of one day are tried: more than anybody has made in one. */
const NAMES_MOST = 999;
const two = (n: number): string => String(n).padStart(2, '0');
/** The end of a file's name goes by what is in it. */
const ENDS = { png: 'png', jpeg: 'jpg', webp: 'webp', gif: 'gif' } as const;

/** Takes one away again that was put there just now, and that nothing tells of. */
export const undoPicture = (whole: string): Promise<void> => rm(whole, { force: true }).catch(() => undefined);

/**
 * Puts it there under a name of its own that is still free, and says where: from the project's folder, and whole. What is
 * there is never written over, and nothing is written outside the project: where `pictures` is a link it leads somewhere
 * else, and is left alone. Null: it cannot be put there, for the project's folder is gone or cannot be written in, the
 * disk is full, or something else has that name.
 */
export async function putPicture(folder: string, type: keyof typeof ENDS, bytes: Uint8Array, day: Date): Promise<{ readonly file: string; readonly whole: string } | null> {
  try {
    const into = join(await whereReally(folder), FOLDER);
    // Another one can make it in the same moment: then it is there, and what it is is seen below.
    if ((await kindAt(into)) === 'none')
      await mkdir(into).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      });
    if ((await kindAt(into)) !== 'folder') return null;
    const base = `gemini-web-${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
    // By the name without its end: a second one of that day is the second, whatever form it has.
    const taken = new Set((await readdir(into)).map((name) => name.toLowerCase().replace(/\.[^.]*$/, '')));
    for (let n = 1; n <= NAMES_MOST; n++) {
      if (taken.has(`${base}-${n}`)) continue;
      const name = `${base}-${n}.${ENDS[type]}`;
      const whole = join(into, name);
      const made = await patiently(() => open(whole, 'wx')).catch((error: unknown) => {
        // Somebody has put one there this moment.
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') return null;
        throw error;
      });
      if (made === null) continue;
      const isWhole = await whereReally(whole)
        .then((where) => {
          // The folder was changed for a link between the look and this: it lies somewhere else, and nothing goes there.
          if (pathKey(where) !== pathKey(whole)) throw new Error('elsewhere');
        })
        .then(() => writeAll(made, bytes, 0))
        .then(() => made.sync())
        .then(
          () => true,
          () => false,
        )
        .finally(() => made.close());
      if (isWhole) return { file: `${FOLDER}/${name}`, whole };
      // Half a picture is of no use to anybody.
      await undoPicture(whole);
      return null;
    }
    return null;
  } catch {
    return null;
  }
}
