import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import { ROOM_PIECES_MOST } from '../contracts/rooms.ts';
import { footprintOf, FURNITURE, gridOf, isOwnKind, isPutAway, kindsIn, onFloor, type Kinds, type OnFloor, type OnWall } from './room.ts';
import { beforeKeys, DESKS, floorAt, iso, KEYS, rectOf, type Box, type OnTop, type Rect } from './room-view.ts';
import { tr } from '../words/tr.ts';

/**
 * A room arranged by hand: where a piece goes when it is held over a point of the picture, whether it can be there,
 * and the arrangement after it was moved, turned, put away or added. The rules are the approved sample's: what stands
 * shares no tile and stays inside, rugs lie anywhere, what hangs goes on the wall under the pointer, and a small thing
 * goes on the nearest table under it, else on the floor. Nothing here draws, and nothing changes what it is given.
 */
export type Point = readonly [number, number];
export type Pieces = readonly Piece[];

const { tile: T, rise: HH, wallHeight: WH } = FURNITURE.grid;
/** What hangs moves by a quarter of a tile along its wall and by so many points up and down, between these heights; held about as high as its kind usually hangs, it hangs just so. */
const HANG = { along: 0.25, up: 4, lowest: 14, highest: WH - 60, usual: 10 } as const;
/** What is on a table moves by an eighth of a tile, and stays so far from its edge. */
const LIE = { step: 0.125, edge: 0.2 } as const;
/** A keyboard moves by a tenth along the desk, no nearer to its ends than this. */
const KEYS_STEP = 0.1;
const KEYS_EDGE = 0.6;

const within = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));
const onWall = (piece: Piece): piece is OnWall => 'wall' in piece;
const onTop = (piece: Piece): piece is OnTop => 'on' in piece;
const isKeys = ({ kind }: Piece): boolean => kind === 'keyboard';
/** How many tiles there are along this wall. */
const alongOf = (room: RoomTemplate, wall: OnWall['wall']): number => gridOf(room)[wall === 'x0' ? 'rows' : 'columns'];
const meet = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** Whether a piece stands on the floor, where nothing else can: not a rug, and not on a table or a wall. */
const stands = (kinds: Kinds, piece: Piece): piece is OnFloor => onFloor(piece) && kinds[piece.kind]!.floor === undefined;

