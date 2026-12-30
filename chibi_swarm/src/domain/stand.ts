import { type Dots } from './cut-out.ts';
import { FURNITURE } from './room.ts';

/**
 * How a drawn piece of furniture stands on the floor, read off its picture alone: where its foot is, and by that how
 * large it is to be drawn to fill the tiles it is to take, and no more. The room is seen from a corner, so what stands
 * square on the floor shows its two front edges going up to the left and to the right at one slope, and what is round
 * shows an oval twice as wide as high.
 */

const { tile: T, rise: H } = FURNITURE.grid;
const SLOPE = H / T;
/** What is this solid belongs to the thing, not to its soft edge. */
const SOLID = 128;
/** Going outward along what it touches the floor with, the outline goes up no steeper than this; steeper, it is a side of the thing. */
const STEEP = 1;
/** An oval has come so far out, of its half width, where it is that steep. */
const OVAL_OUT = 2 / Math.sqrt(1 + 4);
/** What stays off the corner of its two front edges by more than this, of its width, is round there. */
const ROUND_OFF = 0.08;
/** Of the tiles it takes it fills so much: a thing never quite touches the next. */
export const FILLS = 0.94;
/** So much of its picture's width its foot is, at least. With less it is not seen from the corner, or it is no thing that stands. */
const FOOT_LEAST = 0.2;

type Point = readonly [x: number, y: number];
export type Foot = {
  /** The middle of what it stands on, in dots of the picture. */
  readonly middle: Point;
  /** How many tiles it is deep along x and along y, for a tile as many dots large as one in the room. */
  readonly along: readonly [number, number];
};

/** The lowest solid dot of each column that has one: the outline from below, from left to right. */
function under({ data, width, height }: Dots): Point[] {
  const found: Point[] = [];
  for (let x = 0; x < width; x++) {
    for (let y = height - 1; y >= 0; y--) {
      if (data[(y * width + x) * 4 + 3]! < SOLID) continue;
      found.push([x, y + 1]);
      break;
    }
  }
  return found;
}

/** The corners of a cloth drawn tight round the outline from below: between feet it hangs straight. */
function tight(outline: readonly Point[]): Point[] {
  const hull: Point[] = [];
  for (const point of outline) {
    while (hull.length > 1) {
      const [a, b] = [hull.at(-2)!, hull.at(-1)!];
      if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) < 0) break;
      hull.pop();
    }
    hull.push(point);
  }
  return hull;
}

/** What a thing stands on, or null for a picture of nothing that stands so. */
export function footOf(dots: Dots): Foot | null {
  const hull = tight(under(dots));
  const low = hull.reduce((best, [, y], i) => (y > hull[best]![1] ? i : best), 0);
  if (hull.length < 2) return null;
  let [left, right] = [low, low];
  const steep = (from: number, to: number): boolean => Math.abs(hull[to]![1] - hull[from]![1]) > STEEP * Math.abs(hull[to]![0] - hull[from]![0]);
  while (left > 0 && !steep(left, left - 1)) left--;
  while (right < hull.length - 1 && !steep(right, right + 1)) right++;
  const foot = hull.slice(left, right + 1);
  const wide = foot.at(-1)![0] - foot[0]![0];
  if (wide < FOOT_LEAST * dots.width) return null;

  // Its two front edges, as far out as anything of the foot reaches; they meet in its front corner.
  const toRight = Math.max(...foot.map(([x, y]) => y + SLOPE * x));
  const toLeft = Math.max(...foot.map(([x, y]) => y - SLOPE * x));
  const front: Point = [(toRight - toLeft) / (2 * SLOPE), (toRight + toLeft) / 2];
  /** How far behind the front corner a point of the floor is, along x and along y. */
  const behind = ([x, y]: Point): readonly [number, number] => {
    const [across, up] = [(front[0] - x) / T, (front[1] - y) / H];
    return [(up + across) / 2, (up - across) / 2];
  };
  // A square foot reaches down to its front corner, or nearly. An oval stays off it by a ninth of its width.
  const isRound = front[1] - hull[low]![1] > ROUND_OFF * wide;
  const across = wide / OVAL_OUT / (Math.SQRT2 * T);
  const along = isRound ? ([across, across] as const) : ([Math.max(...foot.map((at) => behind(at)[0])), Math.max(...foot.map((at) => behind(at)[1]))] as const);
  if (!(along[0] > 0 && along[1] > 0)) return null;
  return { middle: [front[0] - ((along[0] - along[1]) / 2) * T, front[1] - ((along[0] + along[1]) / 2) * H], along };
}

/** How a picture is to be drawn to stand on so many tiles: see `FurnitureKind`. `pad` is put on to its left and right first, so that its foot is in the middle. */
export type Stand = { readonly width: number; readonly drop: number; readonly pad: readonly [left: number, right: number]; /** The tiles it takes: fewer than were meant for it where it would have been too high. */ readonly tiles: readonly [number, number] };
/** Nothing is drawn higher than this, or it hides half the room behind it: about as high as the walls. */
export const HIGH_MOST = 220;
/** It stands the way round it was drawn: where its long side goes the other way than was asked for, so do its tiles. */
export function standOn(dots: Pick<Dots, 'width' | 'height'>, foot: Foot, [w, d]: readonly [number, number]): Stand {
  const [asked, across] = [standing(dots, foot, [w, d]), standing(dots, foot, [d, w])];
  return across.width > asked.width ? across : asked;
}
function standing({ width, height }: Pick<Dots, 'width' | 'height'>, { middle, along }: Foot, [w, d]: readonly [number, number]): Stand {
  const off = Math.round(2 * middle[0] - width);
  const pad = [Math.max(0, -off), Math.max(0, off)] as const;
  // What stands on a thin foot, a lamp or a plant, is held by its whole width: it reaches over no tile beside its own.
  const wide = width + pad[0] + pad[1];
  const scale = Math.min((w * FILLS) / along[0], (d * FILLS) / along[1], ((w + d) * T) / wide, HIGH_MOST / height);
  const least = (length: number, most: number): number => Math.min(most, Math.max(1, Math.ceil(length * scale - 0.05)));
  const tiles = [least(along[0], w), least(along[1], d)] as const;
  const drawn = Math.min(scale, ((tiles[0] + tiles[1]) * T) / wide);
  return { width: wide * drawn, drop: Math.max(0, height - middle[1]) * drawn, pad, tiles };
}
