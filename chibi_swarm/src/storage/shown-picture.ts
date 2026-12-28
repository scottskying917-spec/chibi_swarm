import { open, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, parse, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFilm, type SHOWN_TYPES } from '../contracts/chat.ts';
import { plainLine } from '../contracts/plain-text.ts';
import { namesFilm } from '../domain/markdown.ts';
import { linkAt, whereReally } from './real-place.ts';

/**
 * The pictures and films the models show in the chat, read from where they lie. Only one on this computer is: one on
 * another computer would have Windows sign in there with the person's name before anything of it is seen.
 */

export type ShownType = (typeof SHOWN_TYPES)[number];
export type Found = { /** Where it really lies. */ readonly whole: string; readonly name: string; readonly type: ShownType; readonly bytes: Uint8Array };

/** The heaviest picture that is shown, and the heaviest film, in bytes. */
export const SHOWN_BYTES_MOST = 20_000_000;
export const FILM_BYTES_MOST = 100_000_000;

/** Whether a file's name says it is a picture or a film that can be shown. */
export const namesPicture = (path: string): boolean => /\.(?:png|jpe?g|webp|gif)$/i.test(path) || namesFilm(path);

/** So much of a file says what it is. */
const HEAD_BYTES = 12;
/** What begins as a film does and is none: a picture as telephones take them, and sound alone. */
const NO_FILM = /^(?:avi[fs]|he[iv]|mif1|msf1|M4[ABP] )/;
/** What is in the file, by how it begins, whatever its name says; null: nothing that can be shown. */
export function pictureTypeOf(bytes: Uint8Array): ShownType | null {
  const head = Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.length, HEAD_BYTES)).toString('latin1');
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (head.startsWith('\xff\xd8\xff')) return 'jpeg';
  if (/^GIF8[79]a/.test(head)) return 'gif';
  if (/^RIFF[^]{4}WEBP/.test(head)) return 'webp';
  if (head.startsWith('\x1a\x45\xdf\xa3')) return 'webm';
  return head.slice(4, 8) === 'ftyp' && !NO_FILM.test(head.slice(8)) ? 'mp4' : null;
}

/** The ways a place may be meant: as it stands, or with the marks an address has for spaces and letters of other scripts. */
function meant(written: string): readonly string[] {
  if (/^file:/i.test(written)) {
    try {
      return [fileURLToPath(written)];
    } catch {
      return [];
    }
  }
  let plain = written;
  try {
    plain = decodeURIComponent(written);
  } catch {
    // A name with a percent sign of its own.
  }
  return plain === written ? [written] : [written, plain];
}

/** A place as the shells and the vendors write it, as Windows has it: `/c/work`, `/C:/work`, `~/Downloads`. */
const asWindows = (path: string): string => path.replace(/^\/([A-Za-z])\//, '$1:/').replace(/^\/(?=[A-Za-z]:[\\/])/, '').replace(/^~(?=[\\/])/, () => homedir());

/** Whether a whole path is one of something in a folder, going by the two alone. */
export const isWithin = (folder: string, whole: string): boolean => {
  const within = relative(folder, whole);
  return within !== '' && !isAbsolute(within) && !/^\.\.(?:[\\/]|$)/.test(within);
};
/** Whether a whole path is on a drive of this computer, or in the project wherever that is, and names a file and nothing beside one. */
const mayBeRead = (folder: string, whole: string): boolean => (/^[A-Za-z]:\\/.test(whole) ? !whole.slice(2).includes(':') : isWithin(folder, whole));

/** How many links are followed for one picture. */
const LINKS_MOST = 40;
/**
 * The place with every link on the way to it followed, each only once it is seen where it leads: Windows signs in on
 * another computer as soon as it is asked for anything there. Null when one leads where nothing may be read; throws when
 * there is nothing. `root`: where the project really is.
 */
export async function followed(root: string, whole: string): Promise<string | null> {
  let place = whole;
  for (let links = 0; links <= LINKS_MOST; links += 1) {
    const drive = parse(place).root;
    const names = place.slice(drive.length).split(/[\\/]/).filter((name) => name !== '');
    let [at, onward]: [string, string | null] = [drive, null];
    for (let n = 0; n < names.length && onward === null; n += 1) {
      at = join(at, names[n]!);
      const to = await linkAt(at);
      if (to !== null) onward = resolve(to, ...names.slice(n + 1));
    }
    if (onward === null) return place;
    if (!mayBeRead(root, onward)) return null;
    place = onward;
  }
  return null;
}

/** The whole paths that may be meant by one written from `folder`. */
export const wholesOf = (folder: string, path: string): readonly string[] => meant(path).map((one) => resolve(folder, asWindows(one)));

/**
 * Where a picture or a film that was written as `path` really lies; null when there is none, or none that may be read.
 * `own`: the folders in which the one who wrote it keeps what it makes: meant before the project, where an older one
 * can have the same name.
 */
export async function pictureWhere(folder: string, path: string, own: readonly string[] = []): Promise<string | null> {
  const wholes = [...own, folder].flatMap((from) => wholesOf(from, path));
  for (const whole of new Set(wholes)) {
    if (!mayBeRead(folder, whole)) continue;
    const really = await whereReally(folder).then((root) => followed(root, whole)).catch(() => null);
    if (really !== null) return really;
  }
  return null;
}

/** The picture or the film that lies there; null when there is none that can be shown. */
export async function pictureAt(whole: string): Promise<Found | null> {
  const file = await open(whole, 'r').catch(() => null);
  if (file === null) return null;
  try {
    const is = await file.stat();
    if (!is.isFile()) return null;
    // What a file is says how much of it is read.
    const head = Buffer.alloc(HEAD_BYTES);
    await file.read(head, 0, HEAD_BYTES, 0);
    const type = pictureTypeOf(head);
    const most = type !== null && isFilm(type) ? FILM_BYTES_MOST : SHOWN_BYTES_MOST;
    if (type === null || is.size > most) return null;
    const bytes = await file.readFile();
    return bytes.length > most ? null : { whole, name: plainLine(basename(whole)).slice(0, 200) || 'picture', type, bytes };
  } catch {
    return null;
  } finally {
    await file.close();
  }
}

/** When a file came to where it is, or was last changed: a copy has the time of what it was copied from. 0: it is not there. */
export async function cameAt(path: string): Promise<number> {
  const is = await stat(path).catch(() => null);
  return is === null ? 0 : Math.max(is.mtimeMs, is.birthtimeMs);
}

/** The pictures and films in a folder that came there or were changed since `from`, by their names, the first one first. */
export async function picturesSince(folder: string, from: number): Promise<readonly string[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  const all = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isFile() || !namesPicture(entry.name)) return [];
      const when = await cameAt(join(folder, entry.name));
      return when >= from ? [{ name: entry.name, when }] : [];
    }),
  );
  return all.flat().toSorted((a, b) => a.when - b.when).map((one) => one.name);
}
