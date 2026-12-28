import type { RoomTemplate } from '../contracts/office-data.ts';
import { kindsIn, pictureOf } from './room.ts';

/**
 * A screen is painted pure green on its piece's picture, so that what it shows can be put there. Before such a picture
 * is drawn, its green is turned into the dark glass of a screen that is off, with a faint slanted gleam: that is what
 * the screen looks like wherever nothing is on it. Ported from the approved sample (`cutScreen`), dot for dot. What is on
 * it (`screens.ts`) is laid over the glass, where the green was.
 */
const OFF = [0x1d, 0x17, 0x33] as const;
const GLEAM = [0x2c, 0x25, 0x50] as const;
/** How much greener than red and blue a dot must be to count as screen at all, and how much more to be wholly screen. */
const FROM = 60;
const SPAN = 100;

/** The pictures that have a screen on them: those of every kind with a screen, as each room draws it. */
export function screenPictures(rooms: Readonly<Record<string, RoomTemplate>>, has: (picture: string) => boolean): Set<string> {
  const pictures = new Set<string>();
  for (const room of Object.values(rooms)) {
    for (const [name, kind] of Object.entries(kindsIn(room))) {
      const picture = kind.screen === undefined ? null : pictureOf(room, name, has);
      if (picture !== null) pictures.add(picture);
    }
  }
  return pictures;
}

/** How much of a dot is screen, from 0 to 1. */
function screenOf(rgba: Uint8ClampedArray, at: number): number {
  const green = rgba[at + 1]! - Math.max(rgba[at]!, rgba[at + 2]!);
  return rgba[at + 3] === 0 || green < FROM ? 0 : Math.min(1, (green - FROM) / SPAN);
}

type Point = readonly [number, number];
type Line = readonly [through: Point, along: Point];
/** Where the screen is on a picture, in dots of it: three of its corners (the fourth follows: it is as wide below as above), and how much of each dot is screen, from 0 to 255. */
export type Screen = { readonly w: number; readonly h: number; readonly corner: Point; readonly right: Point; readonly below: Point; readonly much: Uint8ClampedArray };

/**
 * Finds the screen on a picture while it is green still; null where there is none. Its corners may be round: each of
 * its four sides is laid as a straight line through the middle part of that side, and the corners are where the lines
 * meet. Ported from the approved sample (`cutScreen`).
 */
export function screenIn(rgba: Uint8ClampedArray, w: number, h: number): Screen | null {
  const much = Uint8ClampedArray.from({ length: w * h }, (_, dot) => 255 * screenOf(rgba, dot * 4));
  const isOn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && much[y * w + x]! > 229;
  const edge: Point[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isOn(x, y) && !(isOn(x - 1, y) && isOn(x + 1, y) && isOn(x, y - 1) && isOn(x, y + 1))) edge.push([x + 0.5, y + 0.5]);
  if (edge.length < 16) return null;
  const farthest = (how: (point: Point) => number): Point => edge.reduce((best, point) => (how(point) > how(best) ? point : best));
  const [tl, br, tr, bl] = [farthest(([x, y]) => -x - y), farthest(([x, y]) => x + y), farthest(([x, y]) => x - y), farthest(([x, y]) => y - x)];
  const middle: Point = [(tl[0] + tr[0] + bl[0] + br[0]) / 4, (tl[1] + tr[1] + bl[1] + br[1]) / 4];
  const side = (from: Point, to: Point): Line => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy) || 1;
    const on = edge.filter(([x, y]) => {
      const share = ((x - from[0]) * dx + (y - from[1]) * dy) / long / long;
      return share > 0.2 && share < 0.8 && Math.abs((x - from[0]) * dy - (y - from[1]) * dx) / long < 4;
    });
    let [through, along]: [Point, Point] = [from, [dx / long, dy / long]];
    if (on.length >= 4) {
      const [mx, my] = [on.reduce((sum, [x]) => sum + x, 0) / on.length, on.reduce((sum, [, y]) => sum + y, 0) / on.length];
      let [xx, xy, yy] = [0, 0, 0];
      for (const [x, y] of on) [xx, xy, yy] = [xx + (x - mx) ** 2, xy + (x - mx) * (y - my), yy + (y - my) ** 2];
      const turn = Math.atan2(2 * xy, xx - yy) / 2;
      [through, along] = [[mx, my], [Math.cos(turn), Math.sin(turn)]];
    }
    // The points are the middles of dots: the side itself is half a dot farther out.
    const out = -along[1] * (middle[0] - through[0]) + along[0] * (middle[1] - through[1]) > 0 ? -0.5 : 0.5;
    return [[through[0] - along[1] * out, through[1] + along[0] * out], along];
  };
  const cross = (a: Point, b: Point): number => a[0] * b[1] - a[1] * b[0];
  const meet = ([p, d]: Line, [q, e]: Line): Point => {
    const far = cross([q[0] - p[0], q[1] - p[1]], e) / cross(d, e);
    return [p[0] + far * d[0], p[1] + far * d[1]];
  };
  const [top, bottom, left, right] = [side(tl, tr), side(bl, br), side(tl, bl), side(tr, br)];
  return { w, h, corner: meet(left, top), right: meet(right, top), below: meet(left, bottom), much };
}

/** How far over its sides what a screen shows is laid, as a share of it: no glass is seen between it and the frame. */
export const SPILLS = 0.03;
/** Where on the picture a spot of what is shown lies: `u` across and `v` down, both from 0 to 1. */
export function spotOn({ corner, right, below }: Screen, u: number, v: number): Point {
  const [a, b] = [u * (1 + 2 * SPILLS) - SPILLS, v * (1 + 2 * SPILLS) - SPILLS];
  return [corner[0] + a * (right[0] - corner[0]) + b * (below[0] - corner[0]), corner[1] + a * (right[1] - corner[1]) + b * (below[1] - corner[1])];
}
/** How much of each dot of what is shown, `across` by `down` of them, is on the screen and not under its frame: from 0 to 255. `mirrored`: the picture is drawn the other way round, and what is shown is not. */
export function shownOf(screen: Screen, across: number, down: number, mirrored: boolean): Uint8ClampedArray {
  const { w, h, much } = screen;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : much[y * w + x]!);
  return Uint8ClampedArray.from({ length: across * down }, (_, i) => {
    const u = ((i % across) + 0.5) / across;
    const [px, py] = spotOn(screen, mirrored ? 1 - u : u, (Math.floor(i / across) + 0.5) / down);
    const [x, y] = [Math.floor(px - 0.5), Math.floor(py - 0.5)];
    const [fx, fy] = [px - 0.5 - x, py - 0.5 - y];
    return (at(x, y) * (1 - fx) + at(x + 1, y) * fx) * (1 - fy) + (at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx) * fy;
  });
}

/** Turns the green among a picture's dots into glass. `rgba` is four numbers a dot, colour not yet multiplied by how solid the dot is, `w` dots a row; it is changed in place. */
export function glassOver(rgba: Uint8ClampedArray, w: number): void {
  for (let at = 0, dot = 0; at < rgba.length; at += 4, dot++) {
    // A dot on the screen's edge is part screen, part frame: it becomes as much glass as it was green.
    const much = screenOf(rgba, at);
    if (much === 0) continue;
    const band = (((((dot % w) - Math.floor(dot / w) * 0.7) / w) * 6) % 1 + 1) % 1;
    const glass = band > 0.55 && band < 0.63 ? GLEAM : OFF;
    for (let colour = 0; colour < 3; colour++) rgba[at + colour] = rgba[at + colour]! * (1 - much) + glass[colour]! * much;
  }
}
