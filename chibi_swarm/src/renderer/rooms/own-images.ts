import type { AssetImage } from '../../contracts/asset-manifest.ts';
import type { OwnPiece } from '../../contracts/own-pieces.ts';
import { kindsOf, piecePicture } from '../../domain/own-kinds.ts';
import { tellOwnKinds } from '../../domain/room.ts';

/**
 * The pictures of the furniture that was drawn for the person, by its kind, beside those of the app. One that was
 * deleted stays here until the page begins anew: the room on show may still be drawn with it for a moment.
 */
let images: Readonly<Record<string, AssetImage>> = {};
const watchers = new Set<(images: Readonly<Record<string, AssetImage>>) => void>();

/** To be told before anything shows a room that may have some of it. */
export function tellPieces(pieces: readonly OwnPiece[]): void {
  tellOwnKinds(kindsOf(pieces));
  images = { ...images, ...Object.fromEntries(pieces.map(({ id, file, w, h }) => [id, { file: piecePicture(file), bytes: 1, sha256: file, w, h }])) };
  for (const told of watchers) told(images);
}
/** Tells at once what there is, and then again whenever there is more. */
export function hearPieces(told: (images: Readonly<Record<string, AssetImage>>) => void): void {
  watchers.add(told);
  told(images);
}
