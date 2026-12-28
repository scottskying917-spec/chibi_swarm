import { lstat, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/** Names that Windows takes for something other than the file they look like: a device, a second stream of a file, one with its last dots or spaces left off. */
const ODD_NAME = /[:<>"|?*]|[. ]$|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;
/** Whether a path has none of those in it. */
export const isPlainName = (path: string): boolean => path.split(/[\\/]/).every((part) => part === '..' || !ODD_NAME.test(part));

/**
 * Where a file written from `folder` really is, from that folder, whatever links lie on the way; null when it is not in
 * it. A file still to be made is where the nearest folder that is there puts it; a link that leads nowhere is not
 * followed any further. Null too for what is there and is no plain file with this one name: what is written to a file
 * with a second name (a hard link) is written there as well, wherever that is.
 */
export async function placeIn(folder: string, path: string): Promise<string | null> {
  const root = await realpath(folder);
  let there = resolve(root, path);
  if (!isPlainName(relative(root, there))) return null;
  let rest = '';
  for (;;) {
    try {
      const from = relative(root, join(await realpath(there), rest));
      if (rest === '') {
        const file = await stat(there);
        if (!file.isFile() || file.nlink > 1) return null;
      }
      return from !== '' && from !== '..' && !from.startsWith(`..${sep}`) && !isAbsolute(from) ? from : null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return null;
      const link = await lstat(there).then(
        () => true,
        () => false,
      );
      if (link || dirname(there) === there) return null;
      rest = join(relative(dirname(there), there), rest);
      there = dirname(there);
    }
  }
}
