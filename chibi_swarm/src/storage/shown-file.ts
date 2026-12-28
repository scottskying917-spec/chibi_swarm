import { open, stat, type FileHandle } from 'node:fs/promises';
import { basename, extname, join, relative } from 'node:path';
import type { FileLook } from '../contracts/file-look.ts';
import { isFilm } from '../contracts/chat.ts';
import { plainLine } from '../contracts/plain-text.ts';
import { fileNamed } from '../domain/markdown.ts';
import { holdsSecrets } from '../domain/secret-names.ts';
import { stillPage } from '../domain/still-page.ts';
import { readTable } from '../domain/table-file.ts';
import { isPlainName, placeIn } from './place-in.ts';
import { whereReally } from './real-place.ts';
import { pathKey } from './safe-file.ts';
import { followed, isWithin, pictureTypeOf, SHOWN_BYTES_MOST, wholesOf } from './shown-picture.ts';

/**
 * The files a conversation tells of, to be looked at in the app. Only one that is in the project is read, wherever the
 * links on the way to it lead, and only under the one name it has: the rules a model's own writing goes by (`placeIn`),
 * and those its pictures are read by, so that Windows is asked for nothing on another computer.
 */

/** The heaviest one that is read as words, a table or a page of the web, in bytes. */
export const WORDS_BYTES_MOST = 2_000_000;
export const PDF_BYTES_MOST = 20_000_000;
/** The heaviest one that is still laid out as Markdown. */
const LAID_OUT_MOST = 500_000;
/** So much of a file says what it is. */
const HEAD_BYTES = 4096;

/** Where something in the project really lies, as a whole path and from the project's folder, and what it was called there by whoever wrote it. */
type Place = { readonly whole: string; readonly path: string; readonly said: string };
/** A file in the project, a folder there, or why it is neither. */
export type FileThere = ({ readonly is: 'file' | 'folder' } & Place) | { readonly is: 'outside' } | { readonly is: 'gone' };

/** Where the project's folder really is, as long as that is still `real`; null: it leads somewhere else by now, or nowhere. */
const rootOf = async (folder: string, real: string): Promise<string | null> => {
  const root = await whereReally(folder).catch(() => null);
  return root !== null && pathKey(root) === pathKey(real) ? root : null;
};

/** What lies at a place in the project as somebody wrote it, which may say a line of it too (`a.ts:12`). `real`: where the folder the person chose really is. */
export async function fileThere(folder: string, written: string, real: string): Promise<FileThere> {
  let none: FileThere = { is: 'gone' };
  for (const whole of new Set([written, fileNamed(written) ?? written].flatMap((one) => wholesOf(folder, one)))) {
    // Nothing outside is so much as asked for, and neither is a device or a second stream of a file.
    if (!isWithin(folder, whole)) none = { is: 'outside' };
    else if (isPlainName(relative(folder, whole))) {
      const said = relative(folder, whole);
      const root = await rootOf(folder, real);
      const really = root === null ? undefined : await followed(root, whole).catch(() => undefined);
      if (root === null || really === undefined) continue;
      if (really === null || !isWithin(root, really)) none = { is: 'outside' };
      else if (await stat(really).then((is) => is.isDirectory(), () => false)) return { is: 'folder', whole: really, path: relative(root, really), said };
      else {
        const path = await placeIn(folder, whole).catch(() => null);
        if (path !== null) return { is: 'file', whole: join(root, path), path, said };
        none = { is: 'outside' };
      }
    }
  }
  return none;
}

/** The first bytes of an open file. */
async function headOf(file: FileHandle): Promise<Buffer> {
  const head = Buffer.alloc(HEAD_BYTES);
  return head.subarray(0, (await file.read(head, 0, HEAD_BYTES, 0)).bytesRead);
}

/** How a file of letters of two bytes each begins, and which of the two is the first. */
const wide = (bytes: Buffer): 'utf-16le' | 'utf-16be' | null => ({ fffe: 'utf-16le' as const, feff: 'utf-16be' as const })[bytes.toString('hex', 0, 2)] ?? null;
/** The letters in `bytes`; null: there are none in there that can be read. */
function wordsIn(bytes: Buffer): string | null {
  try {
    const text = new TextDecoder(wide(bytes) ?? 'utf-8', { fatal: true }).decode(bytes);
    return text.includes('\0') ? null : text;
  } catch {
    return null;
  }
}

/** Opens a file that was found in the project, and gives what `see` makes of it; null: it is not there any more, or another lies there by now. */
async function seen<T>({ whole, path }: Place, folder: string, real: string, see: (file: FileHandle, size: number) => Promise<T>): Promise<T | null> {
  const file = await open(whole, 'r').catch(() => null);
  if (file === null) return null;
  try {
    const is = await file.stat({ bigint: true });
    // Between looking where it lies and opening it, a link may have been put on the way.
    const now = (await placeIn(folder, path)) === path && (await rootOf(folder, real)) !== null ? await stat(whole, { bigint: true }) : null;
    return is.isFile() && now?.ino === is.ino && now.dev === is.dev ? await see(file, Number(is.size)) : null;
  } catch {
    return null;
  } finally {
    await file.close();
  }
}

/** What was read of a file: a PDF still with all that is in it. */
export type FileRead = Exclude<FileLook, { is: 'pdf' }> | { readonly is: 'pdf'; readonly name: string; readonly size: number; readonly bytes: Uint8Array<ArrayBuffer> };
/** What there is to show of a file by its place as somebody wrote it; null: there is none. `folder`: the project's; `real`: where that really is. */
export async function lookAt(folder: string, written: string, real: string): Promise<FileRead | null> {
  const there = await fileThere(folder, written, real);
  if (there.is === 'gone') return null;
  if (there.is === 'outside') return { is: 'outside' };
  const name = plainLine(basename(there.whole)).slice(0, 200) || '?';
  if (there.is === 'folder') return { is: 'folder', name };
  if (holdsSecrets(there.said) || holdsSecrets(there.path)) return { is: 'secret', name, size: await stat(there.whole).then(({ size }) => size, () => 0) };
  return seen(there, folder, real, async (file, size): Promise<FileRead> => {
    const as = { name, size };
    const head = await headOf(file);
    const end = extname(there.whole).toLowerCase();
    const isPdf = end === '.pdf' && head.toString('latin1', 0, 5) === '%PDF-';
    const type = pictureTypeOf(head) ?? (end === '.svg' ? 'svg+xml' : null);
    const film = type !== null && type !== 'svg+xml' && isFilm(type);
    if (film || (type === null && !isPdf && head.includes(0) && wide(head) === null)) return { is: 'other', ...as };
    const most = isPdf ? PDF_BYTES_MOST : type === null || type === 'svg+xml' ? WORDS_BYTES_MOST : SHOWN_BYTES_MOST;
    if (size > most) return { is: 'heavy', ...as };
    const bytes = await file.readFile();
    // It may have been written on since.
    if (bytes.length > most) return { is: 'heavy', ...as };
    if (isPdf) return { is: 'pdf', bytes: new Uint8Array(bytes), ...as };
    if (type !== null) return { is: 'picture', type, bytes: new Uint8Array(bytes), ...as };
    const text = wordsIn(bytes);
    if (text === null) return { is: 'other', ...as };
    if (end === '.csv' || end === '.tsv') return { is: 'table', table: readTable(text, end === '.tsv'), ...as };
    if (end === '.html' || end === '.htm') return { is: 'page', html: stillPage(text), ...as };
    return { is: (end === '.md' || end === '.markdown') && size <= LAID_OUT_MOST ? 'words' : 'text', text, ...as };
  });
}
