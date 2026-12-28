import { realpath } from 'node:fs';
import { lstat, readlink } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { pathKey } from './safe-file.ts';

/**
 * Where a path really leads, with every link and junction on the way followed. Throws when there is nothing. (Not the
 * one of `node:fs/promises`, which asks Windows for the last word: a drive letter that stands for a folder on another
 * computer would come back as that computer's address.)
 */
export const whereReally: (path: string) => Promise<string> = promisify(realpath);

/** Where the link that lies there leads, as it says itself and without going there; null when it is no link. Throws when there is nothing. */
export const linkAt = async (path: string): Promise<string | null> => ((await lstat(path)).isSymbolicLink() ? resolve(dirname(path), await readlink(path)) : null);

/** The same of a file, or, when nothing can look behind it, as of a program from the store, its name in the folder it really is in. */
export const realPlace = (file: string): Promise<string> =>
  whereReally(file)
    .catch(async () => join(await whereReally(dirname(file)), basename(file)))
    .catch(() => file);

/** What lies at a path itself. Throws when that cannot be told. */
export const kindAt = (path: string): Promise<'none' | 'link' | 'folder' | 'other'> =>
  lstat(path).then(
    (one) => (one.isSymbolicLink() ? 'link' : one.isDirectory() ? 'folder' : 'other'),
    (error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'none';
      throw error;
    },
  );

/** Whether what lies, or will be made, at `path` is in `root`, with every link on the way that is there followed. Throws when `root` is not there. */
export async function isInside(root: string, path: string): Promise<boolean> {
  const top = await whereReally(root);
  let near = path;
  // The top of a disk that is not there has itself over it.
  while (near !== dirname(near) && (await kindAt(near)) === 'none') near = dirname(near);
  const way = relative(pathKey(top), pathKey(await whereReally(near)));
  return way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !/^(?:[a-z]:|[\\/])/i.test(way));
}
