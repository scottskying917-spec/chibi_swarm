import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isFilm } from '../contracts/chat.ts';
import { isOfPage, type CameDown, type FileThere } from '../contracts/drawing.ts';
import { cameAt, namesPicture, pictureAt } from '../storage/shown-picture.ts';
import { namesFilm } from '../domain/markdown.ts';

/**
 * Looks for the picture the person is waiting for in their folder for what they download: only between `begin` and
 * `end`, and only for one that came there in between. Nothing in it is changed, and what is there besides is not read.
 */
export type Downloads = {
  begin(): Promise<void>;
  end(): void;
  /** The latest that came and is there whole, but for these; null: none yet. One that Gemini's page gave its name to comes before any other. */
  came(not: readonly FileThere[]): Promise<CameDown | null>;
};

export function createDownloads(folder: string): Downloads {
  /** What was there when it began, and since when; null: nobody waits for one. */
  let before: ReadonlyMap<string, number> | null = null;
  /** How large each was when it was last looked at: one that still grows is not there yet. */
  let sizes = new Map<string, number>();
  const there = async (): Promise<Map<string, number>> => {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const names = entries.filter((one) => one.isFile() && namesPicture(one.name) && !namesFilm(one.name)).map(({ name }) => name);
    return new Map(await Promise.all(names.map(async (name) => [name, await cameAt(join(folder, name))] as const)));
  };
  return {
    async begin() {
      sizes = new Map();
      before = await there();
    },
    end() {
      before = null;
    },
    async came(not) {
      const since = before;
      if (since === null) return null;
      const fresh = [...(await there())].filter(([name, when]) => when > 0 && since.get(name) !== when && !not.some((one) => one.name === name && one.at === when));
      for (const [name, at] of fresh.toSorted(([a, one], [b, other]) => Number(isOfPage(b)) - Number(isOfPage(a)) || other - one)) {
        const size = await stat(join(folder, name)).then((is) => is.size, () => 0);
        const same = size > 0 && sizes.get(name) === size;
        sizes.set(name, size);
        if (!same) return null;
        const found = await pictureAt(join(folder, name));
        // By what is in it: a film can bear a picture's name.
        if (found !== null && found.type !== 'gif' && !isFilm(found.type)) return before === since ? { name, at, bytes: new Uint8Array(found.bytes) } : null;
      }
      return null;
    },
  };
}
