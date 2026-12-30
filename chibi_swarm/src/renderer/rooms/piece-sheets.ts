import type { GivenPicture } from '../../contracts/drawing.ts';
import { LOOK_SIDE_MOST } from '../../contracts/looks.ts';
import type { NewPiece } from '../../contracts/own-pieces.ts';
import { pieceIn, type NoPiece } from '../../domain/piece-cut.ts';
import { PIECE_SIZES, type PieceSize } from '../../domain/piece-words.ts';
import { footprintOf, FURNITURE, kindsIn, pictureOf, ROOMS } from '../../domain/room.ts';
import { pictures, type BuiltIn } from '../built-in.ts';
import { given, pictureAt } from '../looks/drawing.ts';
import { inWebp, openPicture } from '../looks/take-in.ts';

/**
 * What goes along when a piece of furniture is drawn: the tiles it is to stand on, as the room shows them, and some
 * furniture of the room it is for; and what is made of the picture that comes back.
 */
const { tile: T, rise: H } = FURNITURE.grid;
const SIDE = 1024;
/** So high is the box over the tiles that it may fill, in points of the room: a little higher than a sofa's back, or than two with a roof. */
const highOf = ([w, d]: readonly [number, number]): number => (w * d > 1 ? 150 : 130);
type At = (x: number, y: number) => readonly [number, number];
/** Where a place on the floor is, for a floor whose hindmost corner is at `x`, `y`, so many times as large as in the room. */
const floorAt = (x: number, y: number, by: number): At => (fx, fy) => [x + (fx - fy) * T * by, y + (fx + fy) * H * by];

function sheet(): { readonly canvas: OffscreenCanvas; readonly to: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(SIDE, SIDE);
  const to = canvas.getContext('2d')!;
  to.fillStyle = '#FFFFFF';
  to.fillRect(0, 0, SIDE, SIDE);
  to.imageSmoothingQuality = 'high';
  return { canvas, to };
}
function line(to: OffscreenCanvasRenderingContext2D, points: readonly (readonly [number, number])[], paint: string, wide: number, dash: readonly number[] = []): void {
  to.beginPath();
  for (const [x, y] of points) to.lineTo(x, y);
  to.strokeStyle = paint;
  to.lineWidth = wide;
  to.setLineDash([...dash]);
  to.stroke();
}
function tilesOn(to: OffscreenCanvasRenderingContext2D, at: At, [w, d]: readonly [number, number]): void {
  for (let x = 0; x < w; x++)
    for (let y = 0; y < d; y++) {
      const round = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x, y)];
      to.beginPath();
      for (const [px, py] of round) to.lineTo(px, py);
      to.fillStyle = '#E9E9EE';
      to.fill();
      line(to, round, '#8E8E9C', 3);
    }
}

/** The tiles, the box over them, and an arrow to where the front looks. */
export async function tilesSheet(size: PieceSize): Promise<GivenPicture | null> {
  const { canvas, to } = sheet();
  const [w, d] = PIECE_SIZES[size];
  const high = highOf([w, d]);
  const by = Math.min((SIDE * 0.78) / ((w + d) * T), (SIDE * 0.82) / ((w + d) * H + high));
  const at = floorAt(SIDE / 2 - ((w - d) * T * by) / 2, SIDE * 0.09 + high * by, by);
  const over: At = (x, y) => [at(x, y)[0], at(x, y)[1] - high * by];
  tilesOn(to, at, [w, d]);
  const corners = [[0, 0], [w, 0], [w, d], [0, d]] as const;
  for (const [x, y] of corners) line(to, [at(x, y), over(x, y)], '#B9B9C6', 3, [10, 10]);
  line(to, [...corners, corners[0]].map(([x, y]) => over(x, y)), '#B9B9C6', 3, [10, 10]);
  const [from, tip] = [at(w / 2, d + 0.12), at(w / 2, d + 0.62)];
  line(to, [from, tip], '#E0457B', 7);
  const [dx, dy] = [tip[0] - from[0], tip[1] - from[1]];
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [(dx / long) * 24, (dy / long) * 24];
  to.beginPath();
  for (const [x, y] of [[tip[0] + ux, tip[1] + uy], [tip[0] - uy * 0.7, tip[1] + ux * 0.7], [tip[0] + uy * 0.7, tip[1] - ux * 0.7]] as const) to.lineTo(x, y);
  to.fillStyle = '#E0457B';
  to.fill();
  return given(canvas);
}

/** Whose way of drawing is seen the best, the first ones first. */
const SHOWN = ['sofa', 'plant', 'counter', 'arcade', 'fridge', 'tvset', 'cabinet'] as const;
/** Four pieces of this style on their tiles. */
export async function roomSheet(style: string, images: BuiltIn): Promise<GivenPicture | null> {
  const room = ROOMS[style]!;
  const kinds = kindsIn(room);
  const { canvas, to } = sheet();
  const some = SHOWN.flatMap((kind) => {
    const picture = room.without.includes(kind) ? null : pictureOf(room, kind, (name) => Object.hasOwn(images, name));
    return picture === null ? [] : [{ kind: kinds[kind]!, image: images[picture]! }];
  }).slice(0, 4);
  const by = 2;
  await Promise.all(
    some.map(async ({ kind, image }, i) => {
      const [w, d] = footprintOf(kind, false);
      const at = floorAt((i % 2) * 512 + 256 - ((w - d) * T * by) / 2, Math.floor(i / 2) * 512 + 470 - (w + d) * H * by, by);
      const picture = await pictureAt(`./${image.file}`);
      tilesOn(to, at, [w, d]);
      const [middle, foot] = at(w / 2, d / 2);
      const [wide, high] = [kind.width! * by, (kind.width! * by * image.h) / image.w];
      to.drawImage(picture, middle - wide / 2, foot + kind.drop! * by - high, wide, high);
      picture.close();
    }),
  );
  return given(canvas);
}
export const roomSheetOf = async (style: string): Promise<GivenPicture | null> => roomSheet(style, await pictures());

/** So many dots to a point of the room a piece is kept in: as fine as the app's own. */
const FINE = 3;
/** The piece in a picture that came, as large as it is shown; or why there is none. */
export async function pieceFrom(file: Blob, size: PieceSize): Promise<Omit<NewPiece, 'name' | 'vendor'> | NoPiece> {
  const dots = await openPicture(file);
  if (typeof dots === 'string') return 'empty';
  const piece = pieceIn(dots, PIECE_SIZES[size]);
  if (typeof piece === 'string') return piece;
  const { dots: alone, stand } = piece;
  const [left, right] = stand.pad;
  const whole = left + alone.width + right;
  const from = new OffscreenCanvas(whole, alone.height);
  from.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(alone.data), alone.width, alone.height), left, 0);
  const by = Math.min(1, (stand.width * FINE) / whole, LOOK_SIDE_MOST / whole, LOOK_SIDE_MOST / alone.height);
  const [w, h] = [Math.max(1, Math.round(whole * by)), Math.max(1, Math.round(alone.height * by))];
  const canvas = new OffscreenCanvas(w, h);
  const to = canvas.getContext('2d')!;
  to.imageSmoothingQuality = 'high';
  to.drawImage(from, 0, 0, w, h);
  const picture = await inWebp(canvas);
  return picture === null ? 'empty' : { tiles: stand.tiles, width: stand.width, drop: stand.drop, w, h, picture };
}
