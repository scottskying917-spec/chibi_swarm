import type { AssetImage } from '../../contracts/asset-manifest.ts';
import type { RoomTemplate } from '../../contracts/office-data.ts';
import { putIn } from '../../domain/room-edit.ts';
import { roomPicture, type Layer } from '../../domain/room-picture.ts';
import { fitRoom, skyOf, type Shape } from '../../domain/room-shell.ts';
import { iso } from '../../domain/room-view.ts';
import { gridOf } from '../../domain/room.ts';

/** How large a photo of a room is, in dots: twice what a card shows of it. */
export const PHOTO = { w: 320, h: 232 } as const;
/** The same of the picture of one piece, with so much left free around it; a small thing is not made larger than so many times its size in the room. */
export const CARD = { w: 160, h: 120, free: 8, most: 2 } as const;
type PictureOf = (picture: string) => ImageBitmap | null;
/** Draws on the screen of a piece what it shows with nobody there. */
type ScreenOn = (context: OnCanvas, layer: Extract<Layer, { is: 'picture' }>) => void;

/** Something to draw on: a picture being made, or one on the page. */
export type OnCanvas = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
function trace(context: OnCanvas, { points, ...shape }: Shape): void {
  context.beginPath();
  for (let i = 0; i < points.length; i += 2) context.lineTo(points[i]!, points[i + 1]!);
  if (shape.is === 'fill') {
    context.fillStyle = shape.paint;
    context.fill();
    return;
  }
  if (shape.closed) context.closePath();
  context.strokeStyle = shape.paint;
  context.lineWidth = shape.width;
  context.stroke();
}

/** Draws these in their order; those in the room and what goes with them by `others`, what is on a screen by `screenOn`. */
export function paint(context: OnCanvas, layers: readonly Layer[], pictureOf: (picture: string) => CanvasImageSource | null, others?: (layer: Layer) => void, screenOn?: ScreenOn): void {
  context.lineJoin = 'round';
  context.imageSmoothingQuality = 'high';
  for (const layer of layers) {
    if (layer.is === 'shapes') for (const shape of layer.shapes) trace(context, shape);
    if (layer.is !== 'picture') {
      others?.(layer);
      continue;
    }
    const picture = pictureOf(layer.picture);
    if (picture === null) continue;
    const { box, flipped } = layer;
    context.save();
    context.translate(flipped ? box.x + box.w : box.x, box.y);
    context.scale(flipped ? -1 : 1, 1);
    context.drawImage(picture, 0, 0, box.w, box.h);
    context.restore();
    if (layer.live === 'screen') screenOn?.(context, layer);
  }
}

async function addressOf(canvas: OffscreenCanvas, quality: number): Promise<string> {
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
  let said = '';
  for (const byte of bytes) said += String.fromCharCode(byte);
  return `data:image/webp;base64,${btoa(said)}`;
}

/** The room with one piece of this kind in it and nothing else: what its small picture is made of. Null for a kind it does not have. */
export function roomOfOne(room: RoomTemplate, kind: string): RoomTemplate | null {
  const empty = { ...room, pieces: [] };
  const put = putIn(empty, kind, iso(5, 5));
  return put === null ? null : { ...empty, pieces: put.pieces };
}

/** A small picture of the one piece in this room (`roomOfOne`), with nothing behind it, as a `data:` address. */
export async function piecePhoto(room: RoomTemplate, images: Readonly<Record<string, AssetImage>>, pictureOf: PictureOf, screenOn: ScreenOn): Promise<string> {
  const layers = roomPicture(room, [], images).filter(({ key }) => key.startsWith('piece:') || key.startsWith('rug:'));
  const [xs, ys] = [[] as number[], [] as number[]];
  for (const layer of layers) {
    if (layer.is === 'picture') xs.push(layer.box.x, layer.box.x + layer.box.w), ys.push(layer.box.y, layer.box.y + layer.box.h);
    if (layer.is === 'shapes') for (const { points } of layer.shapes) points.forEach((point, i) => (i % 2 === 0 ? xs : ys).push(point));
  }
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((CARD.w - 2 * CARD.free) / (right - left), (CARD.h - 2 * CARD.free) / (bottom - top), CARD.most);
  const canvas = new OffscreenCanvas(CARD.w, CARD.h);
  const context = canvas.getContext('2d')!;
  context.setTransform(scale, 0, 0, scale, CARD.w / 2 - (scale * (left + right)) / 2, CARD.h / 2 - (scale * (top + bottom)) / 2);
  paint(context, layers, pictureOf, undefined, screenOn);
  return addressOf(canvas, 0.9);
}

/**
 * A small picture of a whole room with nobody in it, as a `data:` address: the walls, the rugs, the shadows and every
 * piece. `pictureOf` gives a piece's picture; one that is not there is left out. It is drawn apart from the room on the
 * stage, so nothing on the screen has to be put away for it.
 */
export async function roomPhoto(room: RoomTemplate, images: Readonly<Record<string, AssetImage>>, pictureOf: PictureOf, screenOn: ScreenOn): Promise<string> {
  const canvas = new OffscreenCanvas(PHOTO.w, PHOTO.h);
  const context = canvas.getContext('2d')!;
  context.fillStyle = skyOf(room);
  context.fillRect(0, 0, PHOTO.w, PHOTO.h);
  const { scale, x, y } = fitRoom({ x: 0, y: 0, ...PHOTO }, gridOf(room));
  context.setTransform(scale, 0, 0, scale, x, y);
  paint(context, roomPicture(room, [], images), pictureOf, undefined, screenOn);
  return addressOf(canvas, 0.82);
}
