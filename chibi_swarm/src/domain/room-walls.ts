import type { Shape } from './room-shell.ts';
import { chance } from './room-lights.ts';
import type { Shade } from './room-colours.ts';
import { FURNITURE, type Grid } from './room.ts';
import { iso } from './room-view.ts';

/**
 * The floors and walls of the four rooms that have a drawing of their own: the white court, the deep sea, the
 * Japanese room and the loft. Ported from the approved sample, line by line; what the sample draws there with round
 * shapes and washes of colour is drawn here with corners and bands so small that they look the same. Nothing here draws.
 */
export type OwnRoom = 'royal' | 'sea' | 'zen' | 'loft';

const { wallHeight: WH } = FURNITURE.grid;
/** The room these are made for ends its numbers here: what lies near a far corner is as near to it in a room of another size. */
const { columns: USUAL } = FURNITURE.grid;
type Point = [number, number];
/** The left wall (0) or the right one (1). */
type Wall = 0 | 1;
/** A point of a wall: `along` it in tiles from the corner, and `high` above the floor. */
const onWall = (wall: Wall, along: number, high: number): Point => (wall ? iso(along, 0, high) : iso(0, along, high));

/** The colour most of each one's floor is in, and most of its left and of its right wall. */
export const OWN_COLOURS: Readonly<Record<OwnRoom, { readonly floor: string; readonly wall: readonly [string, string] }>> = {
  royal: { floor: '#EFE9DE', wall: ['#F7F3EA', '#F7F3EA'] },
  sea: { floor: '#67A7C0', wall: ['#206E92', '#206E92'] },
  zen: { floor: '#D8D3A8', wall: ['#F0E8D6', '#F0E8D6'] },
  loft: { floor: '#DCBA8E', wall: ['#B56750', '#E2DDD4'] },
};

/** What is drawn so far, and the ways to add to it, for a floor or a wall of a room this large, in these shades. */
function brush({ columns: NX, rows: NY }: Grid, shade: Shade) {
  const out: Shape[] = [];
  const longOf = (wall: Wall): number => (wall ? NX : NY);
  const fill = (points: readonly Point[], paint: string): void => void out.push({ is: 'fill', paint: shade(paint), points: points.flat() });
  const line = (points: readonly Point[], paint: string, width: number, closed: boolean): void => void out.push({ is: 'stroke', paint: shade(paint), width, closed, points: points.flat() });
  return {
    out,
    NX,
    NY,
    longOf,
    fill,
    line,
    both(points: readonly Point[], paint: string, edge: string, width: number): void {
      fill(points, paint);
      line(points, edge, width, true);
    },
    /** A round spot, `ry` high for an oval. */
    spot(x: number, y: number, rx: number, ry: number, paint: string): void {
      fill(Array.from({ length: 14 }, (_, i): Point => [x + rx * Math.cos((i * Math.PI) / 7), y + ry * Math.sin((i * Math.PI) / 7)]), paint);
    },
    /** A stripe along a whole wall, between two shares of its height. */
    band(wall: Wall, from: number, to: number, paint: string): void {
      const n = longOf(wall);
      fill([onWall(wall, 0, from * WH), onWall(wall, n, from * WH), onWall(wall, n, to * WH), onWall(wall, 0, to * WH)], paint);
    },
    /** A shape on a wall, by its points along and above. */
    patch(wall: Wall, points: readonly Point[], paint: string): void {
      fill(points.map(([along, high]) => onWall(wall, along, high)), paint);
    },
    /** A line on a wall, by its points along and above. */
    trace(wall: Wall, points: readonly Point[], paint: string, width: number, closed = false): void {
      line(points.map(([along, high]) => onWall(wall, along, high)), paint, width, closed);
    },
  };
}
type Brush = ReturnType<typeof brush>;

const frame = (from: number, to: number, low: number, high: number): Point[] => [[from, low], [to, low], [to, high], [from, high]];
const cell = (x0: number, y0: number, x1: number, y1: number): Point[] => [iso(x0, y0), iso(x1, y0), iso(x1, y1), iso(x0, y1)];
function chequers(draw: Brush, odd: string, even: string, between: string): void {
  for (let y = 0; y < draw.NY; y++) for (let x = 0; x < draw.NX; x++) draw.both(cell(x, y, x + 1, y + 1), (x + y) % 2 ? odd : even, between, 1);
}
const parts = (paint: string): number[] => [1, 3, 5].map((at) => Number.parseInt(paint.slice(at, at + 2), 16));
const between = (from: string, to: string, share: number): string => {
  const [a, b] = [parts(from), parts(to)];
  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * share).toString(16).padStart(2, '0')).join('');
};

