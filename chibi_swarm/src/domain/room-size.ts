import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import { openFloor } from './floor-path.ts';
import { fits } from './room-edit.ts';
import { facingOf, gridOf, kindsIn, onFloor, workSeats, type Kinds, type OnFloor, type OnWall } from './room.ts';
import { deskBefore, DESKS, rectOf } from './room-view.ts';

/**
 * A room made larger or smaller. In a larger one everything stays where it is. In a smaller one what would reach
 * outside comes in to the nearest place there is for it, and what has none is left out. The places to work at come
 * first, each desk with its chairs and all that is on it, so that whoever had one still has one. Nothing is put where
 * it would shut something in: one can still get to everything that one could get to. Nothing here draws.
 */
type Tile = readonly [number, number];

/** The tiles one gets to a piece from: beside it, and for one that has a front and is no seat, before that. `atBack`: a seat's, behind the back of it, where one gets in only when there is no other way. */
export function waysTo(kinds: Kinds, piece: OnFloor): { readonly ways: readonly Tile[]; readonly atBack: readonly Tile[] } {
  const kind = kinds[piece.kind]!;
  const { x0, y0, x1, y1 } = rectOf(kinds, piece);
  const down = Array.from({ length: y1 - y0 }, (_, i) => y0 + i);
  const across = Array.from({ length: x1 - x0 }, (_, i) => x0 + i);
  const sides = { 'x+': down.map((y): Tile => [x1, y]), 'x-': down.map((y): Tile => [x0 - 1, y]), 'y+': across.map((x): Tile => [x, y1]), 'y-': across.map((x): Tile => [x, y0 - 1]) };
  const faces = facingOf(kind, piece.turned);
  if (faces === null) return { ways: Object.values(sides).flat(), atBack: [] };
  const [front, back] = [`${faces}${kind.away === true ? '-' : '+'}`, `${faces}${kind.away === true ? '+' : '-'}`] as (keyof typeof sides)[];
  if (kind.seat === undefined) return { ways: sides[front!], atBack: [] };
  return { ways: Object.entries(sides).flatMap(([side, tiles]) => (side === back ? [] : tiles)), atBack: sides[back!] };
}

/** What stands in the way on the floor: not a rug, nor what is on a wall or a table. */
const standsIn = (kinds: Kinds, piece: Piece): piece is OnFloor => onFloor(piece) && kinds[piece.kind]!.floor === undefined;
/** How one can get to each piece of this room: true, or for a seat 'back' where that is the only way. One that there is no way to is not there. */
function reached(kinds: Kinds, room: RoomTemplate): ReadonlyMap<number, true | 'back'> {
  const open = openFloor(kinds, room);
  return new Map(
    room.pieces.filter((piece) => standsIn(kinds, piece)).flatMap((piece): (readonly [number, true | 'back'])[] => {
      const { ways, atBack } = waysTo(kinds, piece);
      const isOpen = ([x, y]: Tile): boolean => open(x, y);
      return ways.some(isOpen) ? [[piece.id, true]] : atBack.some(isOpen) ? [[piece.id, 'back']] : [];
    }),
  );
}

/** The pieces on the floor in the parts they are given their places in, those that go together in one: each desk that is worked at with its chairs, first the ones the four have; then other desks and places to work at; then the rest. */
function inOrder(room: RoomTemplate): OnFloor[][][] {
  const kinds = kindsIn(room);
  const own = new Set(Object.values(workSeats(room.pieces, 'claude')).map((seat) => seat?.id));
  const groups = new Map<number, OnFloor[]>();
  for (const piece of room.pieces.filter(onFloor)) {
    const at = kinds[piece.kind]!.work === true ? (deskBefore(kinds, room.pieces, piece)?.desk.id ?? piece.id) : piece.id;
    groups.set(at, [...(groups.get(at) ?? []), piece]);
  }
  const part = (group: readonly OnFloor[]): number => {
    if (group.some(({ id }) => own.has(id))) return 0;
    return group.some(({ kind }) => DESKS.has(kind) || kinds[kind]!.work === true) ? 1 : 2;
  };
  return [0, 1, 2].map((one) => [...groups.values()].filter((group) => part(group) === one));
}

/** Whether what is so long can hang here with nothing that hangs there already before or behind it. */
export const clearOnWall = (kinds: Kinds, hung: readonly OnWall[], wall: OnWall['wall'], at: number, length: number): boolean =>
  !hung.some((other) => other.wall === wall && at < other.at + kinds[other.kind]!.wall!.length && other.at < at + length);

