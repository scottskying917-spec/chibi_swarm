import { PICTURE_THERE_MOST } from '../../contracts/drawing.ts';
import { LOOK_BYTES_MOST, LOOK_SIDE_MOST, type LookPicture, type NewPicture } from '../../contracts/looks.ts';
import { cutOut, type CutOut, type Dots } from '../../domain/cut-out.ts';
import type { NotTaken } from '../../domain/look-words.ts';
import { BODY_TALL, lookPicture } from '../../domain/looks.ts';
import { pictureSaid } from '../../domain/picture-size.ts';
import { sizeFor } from '../chat/pictures.ts';

/**
 * A picture the person has, made into one of a look: looked at before it is taken apart, the figure cut out of it, and
 * drawn anew as small as it is shown. All of it on the page: what leaves the page is a picture the page drew itself,
 * with nothing in it of the file it came from.
 */
const FILE_MOST = PICTURE_THERE_MOST;
const WIDE_MOST = 8192;
const DOTS_MOST = 40_000_000;
/** It is cut out at this size at the most: three times as fine as it is shown. */
const WORK_SIDE = 1200;

export type Without = Omit<NewPicture, 'fit'>;
/** A picture with the figure cut out of it, still in its own frame. */
export type Trial = { readonly dots: Dots; readonly cut: CutOut };

/** What is in a file the person chose, read whole: from then on it no longer matters what becomes of the file. Or why it is not taken. */
export async function inHand(file: Blob): Promise<Blob | NotTaken> {
  if (file.size > FILE_MOST) return 'large';
  const bytes = await file.arrayBuffer().catch(() => null);
  if (bytes === null) return 'unreadable';
  const said = pictureSaid(new Uint8Array(bytes));
  return said === null ? 'kind' : isTooLarge(said) ? 'large' : new Blob([bytes], { type: `image/${said.type}` });
}
const isTooLarge = ({ width, height }: { readonly width: number; readonly height: number }): boolean => Math.max(width, height) > WIDE_MOST || width * height > DOTS_MOST;

/** The dots of the picture in a file, or why there are none. `side`: how long the longer side is at the most; more than one figure needs more. */
export async function openPicture(file: Blob, side: number = WORK_SIDE): Promise<Dots | NotTaken> {
  if (file.size > FILE_MOST) return 'large';
  const bytes = await file.arrayBuffer().catch(() => null);
  if (bytes === null) return 'unreadable';
  const said = pictureSaid(new Uint8Array(bytes));
  if (said === null) return 'kind';
  if (isTooLarge(said)) return 'large';
  const picture = await createImageBitmap(new Blob([bytes], { type: `image/${said.type}` })).catch(() => null);
  if (picture === null) return 'unreadable';
  try {
    const { width, height } = sizeFor(picture.width, picture.height, side);
    const at = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
    at.imageSmoothingQuality = 'high';
    at.drawImage(picture, 0, 0, width, height);
    return { data: at.getImageData(0, 0, width, height).data, width, height };
  } finally {
    picture.close();
  }
}

/** The same for a step that the person may have left by the time it is open: null then, as if it had never been chosen. */
export async function openedFor(isStill: () => boolean, file: Blob): Promise<Dots | NotTaken | null> {
  const dots = await openPicture(file);
  return isStill() ? dots : null;
}

/** The figure cut out of a picture; the dots given stay as they are, so that it can be cut out anew with a point more or less. `corner`: where the mark of the one that made it can be, for a piece of a larger picture. `least`: how low it may be, where it is no whole figure. */
export function tryCut({ data, width, height }: Dots, points: readonly (readonly [number, number])[], corner?: number, least?: number): Trial | NotTaken {
  const dots = { data: data.slice(), width, height };
  const cut = cutOut(dots, points, corner, least);
  return typeof cut === 'string' ? cut : { dots, cut };
}

/** A canvas as a picture that is kept: as good as fits. */
export async function inWebp(canvas: OffscreenCanvas): Promise<Uint8Array<ArrayBuffer> | null> {
  for (const quality of [0.92, 0.8, 0.6]) {
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
    if (blob.type === 'image/webp' && blob.size <= LOOK_BYTES_MOST) return new Uint8Array(await blob.arrayBuffer());
  }
  return null;
}

/** What is kept is at least so many dots tall, with some to spare for what rounding takes: a picture lower than 16 is not taken. */
const KEPT_LEAST = 18;

