import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import { blockedAt, facingOf, footprintOf, FURNITURE, gridOf, kindsIn, nearestFree, onFloor, type Floor, type Kinds, type OnFloor } from './room.ts';

/**
 * Ways across the floor: the tiles one walks through to get somewhere, the tile one walks to in order to wave the
 * person over, and where one that is let go comes down. Ported from the approved sample's walking.
 */

export type Tile = readonly [number, number];

/** The one seat with no back: it may be sat on from any side. */
const NO_BACK = 'pouf';
/** The four steps to a neighbouring tile, in the order they are tried: along x, along y, back along x, back along y. */
const STEPS: readonly Tile[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const same = (tile: Tile | null, x: number, y: number): boolean => tile !== null && tile[0] === x && tile[1] === y;

/** The tile a point of the floor is on. */
export const tileOf = (x: number, y: number): Tile => [Math.floor(x), Math.floor(y)];

/** The seat that covers a tile: a piece on the floor whose kind can be sat on. Null when none does (the sample's `seatAt`). */
export function seatAt(kinds: Kinds, pieces: readonly Piece[], x: number, y: number): OnFloor | null {
  const seat = pieces.find((piece): piece is OnFloor => {
    const kind = kinds[piece.kind];
    if (!onFloor(piece) || kind?.seat === undefined) return false;
    const [w, d] = footprintOf(kind, piece.turned);
    return x >= piece.x && x < piece.x + w && y >= piece.y && y < piece.y + d;
  });
  return seat ?? null;
}

/** Which tiles nobody can stand on, as `blockedAt` says it, looked for once for the whole floor: for whoever asks of many tiles. */
export function blockedIn(kinds: Kinds, room: Floor): (x: number, y: number) => boolean {
  const { columns, rows } = gridOf(room);
  const full = new Uint8Array(columns * rows);
  for (const piece of room.pieces) {
    const kind = kinds[piece.kind];
    if (!onFloor(piece) || kind === undefined || kind.floor !== undefined) continue;
    const [w, d] = footprintOf(kind, piece.turned);
    for (let y = piece.y; y < Math.min(rows, piece.y + d); y++) for (let x = piece.x; x < Math.min(columns, piece.x + w); x++) full[y * columns + x] = 1;
  }
  return (x, y) => x < 0 || y < 0 || x >= columns || y >= rows || full[y * columns + x] === 1;
}

/** Which tiles of the floor one can walk to from most of it: the largest part of the floor that hangs together, looked for once. */
export function openFloor(kinds: Kinds, room: Floor): (x: number, y: number) => boolean {
  const { columns, rows } = gridOf(room);
  const blocked = blockedIn(kinds, room);
  /** The number of the part each tile is in; 0: none yet. */
  const parts = new Uint16Array(columns * rows);
  let [part, largest, most] = [0, 0, 0];
  for (let i = 0; i < columns * rows; i++) {
    if (parts[i] !== 0 || blocked(i % columns, Math.floor(i / columns))) continue;
    parts[i] = ++part;
    const tiles = [i];
    for (const at of tiles) {
      for (const [dx, dy] of STEPS) {
        const [x, y] = [(at % columns) + dx, Math.floor(at / columns) + dy];
        if (blocked(x, y) || parts[y * columns + x] !== 0) continue;
        parts[y * columns + x] = part;
        tiles.push(y * columns + x);
      }
    }
    if (tiles.length > most) [largest, most] = [part, tiles.length];
  }
  return (x, y) => !blocked(x, y) && parts[y * columns + x] === largest;
}

/** The tile behind the seat on a tile, which it is not left nor entered through. Null where there is no seat, or one with no back. */
function behind(kinds: Kinds, pieces: readonly Piece[], [x, y]: Tile): Tile | null {
  const seat = seatAt(kinds, pieces, x, y);
  if (seat === null || seat.kind === NO_BACK) return null;
  const kind = kinds[seat.kind]!;
  const back = kind.away === true ? 1 : -1;
  return facingOf(kind, seat.turned) === 'x' ? [x + back, y] : [x, y + back];
}

/**
 * A breadth-first search from `from` to `to`, going straight on before turning. `outBack` is the one tile `from` may
 * not be left to, `inBack` the one tile `to` may not be entered from.
 */
function search(kinds: Kinds, room: Floor, from: Tile, to: Tile, outBack: Tile | null, inBack: Tile | null, shut: (x: number, y: number) => boolean = () => false): Tile[] | null {
  const { columns, rows } = gridOf(room);
  const key = (x: number, y: number): number => y * columns + x;
  const blocked = blockedIn(kinds, room);
  const prev = new Map<number, number | null>([[key(...from), null]]);
  const queue: [x: number, y: number, came: number | null][] = [[from[0], from[1], null]];
  for (let next = 0; next < queue.length; next++) {
    const [x, y, came] = queue[next]!;
    if (same(to, x, y)) {
      const path: Tile[] = [];
      for (let k = key(x, y); prev.get(k) !== null; k = prev.get(k)!) path.unshift([k % columns, Math.floor(k / columns)]);
      return path;
    }
    for (const step of [...STEPS.keys()].sort((a, b) => Number(b === came) - Number(a === came))) {
      const [dx, dy] = STEPS[step]!;
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= columns || ny >= rows || prev.has(key(nx, ny))) continue;
      if ((blocked(nx, ny) || shut(nx, ny)) && !same(to, nx, ny)) continue;
      if ((same(from, x, y) && same(outBack, nx, ny)) || (same(to, nx, ny) && same(inBack, x, y))) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny, step]);
    }
  }
  return null;
}

