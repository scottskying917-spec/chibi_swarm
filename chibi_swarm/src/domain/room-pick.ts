import type { Vendor } from '../contracts/activity.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import type { Affine } from './room-lights.ts';
import { kindsIn, onFloor } from './room.ts';
import type { Layer } from './room-picture.ts';
import { floorAt, rectOf } from './room-view.ts';

/** Whether a picture shows something at this point of it, `u` across and `v` down, both from 0 to 1. */
export type Shows = (picture: string, u: number, v: number) => boolean;
type Point = readonly [number, number];

const idIn = (key: string): number => Number(key.slice(key.indexOf(':') + 1));

/** Where in a picture's own square a point of the screen is, for a picture that `to` takes to the screen. Null for one with no size. */
export function backInto([a, b, c, d, e, f]: Affine, [px, py]: Point): Point | null {
  const size = a * d - b * c;
  if (size === 0) return null;
  const [x, y] = [px - e, py - f];
  return [(d * x - c * y) / size, (a * y - b * x) / size];
}

/**
 * The piece at a point of the room's picture: the one drawn last there. Seen at a slant the frames of the pictures
 * overlap far more than what they show, so only what a picture shows counts. One of the four who is there stands for
 * the chair it sits on: `sitter` gives that, or null when it is not there or has none. A rug, which is under
 * everything, is the one there when nothing else is. Null: none.
 */
export function pieceAt(room: RoomTemplate, layers: readonly Layer[], [px, py]: Point, shows: Shows, sitter: (who: Vendor) => number | null): number | null {
  for (const layer of layers.toReversed()) {
    if (layer.is === 'figure') {
      const seat = sitter(layer.who);
      if (seat !== null) return seat;
    }
    if (layer.is !== 'picture') continue;
    const { x, y, w, h } = layer.box;
    const [u, v] = [(px - x) / w, (py - y) / h];
    if (u >= 0 && u < 1 && v >= 0 && v < 1 && shows(layer.picture, layer.flipped ? 1 - u : u, v)) return idIn(layer.key);
  }
  const kinds = kindsIn(room);
  const [x, y] = floorAt(px, py);
  const rug = room.pieces.findLast((piece) => {
    if (!onFloor(piece) || kinds[piece.kind]!.floor === undefined) return false;
    const r = rectOf(kinds, piece);
    return x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1;
  });
  return rug?.id ?? null;
}