/** The nearest place on its wall for what hangs there and would reach past its end, clear of what hangs there already; null when there is none. */
function alongWall(kinds: Kinds, hung: readonly OnWall[], piece: OnWall, tiles: number): OnWall | null {
  const { length } = kinds[piece.kind]!.wall!;
  for (let at = Math.floor((tiles - length) * 4) / 4; at >= 0; at -= 0.25) {
    if (clearOnWall(kinds, hung, piece.wall, at, length)) return { ...piece, at };
  }
  return null;
}

/** The arrangement of a room for the size named (`ROOM_SIZES`; none: as it came), in the order its pieces have, and how many of them are left out. */
export function resized(room: RoomTemplate, size: string | undefined): { readonly pieces: readonly Piece[]; readonly out: number } {
  const kinds = kindsIn(room);
  const { columns, rows } = gridOf({ size });
  const was = gridOf(room);
  if (columns >= was.columns && rows >= was.rows) return { pieces: room.pieces, out: 0 };
  const isInside = (piece: OnFloor): boolean => {
    const { x1, y1 } = rectOf(kinds, piece);
    return x1 <= columns && y1 <= rows;
  };
  const before = reached(kinds, room);
  const placed = new Map<number, Piece>();
  const now = (more: readonly Piece[] = []): RoomTemplate => ({ ...room, size, pieces: [...placed.values(), ...more] });
  /** These have their places here, if each can stand there, with a way to it and to all that was placed before. */
  const placedAt = (there: readonly OnFloor[]): boolean => {
    if (!there.every((piece) => fits(now(), piece))) return false;
    const next = now(there);
    if (there.some((piece) => standsIn(kinds, piece))) {
      const can = reached(kinds, next);
      if (next.pieces.some(({ id }) => before.has(id) && (before.get(id) === true ? can.get(id) !== true : !can.has(id)))) return false;
    }
    for (const piece of there) placed.set(piece.id, piece);
    return true;
  };
  const moves: Tile[] = [];
  for (let dx = 1 - was.columns; dx < was.columns; dx++) for (let dy = 1 - was.rows; dy < was.rows; dy++) moves.push([dx, dy]);
  moves.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  /** What there was no place for. There is none for another like it either: the room only gets fuller. */
  const placeless = new Set<string>();
  /** As near to where they are as these can stand together. */
  const put = (group: readonly OnFloor[]): boolean => {
    const like = group.length === 1 ? `${group[0]!.kind} ${group[0]!.turned} ${before.get(group[0]!.id)}` : null;
    if (like !== null && placeless.has(like)) return false;
    const isPut = moves.some(([dx, dy]) => placedAt(group.map((piece) => ({ ...piece, x: piece.x + dx, y: piece.y + dy }))));
    if (!isPut && like !== null) placeless.add(like);
    return isPut;
  };
  for (const part of inOrder(room)) {
    // What is inside and has its place still stays, all of it at once: only as it was altogether is it known that nothing is shut in.
    const stays = part.filter((group) => group.every((piece) => isInside(piece) && fits(now(), piece)));
    const moved = placedAt(stays.flat()) ? part.filter((group) => !stays.includes(group)) : [...stays, ...part.filter((group) => !stays.includes(group))];
    // Together where there is room for that, else each by itself, the seats before the desk.
    for (const group of moved) if (!put(group) && group.length > 1) for (const piece of group.toSorted((a, b) => Number(DESKS.has(a.kind)) - Number(DESKS.has(b.kind)))) put([piece]);
  }

  const walls = room.pieces.filter((piece): piece is OnWall => 'wall' in piece);
  const tilesOf = ({ wall }: OnWall): number => (wall === 'x0' ? rows : columns);
  const [stay, come] = [true, false].map((inside) => walls.filter((piece) => piece.at + kinds[piece.kind]!.wall!.length <= tilesOf(piece) === inside)) as [OnWall[], OnWall[]];
  const hung = [...stay];
  for (const piece of come) {
    const there = alongWall(kinds, hung, piece, tilesOf(piece));
    if (there !== null) hung.push(there);
  }
  for (const piece of hung) placed.set(piece.id, piece);
  for (const piece of room.pieces) if ('on' in piece && placed.has(piece.on)) placed.set(piece.id, piece);
  const pieces = room.pieces.flatMap(({ id }) => placed.get(id) ?? []);
  return { pieces, out: room.pieces.length - pieces.length };
}