/** The figure by itself, as large as it is shown and no larger, ready to be kept. `shown`: so many times as large as it was cut out, where that is not by its height; `wider`: so many times as wide for its height as it was drawn. */
export async function written({ dots, cut: { box, middle, top, bottom } }: Trial, shown: number = BODY_TALL / (bottom - top), wider = 1): Promise<Without | null> {
  const from = new OffscreenCanvas(dots.width, dots.height);
  from.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(dots.data), dots.width, dots.height), 0, 0);
  const by = Math.min(1, Math.max(shown, KEPT_LEAST / (bottom - top)), LOOK_SIDE_MOST / (box.w * wider), LOOK_SIDE_MOST / box.h);
  const [w, h] = [Math.max(1, Math.round(box.w * by * wider)), Math.max(1, Math.round(box.h * by))];
  const canvas = new OffscreenCanvas(w, h);
  const at = canvas.getContext('2d')!;
  at.imageSmoothingQuality = 'high';
  at.drawImage(from, box.x, box.y, box.w, box.h, 0, 0, w, h);
  const bytes = await inWebp(canvas);
  return bytes === null ? null : { bytes, w, h, middle: Math.min(w, Math.max(0, (middle * w) / box.w)), top: (top * h) / box.h, bottom: Math.min(h, (bottom * h) / box.h) };
}

const readLook = async (file: string): Promise<ImageBitmap> => createImageBitmap(await (await fetch(lookPicture(file))).blob());

/** The dots of a picture of a look. */
export async function readDots(file: string): Promise<Dots> {
  const picture = await readLook(file);
  const { width, height } = picture;
  const at = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  at.drawImage(picture, 0, 0);
  picture.close();
  return { data: at.getImageData(0, 0, width, height).data, width, height };
}

/** The same picture the other way round. Only the person asks for it: what is on one side of a figure (a parting, a sword) changes its side. */
export async function turnedRound({ file, w, h, middle, top, bottom }: LookPicture): Promise<Without | null> {
  const picture = await readLook(file).catch(() => null);
  if (picture === null) return null;
  const canvas = new OffscreenCanvas(w, h);
  const at = canvas.getContext('2d')!;
  at.setTransform(-1, 0, 0, 1, w, 0);
  at.drawImage(picture, 0, 0, w, h);
  picture.close();
  const bytes = await inWebp(canvas);
  return bytes === null ? null : { bytes, w, h, middle: w - middle, top, bottom };
}

/** The same picture so many times as wide, and as tall as it was. */
export async function widened({ file, w, h, middle, top, bottom }: LookPicture, wider: number): Promise<Without | null> {
  const wide = Math.max(1, Math.min(LOOK_SIDE_MOST, Math.round(w * wider)));
  if (wide === w) {
    const bytes = await fetch(lookPicture(file)).then(async (answer) => (answer.ok ? new Uint8Array(await answer.arrayBuffer()) : null)).catch(() => null);
    return bytes === null ? null : { bytes, w, h, middle, top, bottom };
  }
  const picture = await readLook(file).catch(() => null);
  if (picture === null) return null;
  const canvas = new OffscreenCanvas(wide, h);
  const at = canvas.getContext('2d')!;
  at.imageSmoothingQuality = 'high';
  at.drawImage(picture, 0, 0, wide, h);
  picture.close();
  const bytes = await inWebp(canvas);
  return bytes === null ? null : { bytes, w: wide, h, middle: Math.min(wide, (middle * wide) / w), top, bottom };
}

/** A picture that is smaller than this goes on the clipboard larger than it is, so many times at the most. */
const SEEN = 600;
const SMALL_BY = 6;
/** Puts a picture on the clipboard, on white, as a picture maker takes it; `turned`: left for right. False: it could not be done. */
export async function copyPicture(address: string, turned = false): Promise<boolean> {
  try {
    const made = (async (): Promise<Blob> => {
      // Not fetched: the page may show what it made itself (`blob:`), and may not fetch it (its Content-Security-Policy).
      const image = Object.assign(new Image(), { src: address });
      await image.decode();
      const picture = await createImageBitmap(image);
      const edge = 24;
      // A hand is a small picture: whoever draws after it has to see its fingers.
      const by = Math.max(1, Math.min(SMALL_BY, Math.floor(SEEN / Math.max(picture.width, picture.height))));
      const [w, h] = [picture.width * by, picture.height * by];
      const canvas = new OffscreenCanvas(w + 2 * edge, h + 2 * edge);
      const at = canvas.getContext('2d')!;
      at.fillStyle = '#FFFFFF';
      at.fillRect(0, 0, canvas.width, canvas.height);
      at.imageSmoothingQuality = 'high';
      if (turned) at.setTransform(-1, 0, 0, 1, canvas.width, 0);
      at.drawImage(picture, edge, edge, w, h);
      picture.close();
      return canvas.convertToBlob({ type: 'image/png' });
    })();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': made })]);
    return true;
  } catch {
    return false;
  }
}
