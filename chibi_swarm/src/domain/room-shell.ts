import type { RoomTemplate } from '../contracts/office-data.ts';
import { isDark, ROOM_COLOURS, shadeOf } from './room-colours.ts';
import { FURNITURE, gridOf, type Grid } from './room.ts';
import { iso } from './room-view.ts';
import { OWN_COLOURS, ownFloor, ownWalls } from './room-walls.ts';

/**
 * An empty room: the slab the floor lies on, the floor, the two walls with their skirting, and the tops and cut ends
 * of the walls, as shapes in the order they are drawn. Ported from the approved sample, whose own shapes for the two
 * rooms drawn from colours alone are the test material. In other colours it is the
 * same drawing in other shades. Nothing here draws.
 */

/** One shape, in the room's own points (the far corner of the floor is 0,0): filled, or its outline drawn. A stroke that is not closed is a line. Corners of a stroke are round. */
export type Shape = { is: 'fill'; paint: string; points: number[] } | { is: 'stroke'; paint: string; width: number; closed: boolean; points: number[] };

const { tile: T, rise: HH, wallHeight: WH } = FURNITURE.grid;
/** How thick the slab under the floor is, and how thick the walls are seen from above. */
const SLAB = 16;
const THICK = 10;
/** Around the room when it is fitted into a space: to each side, and above and below. */
const BESIDE = 15;
const ABOVE = 12;
const BELOW = 28;

type Point = [number, number];
const up = ([x, y]: Point, by: number): Point => [x, y - by];

/** The plain office is drawn in these, the app's own. Of two, the first is for the left of the picture. */
const PLAIN = {
  sides: ['#c3ccd8', '#adb8c7'],
  floor: ['#e7edf4', '#f2f5f9', '#d4deea'],
  under: '#eef2f7',
  wall: ['#d5e2ef', '#e3ecf5'],
  /** The lower part of each wall, up to `dadoHeight`, and the line around it. */
  dado: ['#c3d4e6', '#d2dfed'],
  dadoLine: ['#9fb3c9', '#a9bbcf'],
  dadoHeight: 58,
  skirting: ['#c9a478', '#d9b68c'],
  skirtingHeight: 10,
  top: '#f7fafd',
  ends: ['#b7c7d9', '#c6d3e2'],
} as const;
/** The gaming room: the light that washes the top fifth of each wall. */
const WASH = ['rgba(166,107,255,.06)', 'rgba(166,107,255,.05)'] as const;

/** The colour that most of a style's floor is in, and most of each of its walls: what another colour takes the place of. */
export function ownColours({ shell, palette }: RoomTemplate): { readonly floor: string; readonly wall: readonly [string, string] } {
  if (shell === 'plain') return { floor: PLAIN.floor[0], wall: [PLAIN.wall[0], PLAIN.wall[0]] };
  if (shell === 'club') return { floor: palette!.floor![0], wall: [palette!.wall[0], palette!.wall[0]] };
  return OWN_COLOURS[shell];
}

