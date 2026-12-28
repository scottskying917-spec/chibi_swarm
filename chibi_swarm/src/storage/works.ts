import { open, readdir, readFile, rm, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import type { Language } from '../contracts/language.ts';
import { ownFolder, standsAt, type Names } from './own-documents.ts';
import { isPlainName } from './place-in.ts';
import { inTurn, pathKey, patiently, writeAll } from './safe-file.ts';
import type { ShownType } from './shown-picture.ts';

/**
 * The pictures and films the models have made, once more in the person's documents, by the project they were made for:
 * the app puts them there itself, so that none is lost with a project and nobody has to be let write anything for it.
 */

const NAMES: Names = { zh: '作品', en: 'Creations', ja: '作品' };
/** The end of a file's name goes by what is in it. */
const ENDS: Readonly<Record<ShownType, string>> = { png: 'png', jpeg: 'jpg', webp: 'webp', gif: 'gif', mp4: 'mp4', webm: 'webm' };
/** So many names of one minute are tried: more than anybody makes in one. */
const NAMES_MOST = 99;
/** So long is the part of a name that comes from the file it was. */
const NAME_LETTERS = 60;

export type Work = { readonly name: string; readonly type: ShownType; readonly bytes: Uint8Array };

/** What a project's own folder in there is called: as the project's, but for a whole disk, which has no name. */
const nameOf = (project: string): string => {
  const name = basename(project);
  return name === '' || !isPlainName(name) ? 'Chibi Swarm' : name;
};

/** The folder with what was made for a project, made where there is none; without one, the folder with all of them. Null: it cannot be there. */
export async function worksFolder(places: readonly string[], language: Language, project: string | null): Promise<string | null> {
  try {
    for (let from = 0; from < places.length; from++) {
      const all = await ownFolder(places.slice(from), NAMES, language);
      if (all === null || project === null) return all;
      const its = join(all, nameOf(project));
      // The folder can be from before nothing more was let into that place.
      if (await standsAt(its).catch(() => false)) return its;
    }
  } catch {
    // A place that does not answer is none.
  }
  return null;
}

const two = (n: number): string => String(n).padStart(2, '0');
/** `2026-12-28 1405 cover`: by when it was made, and then by what the model called it. */
function calledAt(name: string, when: Date): string {
  const own = basename(name, extname(name)).replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim();
  const day = `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())} ${two(when.getHours())}${two(when.getMinutes())}`;
  return `${day} ${[...own].slice(0, NAME_LETTERS).join('').replace(/[. ]+$/, '')}`.trim();
}

/** Whether the very same one is in the folder already, under whatever name: shown again, it is not made again. */
async function isThere(folder: string, { bytes }: Work): Promise<boolean> {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const at = join(folder, entry.name);
    if (!entry.isFile() || (await stat(at).then(({ size }) => size, () => -1)) !== bytes.length) continue;
    if ((await readFile(at).catch(() => null))?.equals(bytes) === true) return true;
  }
  return false;
}

/** Puts one there under a name that is still free: nothing is written over. Whether it is there now. One after the other: two at once would not see that they are the same. */
export const keepWork = (folder: string, work: Work, when: Date): Promise<boolean> => inTurn(pathKey(folder), () => put(folder, work, when));

async function put(folder: string, work: Work, when: Date): Promise<boolean> {
  try {
    if (await isThere(folder, work)) return true;
    const base = calledAt(work.name, when);
    for (let n = 1; n <= NAMES_MOST; n++) {
      const whole = join(folder, `${base}${n === 1 ? '' : ` (${n})`}.${ENDS[work.type]}`);
      const made = await patiently(() => open(whole, 'wx')).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') return null;
        throw error;
      });
      if (made === null) continue;
      const isWhole = await writeAll(made, work.bytes, 0).then(
        () => true,
        () => false,
      );
      await made.close();
      // Half a picture is of no use to anybody.
      if (!isWhole) await rm(whole, { force: true });
      return isWhole;
    }
    return false;
  } catch {
    return false;
  }
}
