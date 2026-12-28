import { useEffect, useState } from 'react';
import { isFilm, PICTURE_BYTES_MOST, type PICTURE_TYPES, type SHOWN_TYPES } from '../../contracts/chat.ts';

/**
 * The pictures of the chat. One the person adds is drawn anew before it goes anywhere: small enough for every vendor,
 * in a form each of them takes, and without what a camera writes into its files, such as where the picture was taken.
 * What is in one is shown from an address of the page's own; one from an earlier message is asked of the app.
 */

type PictureType = (typeof PICTURE_TYPES)[number];
type ShownType = (typeof SHOWN_TYPES)[number];
/** What is in a picture or a film. */
export type Shown = { readonly type: ShownType; readonly bytes: Uint8Array<ArrayBuffer> };
export type Drawn = { readonly type: PictureType; readonly bytes: Uint8Array<ArrayBuffer> };

/** The longest side a picture goes out with, in its own points: none of the vendors looks at more of it. */
export const SIDE_MOST = 2000;
/** What is tried until it is light enough: a screen's sharp edges stay sharp in the first, a photograph is lighter in the others. */
const TRIES: readonly { readonly type: PictureType; readonly quality?: number; readonly side: number }[] = [
  { type: 'png', side: 1 },
  { type: 'jpeg', quality: 0.9, side: 1 },
  { type: 'jpeg', quality: 0.75, side: 1 },
  { type: 'jpeg', quality: 0.75, side: 0.6 },
  { type: 'jpeg', quality: 0.6, side: 0.4 },
];

/** How large a picture is drawn: as it is, or with its longest side at the most there may be. */
export function sizeFor(width: number, height: number, most: number = SIDE_MOST): { readonly width: number; readonly height: number } {
  const by = Math.min(1, most / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * by)), height: Math.max(1, Math.round(height * by)) };
}

/** The picture in a file, drawn anew; null when there is none in it that can be shown here. */
export async function drawnAnew(file: Blob): Promise<Drawn | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (picture === null) return null;
  try {
    for (const { type, quality, side } of file.type === 'image/jpeg' ? TRIES.slice(1) : TRIES) {
      const { width, height } = sizeFor(picture.width, picture.height, SIDE_MOST * side);
      const canvas = new OffscreenCanvas(width, height);
      const at = canvas.getContext('2d')!;
      // What can be seen through is white in a form that knows no such thing, and not black.
      if (type === 'jpeg') {
        at.fillStyle = '#FFFFFF';
        at.fillRect(0, 0, width, height);
      }
      at.imageSmoothingQuality = 'high';
      at.drawImage(picture, 0, 0, width, height);
      const blob = await canvas.convertToBlob({ type: `image/${type}`, ...(quality !== undefined && { quality }) });
      if (blob.size <= PICTURE_BYTES_MOST) return { type, bytes: new Uint8Array(await blob.arrayBuffer()) };
    }
    return null;
  } finally {
    picture.close();
  }
}

/** Where the page finds it: an address of its own. */
export const addressOf = ({ type, bytes }: Shown): string => URL.createObjectURL(new Blob([bytes], { type: `${isFilm(type) ? 'video' : 'image'}/${type}` }));

/**
 * So many pictures and films are held to be shown, and so many bytes of them; those on the screen however many they are.
 * One that is let go of is asked for again where it comes up anew.
 */
const HELD_MOST = 40;
export const HELD_BYTES_MOST = 150_000_000;
const held = new Map<string, { readonly url: string; readonly bytes: number }>();
/** In how many places each is on the screen. */
const shown = new Map<string, number>();

/** Holds a picture or a film to be shown by its id. */
export function holdPicture(id: string, one: Shown): string {
  const url = addressOf(one);
  held.set(id, { url, bytes: one.bytes.length });
  while (held.size > HELD_MOST || [...held.values()].reduce((sum, { bytes }) => sum + bytes, 0) > HELD_BYTES_MOST) {
    const oldest = [...held.keys()].find((other) => other !== id && !shown.has(other));
    if (oldest === undefined) break;
    URL.revokeObjectURL(held.get(oldest)!.url);
    held.delete(oldest);
  }
  return url;
}

/** Where a picture or a film is shown from: null while it is on its way, `gone` when it is not there any more. */
export function usePicture(id: string, type: ShownType, read: () => Promise<Uint8Array<ArrayBuffer> | null>): string | null {
  const [url, setUrl] = useState<string | null>(() => held.get(id)?.url ?? null);
  useEffect(() => {
    shown.set(id, (shown.get(id) ?? 0) + 1);
    return () => {
      const left = shown.get(id)! - 1;
      if (left === 0) shown.delete(id);
      else shown.set(id, left);
    };
  }, [id]);
  useEffect(() => {
    if (url !== null) return;
    let isOver = false;
    void read().then((bytes) => {
      if (!isOver) setUrl(bytes === null ? 'gone' : (held.get(id)?.url ?? holdPicture(id, { type, bytes })));
    });
    return () => void (isOver = true);
    // Which picture it is never changes: each has a key of its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return url;
}