/** The shapes of a room with nothing in it, the first drawn first. */
export function roomShell(room: RoomTemplate): Shape[] {
  const grid = gridOf(room);
  const { columns: NX, rows: NY } = grid;
  const own = ownColours(room);
  const floorShade = shadeOf(ROOM_COLOURS.floor, room.floor, own.floor);
  const wallShades = [shadeOf(ROOM_COLOURS.wall, room.wall, own.wall[0]), shadeOf(ROOM_COLOURS.wall, room.wall, own.wall[1])] as const;
  const [leftShade, rightShade] = wallShades;
  const out: Shape[] = [];
  const fill = (points: Point[], paint: string): void => void out.push({ is: 'fill', paint, points: points.flat() });
  const line = (points: Point[], paint: string, width: number, closed: boolean = true): void => void out.push({ is: 'stroke', paint, width, closed, points: points.flat() });
  const both = (points: Point[], paint: string, edge: string, width: number = 2): void => {
    fill(points, paint);
    line(points, edge, width);
  };
  const ink = room.ink;
  // The floor's corners: the far one, the left one, the right one, the near one.
  const [A, L, R, B] = [iso(0, 0), iso(0, NY), iso(NX, 0), iso(NX, NY)];
  const leftWall = (from: number, to: number): Point[] => [up(L, from), up(A, from), up(A, to), up(L, to)];
  const rightWall = (from: number, to: number): Point[] => [up(A, from), up(R, from), up(R, to), up(A, to)];
  const tiles = (odd: string, even: string, between: string): void => {
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) both([iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)], floorShade((x + y) % 2 ? odd : even), floorShade(between), 1);
  };
  const slab = (sides: readonly [string, string]): void => {
    both([L, B, [B[0], B[1] + SLAB], [L[0], L[1] + SLAB]], floorShade(sides[0]), ink);
    both([B, R, [R[0], R[1] + SLAB], [B[0], B[1] + SLAB]], floorShade(sides[1]), ink);
  };
  // The walls seen from above: their top, then the cut end of each, then the floor's edge over everything.
  const tops = (top: string, ends: readonly [string, string]): void => {
    const [a, l, r] = [up(A, WH), up(L, WH), up(R, WH)];
    both([l, a, r, [r[0] + THICK, r[1] - THICK / 2], [a[0], a[1] - THICK], [l[0] - THICK, l[1] - THICK / 2]], leftShade(top), ink);
    both([l, L, [L[0] - THICK, L[1] - THICK / 2], [l[0] - THICK, l[1] - THICK / 2]], leftShade(ends[0]), ink);
    both([r, R, [R[0] + THICK, R[1] - THICK / 2], [r[0] + THICK, r[1] - THICK / 2]], rightShade(ends[1]), ink);
    line([A, R, B, L], ink, 2);
  };

  if (room.shell === 'plain') {
    slab(PLAIN.sides);
    fill([A, R, B, L], floorShade(PLAIN.under));
    tiles(...PLAIN.floor);
    both(leftWall(0, WH), leftShade(PLAIN.wall[0]), ink);
    both(rightWall(0, WH), rightShade(PLAIN.wall[1]), ink);
    both(leftWall(0, PLAIN.dadoHeight), leftShade(PLAIN.dado[0]), leftShade(PLAIN.dadoLine[0]), 1.5);
    both(rightWall(0, PLAIN.dadoHeight), rightShade(PLAIN.dado[1]), rightShade(PLAIN.dadoLine[1]), 1.5);
    both(leftWall(0, PLAIN.skirtingHeight), leftShade(PLAIN.skirting[0]), ink, 1.5);
    both(rightWall(0, PLAIN.skirtingHeight), rightShade(PLAIN.skirting[1]), ink, 1.5);
    tops(PLAIN.top, PLAIN.ends);
    return out;
  }

  if (room.shell !== 'club') {
    const { sides, wall, top, ends } = room.palette!;
    slab(sides);
    out.push(...ownFloor(room.shell, grid, floorShade));
    fill(leftWall(0, WH), leftShade(wall[0]));
    fill(rightWall(0, WH), rightShade(wall[1]));
    out.push(...ownWalls(room.shell, grid, wallShades));
    line(leftWall(0, WH), ink, 2);
    line(rightWall(0, WH), ink, 2);
    tops(top, ends);
    return out;
  }

  // The gaming room, bottom to top: skirting to 8% of the wall's height, panels with a groove every half tile from 10% to 42%, plain wall above, washed by light at the top.
  const { sides, floor, wall, groove, base, top, ends } = room.palette!;
  slab(sides);
  tiles(floor![0], floor![1], floor![2]);
  both(leftWall(0, WH), leftShade(wall[0]), ink);
  both(rightWall(0, WH), rightShade(wall[1]), ink);
  fill(leftWall(WH * 0.8, WH), WASH[0]);
  fill(rightWall(WH * 0.8, WH), WASH[1]);
  const grooves = (paint: string, tilesLong: number, at: (along: number) => Point): void => {
    for (let i = 1; i < 2 * tilesLong; i++) line([up(at(i / 2), WH * 0.1), up(at(i / 2), WH * 0.42)], paint, 1, false);
  };
  grooves(leftShade(groove![0]), NY, (along) => iso(0, along));
  grooves(rightShade(groove![1]), NX, (along) => iso(along, 0));
  both(leftWall(0, WH * 0.08), leftShade(base![0]), ink, 1.5);
  both(rightWall(0, WH * 0.08), rightShade(base![1]), ink, 1.5);
  line([up(L, WH * 0.08 - 1), up(A, WH * 0.08 - 1), up(R, WH * 0.08 - 1)], leftShade(base![2]), 1.5, false);
  tops(top, ends);
  return out;
}

