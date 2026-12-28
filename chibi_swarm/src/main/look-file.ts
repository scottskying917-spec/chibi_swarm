import { randomUUID } from 'node:crypto';
import { open, rename, rm, stat } from 'node:fs/promises';
import { LaterLookFile, LOOK_FILE_MOST, LOOK_FILE_VERSION, LookFile, NewPicture, PictureOfLater, type GivenLook, type Look, type LookGiven, type LookSlot, type LookTaken, type PictureInFile } from '../contracts/looks.ts';
import { lookFileName, slotsOf, standsIn } from '../domain/looks.ts';
import { pictureSaid } from '../domain/picture-size.ts';
import { webpPlain } from '../domain/webp-plain.ts';
import { isMissing, patiently } from '../storage/safe-file.ts';

/**
 * A look of the person's as one file they can give to somebody else, and one they were given. What goes out is how it
 * looks and nothing else; what comes in is a stranger's, and nothing of it is taken before all of it has been held to
 * the form.
 */

/** What is in the file of this look, and how many of its pictures are not, for they cannot be read any more. Null when none of it standing is left. */
export async function lookFileText({ name, nature, made, pictures }: Look, bytesOf: (file: string) => Promise<Uint8Array | null>): Promise<{ readonly text: string; readonly without: number } | null> {
  const out: Partial<Record<LookSlot, PictureInFile>> = {};
  let without = 0;
  for (const slot of slotsOf(pictures)) {
    const its = pictures[slot];
    if (its === undefined) continue;
    const { file, ...figure } = its;
    const kept = await bytesOf(file);
    const plain = kept === null ? null : webpPlain(kept);
    if (plain === null) without++;
    else out[slot] = { ...figure, webp: Buffer.from(plain).toString('base64') };
  }
  if (!standsIn(out)) return null;
  return { text: JSON.stringify({ kind: 'chibi-look', v: LOOK_FILE_VERSION, name, ...(nature !== undefined && { nature }), ...(made !== undefined && { made }), pictures: out } satisfies LookFile), without };
}

/** A picture out of the file, ready to be kept: a WebP of exactly the size it is said to have. Null for anything else. */
function pictureFrom({ webp, ...figure }: PictureInFile): NewPicture | null {
  const given = Buffer.from(webp, 'base64');
  // What is no base64 is passed over in silence there: written back, it is another text.
  if (given.toString('base64') !== webp) return null;
  const bytes = webpPlain(given);
  const said = bytes === null ? null : pictureSaid(bytes);
  if (said === null || said.width !== figure.w || said.height !== figure.h) return null;
  return NewPicture.safeParse({ ...figure, bytes }).data ?? null;
}

/** More marks of its form than any look has, by far: such a text would keep the app busy for many seconds only to be none. */
const MARKS_MOST = 100_000;
function isTooBusy(text: string): boolean {
  let marks = 0;
  for (let at = 0; at < text.length; at++) {
    const sign = text.charCodeAt(at);
    // `,` `[` `{`
    if ((sign === 0x2c || sign === 0x5b || sign === 0x7b) && ++marks > MARKS_MOST) return true;
  }
  return false;
}

/** What a file's text gives; null when it is no look. Of one that a later version of the app wrote, what is known here is taken, and the rest left out. */
export function lookFrom(text: string): GivenLook | null {
  if (isTooBusy(text)) return null;
  let said: unknown;
  try {
    said = JSON.parse(text);
  } catch {
    return null;
  }
  const file = LookFile.safeParse(said).data;
  const later = file === undefined ? LaterLookFile.safeParse(said).data : undefined;
  const from = file ?? later;
  if (from === undefined) return null;
  const pictures: Partial<Record<LookSlot, NewPicture>> = {};
  for (const slot of slotsOf((file ?? later!).pictures)) {
    const its = file === undefined ? PictureOfLater.safeParse(later!.pictures[slot]).data : file.pictures[slot];
    const picture = its === undefined ? null : pictureFrom(its);
    if (picture !== null) pictures[slot] = picture;
    else if (file !== undefined && its !== undefined) return null;
  }
  return standsIn(pictures) ? { name: from.name, pictures, ...(from.nature !== undefined && from.nature !== '' && { nature: from.nature }), ...(from.made !== undefined && { made: from.made }) } : null;
}

/** The text of a file the person chose; null when it is none that could be a look, which is seen before it is read. */
async function textOf(path: string): Promise<string | null> {
  const file = await open(path, 'r');
  try {
    const about = await file.stat();
    return about.isFile() && about.size <= LOOK_FILE_MOST ? await file.readFile('utf8') : null;
  } finally {
    await file.close();
  }
}

/** Has the person say where the file is to go (`choose`, given the name proposed), and writes it there. Where some of its pictures cannot be read it is written, but over nothing: what is there may have them all. */
export async function giveLook(look: Look, bytesOf: (file: string) => Promise<Uint8Array | null>, choose: (name: string) => Promise<string | null>, lacks = 0): Promise<LookGiven> {
  // Before they are asked: the person may take their time, and the look be another by then.
  const goes = await lookFileText(look, bytesOf);
  if (goes === null) return 'failed';
  const without = goes.without + lacks;
  const path = await choose(lookFileName(look.name));
  if (path === null) return 'cancelled';
  try {
    if (without > 0 && (await stat(path).then(() => true, (error: unknown) => !isMissing(error)))) return 'failed';
    // Written beside it as a whole, and only then in its place. It is the person's own folder: nothing of theirs is
    // written over but what they chose, and nothing is left beside it.
    const fresh = `${path}.${randomUUID().slice(0, 8)}.new`;
    const file = await open(fresh, 'wx');
    try {
      await file.writeFile(goes.text, 'utf8').then(() => file.sync()).finally(() => file.close());
      await patiently(() => rename(fresh, path));
    } catch (error) {
      await rm(fresh, { force: true }).catch(() => {});
      throw error;
    }
    return { without };
  } catch {
    return 'failed';
  }
}

/** Has the person choose a file, and takes in what is in it. */
export async function takeLook(choose: () => Promise<string | null>, takeIn: (look: GivenLook) => Promise<LookTaken>): Promise<LookTaken> {
  const path = await choose();
  if (path === null) return 'cancelled';
  try {
    const text = await textOf(path);
    const look = text === null ? null : lookFrom(text);
    return look === null ? 'not-one' : await takeIn(look);
  } catch {
    return 'failed';
  }
}
