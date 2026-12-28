import { footprintOf, type Kinds, type OnFloor } from './room.ts';
import type { Shape } from './room-shell.ts';
import { iso, type Rect } from './room-view.ts';

/**
 * What lies flat on a floor and has no picture: a rug, the shadow under a piece that stands, and the shadow under one
 * who stands on its feet. Ported from the approved sample, whose own shapes for its six rooms are the test material. Nothing here draws.
 */

/** The shadow under a piece that stands on these tiles: a little inside them, and nearest their edge on the viewer's side. */
export function shadowShape(under: Rect): Shape {
  const corners = [iso(under.x0 + 0.06, under.y0 + 0.06), iso(under.x1 - 0.06, under.y0 + 0.06), iso(under.x1 - 0.02, under.y1 - 0.02), iso(under.x0 + 0.06, under.y1 - 0.06)];
  return { is: 'fill', paint: 'rgba(45,65,95,0.13)', points: corners.flat() };
}

/** The shadow under one who stands: an oval about the point of the floor under its feet, so far to each side and so far up and down. */
export const GROUND = { rx: 27, ry: 12, paint: 'rgba(45,65,95,.2)' } as const;
/** Under a subagent, which is that much smaller. */
export const MINI_GROUND = { ...GROUND, rx: 17, ry: 7.5 } as const;

/** A rug's outline is this colour in every room. */
const RUG_INK = '#3e4552';
/** A quarter of a round corner is drawn as so many straight lines: nowhere a fifth of a pixel off the curve. */
const CORNER_LINES = 8;

/**
 * A rectangle of tiles with round corners, `inset` inside the tiles from (x, y) so many wide and deep, as points of
 * the picture, going round once. A corner is no rounder than half the shorter side, as a canvas draws it.
 */
function rounded(x: number, y: number, wide: number, deep: number, inset: number, corner: number): number[] {
  const [x0, y0, x1, y1] = [x + inset, y + inset, x + wide - inset, y + deep - inset];
  const r = Math.min(corner, (x1 - x0) / 2, (y1 - y0) / 2);
  // Each corner's middle, and the quarter turn its curve begins at.
  const corners: [number, number, number][] = [[x1 - r, y0 + r, -1], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2]];
  const points: [number, number][] = [];
  for (const [cx, cy, from] of corners) {
    for (let i = 0; i <= CORNER_LINES; i++) {
      const angle = ((from + i / CORNER_LINES) * Math.PI) / 2;
      const point = iso(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
      // Where a side between two corners has no length, the one curve ends where the next begins: that point once.
      const last = points.at(-1);
      if (last === undefined || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-6) points.push(point);
    }
  }
  const [first, last] = [points[0]!, points.at(-1)!];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-6) points.pop();
  return points.flat();
}

/** A rug: its field, its outline, and inside that a line of its second colour. */
export function rugShapes(kinds: Kinds, rug: OnFloor): Shape[] {
  const kind = kinds[rug.kind]!;
  const [wide, deep] = footprintOf(kind, rug.turned);
  const [field, line] = kind.floor!.colors;
  const edge = rounded(rug.x, rug.y, wide, deep, 0.12, 0.35);
  return [
    { is: 'fill', paint: field, points: edge },
    { is: 'stroke', paint: RUG_INK, width: 1.8, closed: true, points: edge },
    { is: 'stroke', paint: line, width: 2.5, closed: true, points: rounded(rug.x, rug.y, wide, deep, 0.28, 0.25) },
  ];
}