const [NIGHT, DAY] = ['#150e22', '#cfe0ee'];
/** What is seen around a room: its own colour where it has one, dark around a dark room, pale around any other. Walls that make a light room dark, or a dark one light, have it be night or day around it too. */
export function skyOf(room: RoomTemplate): string {
  const around = room.dark ? NIGHT : DAY;
  const own = room.palette?.sky ?? (room.shell === 'club' ? NIGHT : around);
  return room.wall === undefined || isDark(own) === room.dark ? own : around;
}

/** A paint as a colour and how much of it shows: `#rrggbb`, or `rgba(r,g,b,a)` as the room data writes it. */
export function paintOf(paint: string): { color: number; alpha: number } {
  if (paint.startsWith('#')) return { color: Number.parseInt(paint.slice(1), 16), alpha: 1 };
  const [r, g, b, a] = paint.slice(paint.indexOf('(') + 1, paint.lastIndexOf(')')).split(',').map(Number) as [number, number, number, number];
  return { color: (r << 16) | (g << 8) | b, alpha: a };
}

/**
 * How a room is fitted into a space of the window: as large as fits whole, walls and slab and a little around them,
 * in the middle of the space. `scale` is how large a point of the room is drawn; `x`, `y` is where the far corner of
 * its floor comes.
 */
export function fitRoom(space: { x: number; y: number; w: number; h: number }, grid: Grid): { scale: number; x: number; y: number } {
  const { scale, x, y } = viewRoom(space, 1, [0, 0], grid);
  return { scale, x, y };
}

/** How much larger than fitted a room can be looked at, least first: the person goes up and down these. */
export const ZOOMS: readonly number[] = [1, 1.25, 1.5, 2];

/** The step of `ZOOMS` after `zoom` going `by` (1 nearer, -1 farther); the same step at either end. A zoom that is none of the steps counts as the nearest step below it. */
export function zoomStep(zoom: number, by: 1 | -1): number {
  const at = Math.max(0, ZOOMS.findLastIndex((step) => step <= zoom));
  return ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, at + by))]!;
}

/**
 * How the room is looked at: `zoom`, the step of `ZOOMS` the person chose, and `kept`, how many times larger than that
 * it stands because it kept its size when the chat was unfolded beside it. The bubbles go by `zoom` alone: they keep
 * their size then, too.
 */
export type Look = { readonly zoom: number; readonly kept: number };
export const FITTED: Look = { zoom: 1, kept: 1 };

/** One step nearer or farther. What was kept is let go of last: from there the room is fitted again. */
export function lookStep(look: Look, by: 1 | -1): Look {
  return by === -1 && look.zoom === ZOOMS[0] ? FITTED : { zoom: zoomStep(look.zoom, by), kept: look.kept };
}

/**
 * The same look in a space of another size, the room drawn as large as `scale` says (window points to a point of the
 * room): it is not drawn smaller than that zoom has it there, so in a space that gives it more room it is larger.
 */
export function lookKept(look: Look, scale: number, space: { x: number; y: number; w: number; h: number }, grid: Grid): Look {
  const kept = scale / (fitRoom(space, grid).scale * look.zoom);
  // Less than half a pixel in a hundred is nobody's wish: the room is fitted.
  return { zoom: look.zoom, kept: kept < 1.005 ? 1 : kept };
}