const DRAWN: Readonly<Record<OwnRoom, { floor(draw: Brush): void; wall(draw: Brush, wall: Wall): void }>> = {
  royal: {
    // Warm marble in a chequer with a small gold diamond at every crossing.
    floor(draw) {
      chequers(draw, '#DDD3C2', '#EFE9DE', 'rgba(201,189,169,.65)');
      for (let y = 1; y < draw.NY; y++) {
        for (let x = 1; x < draw.NX; x++) {
          const [px, py] = iso(x, y);
          draw.fill([[px - 3, py], [px, py - 1.5], [px + 3, py], [px, py + 1.5]], 'rgba(212,175,103,.75)');
        }
      }
    },
    // Skirting, a dado of panels, a gold rail, tall panels in gold frames, and a cornice.
    wall(draw, wall) {
      const n = draw.longOf(wall);
      const gold = '#D4AF67';
      const faint = 'rgba(212,175,103,.85)';
      draw.band(wall, 0, 0.09, '#E2D9C9');
      draw.trace(wall, [[0, WH * 0.09], [n, WH * 0.09]], '#FBF8F2', 1.2);
      draw.trace(wall, [[0, 1], [n, 1]], '#BFAEA0', 1);
      draw.band(wall, 0.09, 0.36, wall ? '#EAE2D3' : '#F4EFE4');
      for (let u = 0; u + 1.5 <= n + 0.01; u += 1.5) {
        draw.trace(wall, frame(u + 0.18, u + 1.32, WH * 0.13, WH * 0.32), gold, 1.2, true);
        draw.trace(wall, frame(u + 0.24, u + 1.26, WH * 0.13 + 3, WH * 0.32 - 3), '#D3C7B4', 1, true);
      }
      draw.band(wall, 0.36, 0.373, '#CBBFA9');
      draw.band(wall, 0.373, 0.387, gold);
      draw.band(wall, 0.387, 0.4, '#FAF6EE');
      draw.band(wall, 0.4, 0.91, wall ? '#EFE8DA' : '#F7F3EA');
      for (let u = 0; u + 2 <= n + 0.01; u += 2) {
        draw.trace(wall, frame(u + 0.25, u + 1.75, WH * 0.45, WH * 0.86), faint, 1.4, true);
        draw.trace(wall, frame(u + 0.36, u + 1.64, WH * 0.45 + 6, WH * 0.86 - 6), faint, 1, true);
      }
      draw.band(wall, 0.91, 0.95, '#EAE1D0');
      draw.trace(wall, [[0, WH * 0.93], [n, WH * 0.93]], gold, 1);
      draw.band(wall, 0.95, 1, '#EDE5D6');
    },
  },
  sea: {
    // Sea-stone tiles, with a few pale drops near the corners.
    floor(draw) {
      const { NX, NY } = draw;
      chequers(draw, '#67A7C0', '#5A9AB4', 'rgba(73,130,155,.6)');
      for (const [x, y] of [[0.5, NY - USUAL + 14.4], [1.3, NY - USUAL + 13.8], [NX - USUAL + 14.3, 0.6], [NX - USUAL + 14.5, NY - USUAL + 14.3], [NX - USUAL + 13.7, NY - USUAL + 14.6]] as const) draw.spot(...iso(x, y), 5, 2.6, 'rgba(214,236,242,.35)');
    },
    // Two windows into the sea: deep blue below to light above, shafts of daylight, the sea bed and its corals, and brass posts.
    wall(draw, wall) {
      const n = draw.longOf(wall);
      const [top, low] = [WH * 0.91, WH * 0.09];
      const bed = (u: number): number => WH * (0.15 + 0.04 * Math.sin(u * 1.3 + wall * 2) + 0.025 * Math.sin(u * 3.1 + wall));
      const steps = 40;
      for (let i = 0; i < steps; i++) {
        const share = (i + 0.5) / steps;
        const paint = share < 0.45 ? between('#144666', '#206E92', share / 0.45) : between('#206E92', '#48B4C9', (share - 0.45) / 0.55);
        const [from, to] = [low + ((top - low) * i) / steps, low + ((top - low) * (i + 1)) / steps];
        // Each reaches under the next, so that no light shows between them.
        draw.patch(wall, frame(0, n, from, Math.min(top, to + 1)), paint);
      }
      for (const u of [1.2, 5.8, 10.4, 15].filter((at) => at + 2.5 <= n)) draw.patch(wall, [[u, top], [u + 1.1, top], [u + 2.5, WH * 0.36], [u + 1.9, WH * 0.36]], 'rgba(184,250,255,.11)');
      const along: Point[] = [];
      for (let u = 0; u <= n + 0.01; u += 0.25) along.push([u, bed(u)]);
      draw.patch(wall, [[0, low], ...along, [n, low]], '#1E5978');
      for (let i = 0; i < 6; i++) {
        const u = 0.8 + (i * (n - 1.6)) / 5 + chance(i + wall * 9) * 0.9;
        const [x, y] = onWall(wall, u, bed(u) - 2);
        const h = 12 + chance(i * 3 + wall) * 12;
        const paint = i % 2 ? '#D97874' : '#E6A36A';
        const branch = (a: Point, b: Point): void => {
          draw.line([a, b], paint, 4, false);
          draw.spot(...a, 2, 2, paint);
          draw.spot(...b, 2, 2, paint);
        };
        branch([x, y], [x, y - h]);
        branch([x, y - h * 0.45], [x - h * 0.35, y - h * 0.8]);
        branch([x, y - h * 0.6], [x + h * 0.3, y - h * 0.95]);
      }
      for (const u of [2.6, 7.6, 12.6].filter((at) => at + 1.5 <= n)) draw.patch(wall, [[u, WH * 0.3], [u + 0.45, WH * 0.3], [u + 1.5, WH * 0.84], [u + 1.05, WH * 0.84]], 'rgba(255,255,255,.12)');
      for (let u = wall ? 0 : 5; u < n; u += 5) {
        draw.both(frame(u, u + 0.13, low, top).map(([a, z]) => onWall(wall, a, z)), '#C79B58', '#1D334A', 1.2);
        for (let z = low + 10; z < top; z += 22) {
          const [x, y] = onWall(wall, u + 0.065, z);
          draw.fill([[x - 1, y - 1], [x + 1, y - 1], [x + 1, y + 1], [x - 1, y + 1]], '#7A5726');
        }
      }
      draw.band(wall, 0, 0.09, '#2C5975');
      draw.trace(wall, [[0, low], [n, low]], '#7BB8CE', 1);
      for (let u = 0.25; u < n; u += 0.5) draw.spot(...onWall(wall, u, WH * 0.045), 1.6, 1.6, '#C79B58');
      draw.band(wall, 0.91, 0.95, '#C79B58');
      for (let u = 0.25; u < n; u += 0.5) draw.spot(...onWall(wall, u, WH * 0.93), 1.3, 1.3, '#7A5726');
      draw.band(wall, 0.95, 1, '#4D7F9C');
    },
  },
  zen: {
    // Straw mats two by one, laid turn about, each with its weave and its dark border.
    floor(draw) {
      const { NX, NY } = draw;
      for (let by = 0; by < NY; by += 2) {
        for (let bx = 0; bx < NX; bx += 2) {
          const lying = ((bx + by) / 2) % 2 === 0;
          const mats = lying ? [[bx, by, bx + 2, by + 1], [bx, by + 1, bx + 2, by + 2]] : [[bx, by, bx + 1, by + 2], [bx + 1, by, bx + 2, by + 2]];
          mats.forEach(([x0, y0, x2, y2], i) => {
            const [x1, y1] = [Math.min(x2!, NX), Math.min(y2!, NY)];
            if (x1 <= x0! || y1 <= y0!) return;
            draw.fill(cell(x0!, y0!, x1, y1), (bx / 2 + by / 2 + i) % 2 ? '#CFC999' : '#D8D3A8');
            const [wide, deep] = [x1 - x0!, y1 - y0!];
            const along = wide >= deep;
            for (let k = 0.1; k < (along ? wide : deep) - 0.02; k += 0.1) {
              draw.line(along ? [iso(x0! + k, y0!), iso(x0! + k, y1)] : [iso(x0!, y0! + k), iso(x1, y0! + k)], 'rgba(120,110,60,.16)', 1, false);
            }
            draw.line(cell(x0!, y0!, x1, y1), '#4E5F4D', 2.5, true);
          });
        }
      }
    },
    // Clay walls between cypress posts, a rail at the middle, and a row of lattice under the ceiling.
    wall(draw, wall) {
      const n = draw.longOf(wall);
      const wood = wall ? '#7A5032' : '#8C5E3C';
      const dark = '#3A281E';
      const across = (at: number, paint: string, width: number): void => draw.trace(wall, [[0, WH * at], [n, WH * at]], paint, width);
      draw.band(wall, 0.07, 0.36, wall ? '#DDD3BC' : '#E6DEC9');
      draw.band(wall, 0.41, 0.88, wall ? '#E6DCC6' : '#F0E8D6');
      draw.band(wall, 0.36, 0.41, wood);
      across(0.36, dark, 1);
      across(0.41, dark, 1);
      draw.band(wall, 0.88, 0.905, wood);
      draw.band(wall, 0.905, 0.95, '#D9C3A0');
      for (let u = 0.125; u < n; u += 0.25) draw.trace(wall, [[u, WH * 0.905], [u, WH * 0.95]], '#A57550', 1.2);
      across(0.95, dark, 1);
      draw.band(wall, 0.95, 1, '#C8B89E');
      draw.band(wall, 0, 0.07, '#73492D');
      across(0.07, '#A57550', 1);
      for (let u = wall ? 0 : 3; u < n; u += 3) draw.both(frame(u, u + 0.11, 0, WH * 0.95).map(([a, z]) => onWall(wall, a, z)), wood, dark, 1);
    },
  },
  loft: {
    // Pale oak, three boards to a tile, turned from one tile to the next.
    floor(draw) {
      const boards = ['#E4C79F', '#DCBA8E', '#D4AF81'];
      for (let y = 0; y < draw.NY; y++) {
        for (let x = 0; x < draw.NX; x++) {
          for (let k = 0; k < 3; k++) {
            const board = (x + y) % 2 ? cell(x, y + k / 3, x + 1, y + (k + 1) / 3) : cell(x + k / 3, y, x + (k + 1) / 3, y + 1);
            draw.both(board, boards[Math.floor(chance(x * 31 + y * 17 + k) * 3)]!, 'rgba(190,150,104,.45)', 1);
          }
        }
      }
    },
    // Red brick on the left, smooth concrete on the right, black iron at the foot and in the corner.
    wall(draw, wall) {
      const n = draw.longOf(wall);
      if (wall === 0) {
        draw.band(wall, 0.07, 0.95, '#DDD0C4');
        const bricks = ['#C0735B', '#B56750', '#AA5E49'];
        const course = WH * 0.045;
        for (let r = 0, z = WH * 0.07; z < WH * 0.95 - 2; r++, z += course) {
          for (let u = r % 2 ? -0.25 : 0; u < n; u += 0.5) {
            const [from, to] = [Math.max(0, u + 0.025), Math.min(n, u + 0.475)];
            if (to - from < 0.05) continue;
            draw.patch(wall, frame(from, to, z + 1, Math.min(WH * 0.95, z + course - 2)), bricks[Math.floor(chance(r * 31 + u * 7) * 3)]!);
          }
        }
      } else {
        draw.band(wall, 0.07, 0.95, '#E2DDD4');
        for (let u = 3; u < n; u += 3) draw.trace(wall, [[u, WH * 0.07], [u, WH * 0.95]], 'rgba(207,200,188,.9)', 1);
        for (let u = 1.5; u < n; u += 3) for (const z of [0.3, 0.62]) for (const beside of [-0.6, 0.6]) draw.spot(...onWall(wall, u + beside, WH * z), 1.6, 1.6, 'rgba(150,140,128,.35)');
      }
      draw.band(wall, 0, 0.07, '#3B3E45');
      draw.trace(wall, [[0, WH * 0.07], [n, WH * 0.07]], '#5C606A', 1);
      draw.band(wall, 0.95, 1, '#C8C4BC');
      if (wall === 1) draw.patch(wall, frame(0, 0.08, 0, WH), '#3B3E45');
    },
  },
};

/** The floor of a room of this style, this large, in these shades. */
export function ownFloor(style: OwnRoom, grid: Grid, shade: Shade): Shape[] {
  const draw = brush(grid, shade);
  DRAWN[style].floor(draw);
  return draw.out;
}
/** What is on the two walls of a room of this style, over their own colour. */
export function ownWalls(style: OwnRoom, grid: Grid, shades: readonly [Shade, Shade]): Shape[] {
  return ([0, 1] as const).flatMap((wall) => {
    const draw = brush(grid, shades[wall]);
    DRAWN[style].wall(draw, wall);
    return draw.out;
  });
}
