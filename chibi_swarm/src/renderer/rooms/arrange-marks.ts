import type { Graphics } from 'pixi.js';
import type { Grid } from '../../domain/room.ts';
import { iso } from '../../domain/room-view.ts';

/** How the one picked is marked: resting where it is, held over a place it can go to, or over one it cannot. */
export type Mark = 'picked' | 'fits' | 'not';
const MARKS: Readonly<Record<Mark, { readonly under: number; readonly line: number; readonly fill: number; readonly alpha: number }>> = {
  picked: { under: 0x1e1b24, line: 0xffd54f, fill: 0xffd54f, alpha: 0.24 },
  fits: { under: 0x0b2f26, line: 0x5eead4, fill: 0x10b981, alpha: 0.3 },
  not: { under: 0x2b0a0a, line: 0xff4d5e, fill: 0xff4d5e, alpha: 0.26 },
};
type Corner = readonly [number, number];
const between = ([ax, ay]: Corner, [bx, by]: Corner, share: number): Corner => [ax + (bx - ax) * share, ay + (by - ay) * share];
/** The stripes of a place where it cannot go, this many across each half: that it cannot is not told by the colour alone. */
const STRIPES = 4;

/** Draws what a piece takes of the floor, a table or a wall, `corners` going round it once. `point` is a point of the window in points of the room: the lines are as thick at every zoom. */
export function drawMark(graphics: Graphics, corners: readonly number[], mark: Mark, point: number): void {
  const { under, line, fill, alpha } = MARKS[mark];
  graphics.clear();
  const [a, b, c, d] = [0, 2, 4, 6].map((at): Corner => [corners[at]!, corners[at + 1]!]) as [Corner, Corner, Corner, Corner];
  graphics.poly([...corners]).fill({ color: fill, alpha });
  if (mark === 'not') {
    for (let i = 1; i <= STRIPES; i++) {
      const share = i / STRIPES;
      for (const [from, to] of [[between(a, b, share), between(a, d, share)], [between(b, c, share), between(d, c, share)]] as const) graphics.moveTo(...from).lineTo(...to);
    }
    graphics.stroke({ width: 1.6 * point, color: line, alpha: 0.75 });
  }
  graphics.poly([...corners]).stroke({ width: 5 * point, color: under, alpha: 0.9, join: 'round' });
  graphics.poly([...corners]).stroke({ width: 2.4 * point, color: line, join: 'round' });
}

/** The lines between the tiles of the floor. */
export function drawGrid(graphics: Graphics, { columns, rows }: Grid, dark: boolean, point: number): void {
  graphics.clear();
  for (let x = 0; x <= columns; x++) graphics.moveTo(...iso(x, 0)).lineTo(...iso(x, rows));
  for (let y = 0; y <= rows; y++) graphics.moveTo(...iso(0, y)).lineTo(...iso(columns, y));
  graphics.stroke({ width: point, color: dark ? 0xffffff : 0x1c202c, alpha: dark ? 0.2 : 0.18 });
}
