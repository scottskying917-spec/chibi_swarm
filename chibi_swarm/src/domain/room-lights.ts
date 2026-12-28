import type { AssetImage } from '../contracts/asset-manifest.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { facingOf, FURNITURE, gridOf, kindsIn, onFloor, pictureOf, type Grid } from './room.ts';
import { boxOf, iso } from './room-view.ts';

/**
 * What moves in a room by itself at a moment, besides the people: its lights, and the small things that drift in it.
 * All of it lies on the floor and the walls, under the pieces and the people. Nothing flashes: the quickest change is
 * a slow breath. Ported from the approved sample's `club` and the `fx` of its other rooms. The club's own answers at a
 * number of moments are test material.
 */
export type Light =
  /**
   * Light that is strongest in its middle and fades evenly to nothing at its rim, added to what is under it, or drawn
   * `over` it. `floor`: it is seen only where the floor is.
   */
  | { key: string; is: 'glow'; floor: boolean; x: number; y: number; rx: number; ry: number; colour: string; alpha: number; over?: true }
  /** A line with round corners, `added` to what is under it or drawn over it. */
  | { key: string; is: 'line'; points: number[]; width: number; colour: string; alpha: number; added: boolean }
  /** One of a few shapes, drawn over what is under it where `at` puts it. */
  | { key: string; is: 'shape'; shape: LightShape; floor: boolean; at: Affine; colour: string; alpha: number };
/**
 * The shapes, each as it is drawn with nothing done to it: `beam` the square from (0, 0) to (1, 1), strongest along
 * its top and fading to nothing at its foot; the others around (0, 0) in points of the room.
 */
export type LightShape = 'beam' | 'mote' | 'petal' | 'ripple' | 'fish' | 'jelly' | 'bubble';
/** Where a shape's own (x, y) comes to: (a·x + c·y + e, b·x + d·y + f). */
export type Affine = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

const { wallHeight: WH } = FURNITURE.grid;

/** The floor, as a shape on the picture: what lies on the floor is cut off at its edge. */
export const floorOf = ({ columns, rows }: Grid): number[] => [iso(0, 0), iso(columns, 0), iso(columns, rows), iso(0, rows)].flat();

