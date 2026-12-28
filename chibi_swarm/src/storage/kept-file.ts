import { constants } from 'node:fs';
import { copyFile, readFile } from 'node:fs/promises';
import type * as z from 'zod';
import { isMissing, isUnread, lookSafely, patiently, readSafely, writeSafely } from './safe-file.ts';

export type KeptFile<T> = {
  /** What is kept, or the fallback when nothing is, or nothing that reads. */
  read(): Promise<T>;
  /**
   * Throws, with nothing written, when the value is not of the form, and when the file is there but cannot be read just
   * now, or could not be when it was last read: then the value was made of something else than what it holds. What this
   * app cannot read is not lost by it: a file that does not read is put aside first (`unreadName`), also where its spare
   * copy does, and what the form leaves out of a list is written back as it was.
   */
  write(value: T): Promise<void>;
};

/** For what must not be done again: whether what is read is the spare copy, which does not know the last that was done or taken back. */
export type Whence<T> = { look(): Promise<{ readonly value: T; readonly isSpare: boolean }> };

/** What a file held when it could not be read is kept beside it, under this, before anything is written over it. */
export const unreadName = (file: string): string => `${file}.unread`;
/** Puts by what `file` holds. What was put by before stays: this comes under the next number, unless it is the same. Throws where it cannot: then nothing is to be written over it. */
async function putBy(file: string): Promise<void> {
  for (let number = 1; ; number++) {
    const to = number === 1 ? unreadName(file) : `${unreadName(file)}-${number}`;
    try {
      return await patiently(() => copyFile(file, to, constants.COPYFILE_EXCL));
    } catch (error) {
      // Where there is no file there is nothing to put by.
      if (isMissing(error)) return;
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const [now, before] = await Promise.all([readFile(file), readFile(to)]);
      if (now.equals(before)) return;
    }
  }
}

type Fields = Readonly<Record<string, unknown>>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One JSON file of the app's own, held to its form on the way in and on the way out. */
export function keptFile<T>(path: string, schema: z.ZodType<T>, fallback: T): KeptFile<T> & Whence<T> {
  const parse = (text: string): T => schema.parse(JSON.parse(text));
  const good = (text: string): boolean => {
    try {
      parse(text);
      return true;
    } catch {
      return false;
    }
  };
  /** Of each list in the file, by its name, what the form leaves out: another version of the app may know what it is. */
  const leftOut = (text: string): ReadonlyMap<string, readonly unknown[]> => {
    const [raw, read]: [unknown, unknown] = [JSON.parse(text), parse(text)];
    if (!isFields(raw) || !isFields(read)) return new Map();
    const isOut = (name: string, one: unknown): boolean => {
      const alone = schema.safeParse({ ...raw, [name]: [one] });
      return alone.success && ((alone.data as Fields)[name] as readonly unknown[]).length === 0;
    };
    return new Map(
      Object.entries(raw).flatMap(([name, all]) => {
        const those = read[name];
        return Array.isArray(all) && Array.isArray(those) && those.length < all.length ? [[name, all.filter((one) => isOut(name, one))] as const] : [];
      }),
    );
  };
  return {
    read: async () => (await readSafely(path, parse))?.value ?? fallback,
    async look() {
      const held = await readSafely(path, parse);
      return { value: held?.value ?? fallback, isSpare: held?.from === 'backup' };
    },
    async write(value) {
      const next: unknown = schema.parse(value);
      if (isUnread(path)) throw new Error('what is kept was not read yet');
      const { held: there, shut } = await lookSafely(path, leftOut);
      if (shut) throw new Error('what is kept cannot be read just now');
      if (there?.from !== 'file') await putBy(path);
      const whole = isFields(next) ? { ...next, ...Object.fromEntries([...(there?.value ?? [])].map(([name, out]) => [name, [...out, ...((next[name] as readonly unknown[] | undefined) ?? [])]])) } : next;
      await writeSafely(path, `${JSON.stringify(whole, null, 2)}\n`, good);
    },
  };
}