/** The point of the picture a piece is held by: the middle of its foot; for what hangs, the point of the wall under the middle of it. */
export function footOf(room: RoomTemplate, piece: Piece): Point {
  const kinds = kindsIn(room);
  if (onWall(piece)) {
    const middle = piece.at + kinds[piece.kind]!.wall!.length / 2;
    return [piece.wall === 'x0' ? -middle * T : middle * T, middle * HH - piece.height];
  }
  if (onTop(piece)) {
    const host = room.pieces.find((other): other is OnFloor => other.id === piece.on && onFloor(other))!;
    return iso(host.x + piece.dx, host.y + piece.dy, kinds[host.kind]!.surface);
  }
  const r = rectOf(kinds, piece);
  return iso((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
}

/** What hangs on this wall, so far along it and so high. A door stays on the floor. Its picture is flipped on the wall it was not drawn for. */
export function hung(room: RoomTemplate, { id, kind }: Piece, wall: OnWall['wall'], at: number, height: number): OnWall {
  const { length, native, height: usual } = kindsIn(room)[kind]!.wall!;
  const most = alongOf(room, wall) - length;
  const up = usual === 0 ? 0 : within(usual + Math.round((height - usual) / HANG.up) * HANG.up, HANG.lowest, Math.max(HANG.highest, usual));
  return { id, kind, turned: wall !== (native ?? 'x0'), wall, at: within(Math.round(at / HANG.along) * HANG.along, 0, most), height: up };
}

/** A small thing on a table, so far from the table's corner. A keyboard on a desk turns to whoever sits there and lies within reach. */
export function lying(host: OnFloor, size: readonly [number, number], piece: Piece, dx: number, dy: number): OnTop {
  const { id, kind, turned } = piece;
  if (isKeys(piece) && DESKS.has(host.kind)) {
    const side = within(Math.round((host.turned ? dx : dy) / KEYS_STEP) * KEYS_STEP, KEYS_EDGE, size[host.turned ? 0 : 1] - KEYS_EDGE);
    const at = Number(side.toFixed(3));
    return { id, kind, turned: !host.turned, on: host.id, dx: host.turned ? at : KEYS.deep, dy: host.turned ? KEYS.deep : at };
  }
  const near = (value: number, length: number): number => within(Math.round(value / LIE.step) * LIE.step, LIE.edge, length - LIE.edge);
  return { id, kind, turned, on: host.id, dx: near(dx, size[0]), dy: near(dy, size[1]) };
}

/** The piece as it is when it is held with its foot at this point: on the wall, table or tile there, as near as its kind can come. */
export function heldAt(room: RoomTemplate, piece: Piece, [sx, sy]: Point): Piece {
  const kinds = kindsIn(room);
  const kind = kinds[piece.kind]!;
  if (kind.wall !== undefined) {
    const at = Math.abs(sx) / T - kind.wall.length / 2;
    const put = hung(room, piece, sx < 0 ? 'x0' : 'y0', at, 0);
    const height = (put.at + kind.wall.length / 2) * HH - sy;
    return hung(room, piece, put.wall, put.at, Math.abs(height - kind.wall.height) <= HANG.usual ? kind.wall.height : height);
  }
  if (kind.top === true) {
    // The table nearest to the viewer whose top is under the point.
    let host: { on: OnFloor; r: Rect; x: number; y: number } | null = null;
    for (const on of room.pieces) {
      const { surface } = kinds[on.kind]!;
      if (surface === undefined || !stands(kinds, on)) continue;
      const [x, y] = floorAt(sx, sy + surface);
      const r = rectOf(kinds, on);
      if (x > r.x0 && y > r.y0 && x < r.x1 && y < r.y1 && (host === null || r.x0 + r.y0 > host.r.x0 + host.r.y0)) host = { on, r, x, y };
    }
    if (host !== null) return lying(host.on, [host.r.x1 - host.r.x0, host.r.y1 - host.r.y0], piece, host.x - host.r.x0, host.y - host.r.y0);
  }
  const [x, y] = floorAt(sx, sy);
  const [w, d] = footprintOf(kind, piece.turned);
  const { columns, rows } = gridOf(room);
  return { id: piece.id, kind: piece.kind, turned: piece.turned, x: within(Math.round(x - w / 2), 0, columns - w), y: within(Math.round(y - d / 2), 0, rows - d) };
}

/** Whether a piece can be where it is among the others: nothing else stands on its tiles, and on a desk the place for the hands before the keyboard stays free. */
export function fits(room: RoomTemplate, piece: Piece): boolean {
  const kinds = kindsIn(room);
  if (onWall(piece)) return true;
  if (onTop(piece)) {
    const host = room.pieces.find((other): other is OnFloor => other.id === piece.on && onFloor(other));
    if (host === undefined) return false;
    if (!DESKS.has(host.kind)) return true;
    const others = room.pieces.filter(onTop).filter((other) => other.on === host.id && other.id !== piece.id);
    if (isKeys(piece)) return !others.some((other) => isKeys(other) || beforeKeys(host, piece, other));
    const keys = others.find(isKeys);
    return keys === undefined || !beforeKeys(host, keys, piece);
  }
  const r = rectOf(kinds, piece);
  const { columns, rows } = gridOf(room);
  if (r.x0 < 0 || r.y0 < 0 || r.x1 > columns || r.y1 > rows) return false;
  return !stands(kinds, piece) || !room.pieces.some((other) => other.id !== piece.id && stands(kinds, other) && meet(r, rectOf(kinds, other)));
}

/**
 * The arrangement with a piece as it now is, in the place it had among the others: which of two things on one wall
 * covers the other does not change by moving one of them.
 */
export const withPiece = (pieces: Pieces, piece: Piece): Piece[] => pieces.map((one) => (one.id === piece.id ? piece : one));

/** Whether a piece can be turned at all: what hangs goes by its wall, a keyboard on a desk by who sits there. */
export function turns(room: RoomTemplate, id: number): boolean {
  const piece = room.pieces.find((one) => one.id === id);
  if (piece === undefined || onWall(piece)) return false;
  return !(isKeys(piece) && onTop(piece) && room.pieces.some((host) => host.id === piece.on && DESKS.has(host.kind)));
}

/**
 * The arrangement with a piece turned a quarter, and with it what is on it. Where it does not fit so, it moves over by
 * as little as it can, no farther than it is long. Null when it cannot be turned there.
 */
export function turnedRound(room: RoomTemplate, id: number): Piece[] | null {
  const piece = room.pieces.find((one) => one.id === id);
  if (piece === undefined || !turns(room, id)) return null;
  const turned = { ...piece, turned: !piece.turned };
  if (!onFloor(turned)) return withPiece(room.pieces, turned);
  const [w, d] = footprintOf(kindsIn(room)[piece.kind]!, turned.turned);
  const places: [number, number][] = [];
  for (let dx = 1 - w; dx < d; dx++) for (let dy = 1 - d; dy < w; dy++) places.push([dx, dy]);
  places.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (const [dx, dy] of places) {
    const there = { ...turned, x: turned.x + dx, y: turned.y + dy };
    if (!fits(room, there)) continue;
    return withPiece(room.pieces, there).map((one) => (onTop(one) && one.on === id ? { ...one, dx: one.dy, dy: one.dx, turned: !one.turned } : one));
  }
  return null;
}

/** The arrangement without a piece and what is on it. */
export const takenOut = (pieces: Pieces, id: number): Piece[] => pieces.filter((piece) => piece.id !== id && !(onTop(piece) && piece.on === id));

const far = ([ax, ay]: Point, [bx, by]: Point): number => (ax - bx) ** 2 + (ay - by) ** 2;
/** The first of the best by `cost`; null of none. */
function least<P>(places: readonly P[], cost: (place: P) => number): P | null {
  let best: P | null = null;
  let lowest = Infinity;
  for (const place of places) {
    const costs = cost(place);
    if (costs < lowest) [best, lowest] = [place, costs];
  }
  return best;
}

/** How near to each other two things on one table may be put by themselves. */
const APART = 0.4;
/** The place for a new small thing on this table that is nearest its middle and clear of what is on it already; null when it is full. */
function roomOn(room: RoomTemplate, host: OnFloor, piece: Piece): OnTop | null {
  const [w, d] = footprintOf(kindsIn(room)[host.kind]!, host.turned);
  const others = room.pieces.filter(onTop).filter((other) => other.on === host.id);
  const places: OnTop[] = [];
  for (let dx = LIE.edge; dx <= w; dx += LIE.step) for (let dy = LIE.edge; dy <= d; dy += LIE.step) places.push(lying(host, [w, d], piece, dx, dy));
  const free = places.filter((place) => fits(room, place) && !others.some((other) => Math.hypot(other.dx - place.dx, other.dy - place.dy) < APART));
  return least(free, (place) => Math.hypot(place.dx - w / 2, place.dy - d / 2));
}

/** Whether a room holds as much as it can. */
export const isFull = (room: RoomTemplate): boolean => room.pieces.length >= ROOM_PIECES_MOST;
/** One more thing of this kind, which has its number and no place yet. */
export const newOf = (room: RoomTemplate, kind: string): OnFloor => ({ id: Math.max(0, ...room.pieces.map((piece) => piece.id)) + 1, kind, turned: false, x: 0, y: 0 });
/** The arrangement with a new piece where it is to be. A rug goes under the ones that lie there already: none of them is covered by surprise. */
export const withNew = (room: RoomTemplate, piece: Piece): Piece[] => (kindsIn(room)[piece.kind]!.floor !== undefined ? [piece, ...room.pieces] : [...room.pieces, piece]);

/**
 * The arrangement with one more thing of this kind, as near to the point `near` of the picture as there is room, and
 * the new piece's number: what hangs beside what hangs there (over it only when the walls are full), a small thing on a table
 * with room for it, else on the floor. Null when there is no room, or the room holds as much as it can.
 */
export function putIn(room: RoomTemplate, kindId: string, near: Point): { readonly pieces: Piece[]; readonly id: number } | null {
  const kinds = kindsIn(room);
  const kind = kinds[kindId];
  if (kind === undefined || room.without.includes(kindId) || isPutAway(kindId) || isFull(room)) return null;
  const asNew = newOf(room, kindId);
  // Its foot is looked for in the room it would be in: what is on a table is where that table is.
  const cost = (piece: Piece): number => far(footOf(room, piece), near);
  let place: Piece | null = null;
  if (kind.wall !== undefined) {
    const { length, height } = kind.wall;
    const walls = room.pieces.filter(onWall);
    const covered = (one: OnWall): number =>
      walls.reduce((sum, other) => sum + (other.wall === one.wall ? Math.max(0, Math.min(one.at + length, other.at + kinds[other.kind]!.wall!.length) - Math.max(one.at, other.at)) : 0), 0);
    const places = (['x0', 'y0'] as const).flatMap((wall) =>
      Array.from({ length: Math.floor((alongOf(room, wall) - length) / HANG.along) + 1 }, (_, i) => hung(room, asNew, wall, i * HANG.along, height)),
    );
    // A share of a tile covered counts for more than any way across the picture.
    place = least(places, (one) => covered(one) * 1e9 + cost(one));
  } else {
    if (kind.top === true) {
      const tables = room.pieces.filter((piece): piece is OnFloor => stands(kinds, piece) && kinds[piece.kind]!.surface !== undefined && (!isKeys(asNew) || DESKS.has(piece.kind)));
      place = least(tables.flatMap((host) => roomOn(room, host, asNew) ?? []), cost);
    }
    if (place === null) {
      const [w, d] = footprintOf(kind, false);
      const { columns, rows } = gridOf(room);
      const places = Array.from({ length: (columns - w + 1) * (rows - d + 1) }, (_, i): OnFloor => ({ ...asNew, x: i % (columns - w + 1), y: Math.floor(i / (columns - w + 1)) }));
      place = least(places.filter((one) => fits(room, one)), cost);
    }
  }
  if (place === null) return null;
  return { pieces: withNew(room, place), id: place.id };
}

/** A way on the screen, as an arrow key means it. */
export type Way = 'left' | 'right' | 'up' | 'down';
/** On the floor, seen from its corner: right is down to the right, left up to the left, up is up to the right, down is down to the left. */
const ON_FLOOR: Readonly<Record<Way, readonly [number, number]>> = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };

/** The arrangement with a piece one step that way: on the floor to the next place it fits. Null when there is none. */
export function nudged(room: RoomTemplate, id: number, way: Way): Piece[] | null {
  const piece = room.pieces.find((one) => one.id === id);
  if (piece === undefined) return null;
  const put = (next: Piece): Piece[] | null => (JSON.stringify(next) === JSON.stringify(piece) ? null : withPiece(room.pieces, next));
  const [dx, dy] = ON_FLOOR[way];
  if (onWall(piece)) {
    if (way === 'up' || way === 'down') return put(hung(room, piece, piece.wall, piece.at, piece.height + (way === 'up' ? HANG.up : -HANG.up)));
    // To the right along the left wall is toward the corner, past which it goes on along the other.
    const at = piece.at + (piece.wall === 'x0' ? -1 : 1) * (way === 'right' ? 1 : -1) * HANG.along;
    return put(at < 0 ? hung(room, piece, piece.wall === 'x0' ? 'y0' : 'x0', 0, piece.height) : hung(room, piece, piece.wall, at, piece.height));
  }
  if (onTop(piece)) {
    const host = room.pieces.find((other): other is OnFloor => other.id === piece.on && onFloor(other));
    if (host === undefined) return null;
    const size = footprintOf(kindsIn(room)[host.kind]!, host.turned);
    const step = isKeys(piece) ? KEYS_STEP : LIE.step;
    // On to the next place that is free of what is there, over the place for the hands before a keyboard.
    for (let i = 1; i * step <= Math.max(...size); i++) {
      const next = lying(host, size, piece, piece.dx + dx * step * i, piece.dy + dy * step * i);
      if (fits(room, next) && put(next) !== null) return put(next);
    }
    return null;
  }
  const { columns, rows } = gridOf(room);
  for (let i = 1; i < Math.max(columns, rows); i++) {
    const next = { ...piece, x: piece.x + dx * i, y: piece.y + dy * i };
    if (fits(room, next)) return withPiece(room.pieces, next);
  }
  return null;
}

/**
 * Of an arrangement read from a file, what can be in this room: a piece of a kind the room does not have, or that is
 * where it cannot be, is left out, and the rest stands. `misplaced` finds nothing wrong with what is left.
 */
export function soundOf(room: RoomTemplate, pieces: Pieces): Piece[] {
  const kinds = kindsIn(room);
  const ids = new Set<number>();
  let sound: Piece[] = [];
  const known = pieces.filter((piece) => {
    const kind = kinds[piece.kind];
    if (kind === undefined || room.without.includes(piece.kind) || isPutAway(piece.kind) || ids.has(piece.id)) return false;
    ids.add(piece.id);
    if (onWall(piece)) return kind.wall !== undefined && piece.at + kind.wall.length <= alongOf(room, piece.wall) && piece.height <= WH;
    return onTop(piece) ? kind.top === true : kind.wall === undefined;
  });
  for (const piece of known) if (!onTop(piece) && fits({ ...room, pieces: sound }, piece)) sound = [...sound, piece];
  const kept = new Set(sound.map((piece) => piece.id));
  for (const piece of known) {
    if (!onTop(piece)) continue;
    const host = sound.find((other): other is OnFloor => other.id === piece.on && onFloor(other));
    if (host === undefined || kinds[host.kind]!.surface === undefined) continue;
    const [w, d] = footprintOf(kinds[host.kind]!, host.turned);
    if (piece.dx <= w && piece.dy <= d) kept.add(piece.id);
  }
  return known.filter((piece) => kept.has(piece.id)).slice(0, ROOM_PIECES_MOST);
}

/** Two rugs are named for the colours they have in one style alone: here they go by their size, which is the same in each. */
const BY_SIZE: Readonly<Record<string, string>> = { rugblue: tr`小地毯`, rugcream: tr`大地毯` };
/** What a kind of furniture is called in this room. */
export const nameIn = (room: RoomTemplate, kind: string): string => BY_SIZE[kind] ?? kindsIn(room)[kind]?.name ?? kind;

/** The kinds of the app's own this room can be given, by the group each is listed in, in the order the furniture is told of. */
export function offeredIn(room: RoomTemplate): { readonly group: string; readonly kinds: readonly { readonly id: string; readonly name: string }[] }[] {
  const groups = new Map<string, { id: string; name: string }[]>();
  for (const [id, { group }] of Object.entries(kindsIn(room))) {
    if (room.without.includes(id) || isOwnKind(id)) continue;
    groups.set(group, [...(groups.get(group) ?? []), { id, name: nameIn(room, id) }]);
  }
  return [...groups].map(([group, kinds]) => ({ group, kinds }));
}

/** How far round a small thing its outline goes. */
const ROUND = 0.3;
/** What a piece takes of the floor, of a table's top or of a wall, as the corners of it on the picture, going round once. `box`: where its picture is drawn. */
export function outlineOf(room: RoomTemplate, piece: Piece, box: Box | null): number[] {
  const kinds = kindsIn(room);
  if (onWall(piece)) {
    const { length } = kinds[piece.kind]!.wall!;
    const tall = Math.max(0, (box?.h ?? 0) - length * HH);
    const point = (at: number, up: number): Point => [(piece.wall === 'x0' ? -at : at) * T, at * HH - piece.height - up];
    return [point(piece.at, 0), point(piece.at + length, 0), point(piece.at + length, tall), point(piece.at, tall)].flat();
  }
  const [x, y] = floorAt(...footOf(room, piece));
  const r = onTop(piece) ? { x0: x - ROUND, y0: y - ROUND, x1: x + ROUND, y1: y + ROUND } : rectOf(kinds, piece);
  return [iso(r.x0, r.y0), iso(r.x1, r.y0), iso(r.x1, r.y1), iso(r.x0, r.y1)].flat();
}