const NEON = ['#ff4fd8', '#a66bff', '#3cf2ff'] as const;
const channels = (colour: string): number[] => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
/** The colour a share of the way from one to another. */
function mixed(from: string, to: string, share: number): string {
  const [a, b] = [channels(from), channels(to)];
  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * share).toString(16).padStart(2, '0')).join('');
}
/** Magenta to violet to cyan and round again, once for every whole number. */
function cycle(turn: number): string {
  const at = (((turn % 1) + 1) % 1) * 3;
  const i = Math.floor(at);
  return mixed(NEON[i]!, NEON[(i + 1) % 3]!, at - i);
}
/** A number from 0 to 1 that is always the same for the same `n`, and looks like chance from one `n` to the next. */
export function chance(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/**
 * How bright a sign is: a slow breath of four seconds, and every 12 to 20 seconds two quick dips, at a time of its
 * own. It only dims, it never flashes.
 */
function blink(id: number, seconds: number): number {
  const every = 12 + chance(id) * 8;
  const into = (seconds + chance(id + 9) * every) % every;
  if (into < 0.6) return [1, 0.45, 0.95, 0.5, 1][Math.floor(into / 0.12)]!;
  return 0.88 + 0.12 * Math.sin((seconds * Math.PI) / 2 + id);
}

/** The three pools on the floor: colour, how many seconds one round takes, and how far ahead it starts. */
const POOLS = [
  [NEON[0], 16, 0],
  [NEON[2], 14.2, 2.1],
  ['#b36bff', 17.6, 4.2],
] as const;
/** The two lines of neon: how high on the wall (a share of its height), and how far ahead in the round of colours. */
const STRIPS = [
  [0.09, 0],
  [0.43, 0.5],
] as const;

/**
 * The lights of a club room `seconds` into its time, the first drawn first: three pools of light that drift over the
 * floor, two lines of neon along the walls, and the wall lit up behind each sign. (In the sample a screen in use also
 * threw light on the floor before it: here none does, whoever plays there.)
 */
export function clubLights(room: RoomTemplate, images: Readonly<Record<string, AssetImage>>, seconds: number): Light[] {
  const kinds = kindsIn(room);
  const { columns: NX, rows: NY } = gridOf(room);
  const [middle, about] = [NX / 2, 0.32 * NX];
  const lights: Light[] = [];
  POOLS.forEach(([colour, every, ahead], n) => {
    const turn = (seconds / every) * 2 * Math.PI + ahead;
    const [x, y] = iso(middle + Math.sin(turn) * about, middle + Math.sin(turn * 1.37 + 1) * about);
    lights.push({ key: `pool:${n}`, is: 'glow', floor: true, x, y, rx: 165, ry: 82.5, colour, alpha: 0.11 });
  });
  STRIPS.forEach(([height, ahead], n) => {
    const turn = seconds / 11 + ahead;
    const colour = cycle(turn);
    const alpha = 0.27 + 0.08 * Math.sin(turn * 2 * Math.PI);
    const z = WH * height;
    const points = [iso(0, NY, z), iso(0, 0, z), iso(NX, 0, z)].flat();
    lights.push({ key: `strip:${n}:near`, is: 'line', points, width: 8, colour, alpha, added: true });
    lights.push({ key: `strip:${n}:far`, is: 'line', points, width: 14, colour, alpha: alpha * 0.6, added: true });
    lights.push({ key: `strip:${n}:core`, is: 'line', points, width: 2, colour: mixed(colour, '#ffffff', 0.62), alpha: 1, added: false });
  });
  for (const piece of room.pieces) {
    const colour = kinds[piece.kind]!.glow;
    const picture = pictureOf(room, piece.kind, (name) => Object.hasOwn(images, name));
    if (colour === undefined || picture === null) continue;
    const box = boxOf(kinds, room.pieces, piece, images[picture]!);
    const r = box.w * 0.95;
    lights.push({ key: `sign:${piece.id}`, is: 'glow', floor: false, x: box.x + box.w / 2, y: box.y + box.h / 2, rx: r, ry: r, colour, alpha: 0.18 * blink(piece.id, seconds) });
  }
  return lights;
}

/** A spot of a wall: `along` it from the corner in tiles, `up` it in points. */
const onWall = (wall: 'x0' | 'y0', along: number, up: number): readonly [number, number] => (wall === 'y0' ? iso(along, 0, up) : iso(0, along, up));
type Window = { id: number; wall: 'x0' | 'y0'; at: number; length: number };
function windowsOf(room: RoomTemplate): Window[] {
  const kinds = kindsIn(room);
  return room.pieces.flatMap((piece) => (piece.kind === 'window' && 'wall' in piece ? [{ id: piece.id, wall: piece.wall, at: piece.at, length: kinds.window!.wall!.length }] : []));
}
/** A spot of the floor by a window's own measure: `along` its wall, and `out` from it. */
const before = (wall: 'x0' | 'y0', along: number, out: number, up = 0): readonly [number, number] => (wall === 'y0' ? iso(along, out, up) : iso(out, along, up));

/** The daylight each window throws on the floor: how far it reaches and how much it leans, in tiles. It breathes once in `every` seconds. */
const [REACH, LEAN] = [4.2, 1.4];
function beams(windows: readonly Window[], seconds: number, colour: string, least: number, most: number, every: number): Light[] {
  const alpha = least + (most - least) * (0.5 + 0.5 * Math.sin((seconds * 2 * Math.PI) / every));
  return windows.map(({ id, wall, at, length }) => {
    const [x, y] = before(wall, at, 0);
    const [ax, ay] = before(wall, at + length, 0);
    const [bx, by] = before(wall, at + LEAN, REACH);
    return { key: `beam:${id}`, is: 'shape', shape: 'beam', floor: true, at: [ax - x, ay - y, bx - x, by - y, x, y], colour, alpha };
  });
}

/** Specks that float in the daylight, drifting slowly up and away from the window. One comes and goes softly at both ends of both its ways: it is never seen to jump. */
function motes(windows: readonly Window[], seconds: number, colour: string, count: number, seed: number): Light[] {
  if (windows.length === 0) return [];
  return Array.from({ length: count }, (_, i): Light => {
    const { wall, at, length } = windows[i % windows.length]!;
    const away = (chance(i * 3 + seed) + (seconds * 0.05) / 3.2) % 1;
    const risen = (chance(i * 7 + seed) + (seconds * 1.2) / 90) % 1;
    const [out, up] = [0.4 + away * 3.2, 14 + risen * 90];
    const soft = (way: number) => Math.min(1, way * 8, (1 - way) * 3);
    const [x, y] = before(wall, at + chance(i + seed) * length + out * 0.33, out, up);
    return { key: `mote:${i}`, is: 'shape', shape: 'mote', floor: false, at: [1, 0, 0, 1, x, y], colour, alpha: (0.35 + 0.2 * Math.sin(seconds * 0.8 + i)) * soft(away) * soft(risen) };
  });
}

/** The wall and the floor lit up behind each thing that shines, in a slow breath of its own. */
function shining(room: RoomTemplate, images: Readonly<Record<string, AssetImage>>, seconds: number, alpha: number): Light[] {
  const kinds = kindsIn(room);
  return room.pieces.flatMap((piece): Light[] => {
    const colour = kinds[piece.kind]!.glow;
    const picture = pictureOf(room, piece.kind, (name) => Object.hasOwn(images, name));
    if (colour === undefined || picture === null) return [];
    const box = boxOf(kinds, room.pieces, piece, images[picture]!);
    const r = box.w * 0.95;
    return [{ key: `shine:${piece.id}`, is: 'glow', floor: false, x: box.x + box.w / 2, y: box.y + box.h / 2, rx: r, ry: r, colour, alpha: alpha * (0.88 + 0.12 * Math.sin((seconds * Math.PI) / 4 + piece.id)), over: true }];
  });
}

/** The warm light of the fire on the tile before each fireplace, where one stands to warm its hands. */
function firelight(room: RoomTemplate, seconds: number): Light[] {
  const kinds = kindsIn(room);
  const { columns, rows } = gridOf(room);
  return room.pieces.flatMap((piece): Light[] => {
    if (piece.kind !== 'arcade' || !onFloor(piece)) return [];
    const [tx, ty] = facingOf(kinds.arcade!, piece.turned) === 'y' ? [piece.x, piece.y + 1] : [piece.x + 1, piece.y];
    if (tx >= columns || ty >= rows) return [];
    const [x, y] = iso(tx + 0.5, ty + 0.5);
    return [{ key: `fire:${piece.id}`, is: 'glow', floor: true, x, y, rx: 110, ry: 55, colour: '#FFB86B', alpha: 0.09 + 0.025 * Math.sin(seconds * 1.8 + piece.id), over: true }];
  });
}

/** What moves in the sea room: light that ripples over the floor; fish in threes, two jellyfish and bubbles behind the glass. */
function seaLife({ columns, rows }: Grid, seconds: number): Light[] {
  const lengthOf = (wall: 'x0' | 'y0'): number => (wall === 'y0' ? columns : rows);
  const lights: Light[] = [];
  for (let i = 0; i < 22; i++) {
    const turn = (seconds / 14) * 2 * Math.PI + i;
    const [x, y] = iso(1 + ((i * 37) % (columns - 2)) + Math.sin(turn) * 0.6, 1 + ((i * 53) % (rows - 2)) + Math.cos(turn * 0.8) * 0.6);
    // An oval turned by its own angle, wider and narrower by turns, lying flat on the floor.
    const wide = 1 + (8 / 34) * Math.sin(turn * 1.3);
    lights.push({ key: `ripple:${i}`, is: 'shape', shape: 'ripple', floor: true, at: [Math.cos(i) * wide, 0.5 * Math.sin(i) * wide, -Math.sin(i), 0.5 * Math.cos(i), x, y], colour: '#C8FAFF', alpha: 0.1 });
  }
  for (let school = 0; school < 6; school++) {
    const wall = school % 2 === 1 ? 'y0' : 'x0';
    const length = lengthOf(wall);
    const way = chance(school + 3) > 0.5 ? 1 : -1;
    const first = ((((chance(school + 7) * length + seconds * (0.18 + chance(school) * 0.1) * way) % (length + 2)) + length + 2) % (length + 2)) - 1;
    const up = WH * (0.46 + chance(school + 11) * 0.34) + Math.sin(seconds * 0.9 + school) * 4;
    const facing = (wall === 'y0' ? 1 : -1) * way;
    for (let i = 0; i < 3; i++) {
      const along = first - way * i * 0.24;
      // Past the end of the glass it is out of sight, and swims in again at the other end.
      if (along < 0.3 || along > length - 0.3) continue;
      const [x, y] = onWall(wall, along, up + (i % 2 === 1 ? 7 : -3));
      lights.push({ key: `fish:${school}:${i}`, is: 'shape', shape: 'fish', floor: false, at: [facing, 0, 0, 1, x, y], colour: school % 3 > 0 ? '#FFD166' : '#FF8674', alpha: 1 });
    }
  }
  for (let i = 0; i < 2; i++) {
    const [x, y] = onWall(i === 1 ? 'y0' : 'x0', 3.2 + i * 6.5 + Math.sin(seconds / 9 + i) * 1.1, WH * 0.62 + Math.sin((seconds * Math.PI) / 3 + i * 2) * 9);
    lights.push({ key: `jelly:${i}`, is: 'shape', shape: 'jelly', floor: false, at: [1, 0, 0.13 * Math.sin(seconds * 2 + i), 1, x, y], colour: '#9CF7F0', alpha: 0.65 });
  }
  for (let i = 0; i < 10; i++) {
    const wall = i % 2 === 1 ? 'y0' : 'x0';
    const up = WH * (0.18 + ((seconds / (8 + chance(i) * 4) + chance(i + 5)) % 1) * 0.7);
    const [x, y] = onWall(wall, 1 + chance(i + 2) * (lengthOf(wall) - 2) + Math.sin(seconds + i) * 0.1, up);
    const size = 1.4 + chance(i + 8) * 1.2;
    lights.push({ key: `bubble:${i}`, is: 'shape', shape: 'bubble', floor: false, at: [size, 0, 0, size, x, y], colour: '#FFFFFF', alpha: 0.35 });
  }
  return lights;
}

/** Petals of cherry blossom that drift in at the windows of the right wall, softly there and gone before they lie on the floor. */
function petals(windows: readonly Window[], seconds: number): Light[] {
  const open = windows.filter((window) => window.wall === 'y0');
  if (open.length === 0) return [];
  return Array.from({ length: 5 }, (_, i): Light => {
    const { at, length } = open[i % open.length]!;
    const fallen = (seconds / (11 + chance(i) * 5) + chance(i + 4)) % 1;
    const [x, y] = iso(at + chance(i + 1) * length + Math.sin(seconds * 0.7 + i) * 0.5, 0.3 + fallen * 3.4, 130 * (1 - fallen));
    const [cos, sin] = [Math.cos(seconds * 1.3 + i), Math.sin(seconds * 1.3 + i)];
    return { key: `petal:${i}`, is: 'shape', shape: 'petal', floor: false, at: [cos, sin, -sin, cos, x, y], colour: i % 2 === 1 ? '#F6B8C6' : '#FCE0E8', alpha: 0.45 * Math.min(1, fallen * 8, (1 - fallen) * 3) };
  });
}

/**
 * What moves in a room by itself `seconds` into its time, the first drawn first. With `seconds` null nothing is to move: the lights stay as they are at the first moment, and what
 * is only there to drift is not there. The plain office has none.
 */
export function roomLights(room: RoomTemplate, images: Readonly<Record<string, AssetImage>>, seconds: number | null): Light[] {
  const t = seconds ?? 0;
  const drifting = seconds !== null;
  switch (room.shell) {
    case 'plain':
      return [];
    case 'club':
      return clubLights(room, images, t);
    case 'royal': {
      const windows = windowsOf(room);
      return [...beams(windows, t, '#FFF4D2', 0.1, 0.14, 18), ...firelight(room, t), ...(drifting ? motes(windows, t, '#F3D58A', 12, 3) : []), ...shining(room, images, t, 0.14)];
    }
    case 'sea':
      return [...seaLife(gridOf(room), t), ...shining(room, images, t, 0.18)];
    case 'zen': {
      const windows = windowsOf(room);
      return [...beams(windows, t, '#FFF4D2', 0.07, 0.11, 14), ...(drifting ? petals(windows, t) : []), ...shining(room, images, t, 0.16)];
    }
    case 'loft': {
      const windows = windowsOf(room);
      return [...beams(windows, t, '#FFF8E3', 0.08, 0.11, 16), ...(drifting ? motes(windows, t, '#F5D58A', 8, 11) : []), ...shining(room, images, t, 0.16)];
    }
  }
}