/**
 * How far to the side to move what reaches from `left` to `right` so that it is in a space `wide` wide: no farther
 * than it takes, and what is too wide for the space has its middle in the middle.
 */
export function bringIn(left: number, right: number, wide: number): number {
  if (right - left > wide) return (wide - left - right) / 2;
  return right > wide ? wide - right : left < 0 ? -left : 0;
}

/**
 * Where the room is moved to when it goes from `from` to `to` times as large while the point `around` (window points,
 * from the middle of the space) stays where it is: what is under the pointer stays under it. Around the middle, the
 * room is moved as much farther as it is larger.
 */
export function panAround(pan: readonly [number, number], around: readonly [number, number], from: number, to: number): readonly [number, number] {
  const by = to / from;
  return [around[0] - (around[0] - pan[0]) * by + 0, around[1] - (around[1] - pan[1]) * by + 0];
}

/** How long the room takes to glide from one zoom to another, in milliseconds. */
export const GLIDE_MS = 320;

/**
 * How large the room is drawn `part` of the way (0 to 1, by the time gone) through a glide from `from` to `to` times
 * as large as fitted. It sets off at once and comes to rest gently, and it grows by the same share in the same time
 * (not by the same amount), as a picture pinched larger does. Before the glide it is `from`; at its end and after,
 * `to` exactly.
 */
export function glideAt(from: number, to: number, part: number): number {
  if (part >= 1) return to;
  if (part <= 0) return from;
  const eased = 1 - (1 - part) ** 3;
  return from * (to / from) ** eased;
}

/** How far a wheel is turned for one step of the zoom, in the pixels a wheel event tells of: half a notch of a mouse's wheel, so that every notch is a step. */
export const WHEEL_STEP = 50;

/**
 * A wheel turned by `delta` pixels (away from the person is less than 0) with `carried` left over from the turns
 * before: the step of the zoom it comes to (1 nearer, -1 farther, 0 not yet) and what is left over for the next
 * turn. A turn the other way begins again from nothing, and so does the turn after a step: a turn that comes in one
 * go is one step however large it is (a notch is 100 on one wheel and 300 on another), and only turns too small to
 * be a step by themselves (a touchpad's) add up.
 */
export function wheelTurn(carried: number, delta: number): { step: 1 | -1 | 0; carried: number } {
  const sum = Math.sign(delta) === Math.sign(carried) ? carried + delta : delta;
  if (Math.abs(sum) < WHEEL_STEP) return { step: 0, carried: sum };
  return { step: sum < 0 ? 1 : -1, carried: 0 };
}

/**
 * How a room is looked at in a space of the window: `zoom` times as large as fitted, and moved by `pan` (window
 * points, from the middle of the space). The room is never moved farther than it is larger than the space: no more
 * empty space comes into view than there is when it is fitted, so `pan` comes back as far as it could go. Fitted
 * (`zoom` 1) it cannot be moved at all.
 */
export function viewRoom(
  space: { x: number; y: number; w: number; h: number },
  zoom: number,
  pan: readonly [number, number],
  { columns, rows }: Grid,
): { scale: number; x: number; y: number; pan: readonly [number, number] } {
  const wide = (columns + rows) * T + 2 * BESIDE;
  const tall = WH + ABOVE + (columns + rows) * HH + BELOW;
  const scale = Math.min(space.w / wide, space.h / tall) * zoom;
  const within = (by: number, most: number): number => Math.min(most, Math.max(-most, by)) + 0;
  const moved: readonly [number, number] = [within(pan[0], Math.max(0, (wide * scale - space.w) / 2)), within(pan[1], Math.max(0, (tall * scale - space.h) / 2))];
  return {
    scale,
    x: space.x + space.w / 2 + moved[0] - (((columns - rows) * T) / 2) * scale,
    y: space.y + moved[1] + (WH + ABOVE) * scale + (space.h - tall * scale) / 2,
    pan: moved,
  };
}