/**
 * The tiles to walk through from `from` to `to`, one step at a time, `to` last. Empty when it is already there.
 * Null when there is no way. A seat with a back is not left nor entered through its back, unless there is no other way.
 */
export function findPath(kinds: Kinds, room: Floor, from: Tile, to: Tile): Tile[] | null {
  return search(kinds, room, from, to, behind(kinds, room.pieces, from), behind(kinds, room.pieces, to)) ?? search(kinds, room, from, to, null, null);
}

/** The same way with those tiles shut as well. Null where there is none. */
export function findPathPast(kinds: Kinds, room: Floor, from: Tile, to: Tile, shut: (x: number, y: number) => boolean): Tile[] | null {
  const backs = [behind(kinds, room.pieces, from), behind(kinds, room.pieces, to)] as const;
  // Through a back only where there is no other way with nothing shut either.
  return search(kinds, room, from, to, ...backs, shut) ?? (search(kinds, room, from, to, ...backs) === null ? search(kinds, room, from, to, null, null, shut) : null);
}

/** The same way round the tiles somebody is on (`taken`), where that is no more than so many tiles longer; else straight past them. */
export function findPathRound(kinds: Kinds, room: Floor, from: Tile, to: Tile, taken: (x: number, y: number) => boolean, longer: number): Tile[] | null {
  const straight = findPath(kinds, room, from, to);
  if (straight === null || !straight.slice(0, -1).some((tile) => taken(...tile))) return straight;
  const round = search(kinds, room, from, to, behind(kinds, room.pieces, from), behind(kinds, room.pieces, to), taken);
  return round !== null && round.length <= straight.length + longer ? round : straight;
}

/** The tile one walks to, to wave the person over: one of the style's own, as far to the front in a room of another size, and none that the furniture shuts in. `taken` says which tiles another is on or walking to. */
export function callSpot(room: RoomTemplate, taken: (x: number, y: number) => boolean): Tile {
  const kinds = kindsIn(room);
  const share = gridOf(room).columns / FURNITURE.grid.columns;
  const calls = room.calls.map(([x, y]): Tile => [Math.floor(x * share), Math.floor(y * share)]);
  const open = openFloor(kinds, room);
  const free = calls.find(([x, y]) => !taken(x, y) && open(x, y));
  return free ?? nearestFree(kinds, room, calls[0]![0] + 0.5, calls[0]![1] + 0.5, (x, y) => taken(x, y) || !open(x, y));
}

/**
 * Where one let go over the point (x, y) of the floor comes down: on the seat under the point when `free` says
 * nobody sits on that tile of it, else on the floor.
 */
export function dropSpot(
  kinds: Kinds,
  room: Floor,
  x: number,
  y: number,
  taken: (x: number, y: number) => boolean,
  free: (seat: OnFloor, tile: Tile) => boolean,
): { readonly tile: Tile; readonly seat: OnFloor | null } {
  const tile: Tile = [Math.floor(x), Math.floor(y)];
  const seat = seatAt(kinds, room.pieces, ...tile);
  if (seat !== null && free(seat, tile)) return { tile, seat };
  if (!blockedAt(kinds, room, ...tile) && !taken(...tile)) return { tile, seat: null };
  const { columns, rows } = gridOf(room);
  const within = (value: number, most: number): number => Math.min(most, Math.max(0, value));
  return { tile: nearestFree(kinds, room, within(x, columns), within(y, rows), taken), seat: null };
}
