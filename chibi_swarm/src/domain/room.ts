import type { Vendor } from '../contracts/activity.ts';
import { Furniture, Rooms, type FurnitureKind, type Piece, type RoomTemplate } from '../contracts/office-data.ts';
import furnitureData from '../data/furniture.json' with { type: 'json' };
import roomsData from '../data/rooms.json' with { type: 'json' };
import { ours } from '../words/tr.ts';

/** Things with a name, called by it in the language of now. */
const named = <T extends { readonly name: string; readonly group?: string | undefined }>(things: Readonly<Record<string, T>>): Record<string, T> =>
  Object.fromEntries(Object.entries(things).map(([id, thing]) => [id, { ...thing, name: ours(thing.name), ...(thing.group !== undefined && { group: ours(thing.group) }) }]));
const furniture = Furniture.parse(furnitureData);
export const FURNITURE = { ...furniture, kinds: named(furniture.kinds) };
/** The room styles, each with its own arrangement. */
export const ROOMS = Object.fromEntries(Object.entries(Rooms.parse(roomsData).rooms).map(([id, room]) => [id, { ...room, name: ours(room.name), changes: named(room.changes) }]));
export const DEFAULT_ROOM = 'gaming';

/** The sizes a room can be given in place of the one it came in, by their names: how many tiles along each wall. */
export const ROOM_SIZES: Readonly<Record<string, number>> = { small: 12, large: 18 };
export type Grid = Furniture['grid'];
/** The tiles of a room: how many there are along each wall, and how large one is drawn. */
export function gridOf({ size }: Pick<RoomTemplate, 'size'>): Grid {
  const tiles = size === undefined ? undefined : ROOM_SIZES[size];
  return tiles === undefined ? FURNITURE.grid : { ...FURNITURE.grid, columns: tiles, rows: tiles };
}

export type Kinds = Readonly<Record<string, FurnitureKind>>;

/**
 * The kinds of furniture as they are in a room of this style, by name. It holds nothing but the kinds: a name that
 * happens to be a word every object knows finds nothing here.
 */
export function kindsIn({ changes }: Pick<RoomTemplate, 'changes'>): Kinds {
  const known = kindsBy.get(changes);
  if (known !== undefined) return known;
  const kinds: Kinds = Object.assign(Object.create(null) as Record<string, FurnitureKind>, FURNITURE.kinds, changes, own);
  kindsBy.set(changes, kinds);
  return kinds;
}
/** By what a style changes of them: they are asked for again and again while a room is made smaller. */
let kindsBy = new WeakMap<object, Kinds>();

/**
 * The furniture that was drawn for the person, which every style has besides its own. Whoever reads or shows a room is
 * told of it first (`tellOwnKinds`), or the room would be without it. One that was deleted stays known here until the
 * app begins anew, for the room on show may still be drawn with it for a moment: it is `isPutAway`, and no arrangement
 * that is read or kept from then on has it.
 */
let own: Kinds = {};
let there: ReadonlySet<string> = new Set();
export function tellOwnKinds(kinds: Kinds): void {
  own = { ...own, ...kinds };
  there = new Set(Object.keys(kinds));
  kindsBy = new WeakMap();
}
export const isOwnKind = (kind: string): boolean => kind.startsWith('own_');
export const isPutAway = (kind: string): boolean => isOwnKind(kind) && !there.has(kind);

/** The tiles a piece takes along x and along y. A small thing set down on the floor takes one. */
export function footprintOf(kind: FurnitureKind, turned: boolean): [number, number] {
  const [x, y] = kind.footprint ?? (kind.top === true ? [1, 1] : [0, 0]);
  return turned ? [y, x] : [x, y];
}

/** The side a piece's front is on, or null for a kind with no front. */
export function facingOf(kind: FurnitureKind, turned: boolean): 'x' | 'y' | null {
  if (kind.face === undefined) return null;
  return turned ? (kind.face === 'x' ? 'y' : 'x') : kind.face;
}

/** The picture a kind is drawn with in a room: the room's own, else the common one, else null. A rug has none. */
export function pictureOf(room: RoomTemplate, kind: string, has: (picture: string) => boolean): string | null {
  return has(room.art + kind) ? room.art + kind : has(kind) ? kind : null;
}

/** What there is to know of a room to tell where one can stand in it: its size, and what is in it. */
export type Floor = Pick<RoomTemplate, 'size' | 'pieces'>;
export type OnFloor = Extract<Piece, { x: number }>;
export type OnWall = Extract<Piece, { wall: string }>;
export const onFloor = (piece: Piece): piece is OnFloor => 'x' in piece;
const onWall = (piece: Piece): piece is OnWall => 'wall' in piece;

/**
 * What is wrong with an arrangement, in plain sentences, or nothing. These hold for any arrangement, the person's own
 * included: every piece is of a kind the room offers (not one it does without, which another style's own things are)
 * and is where such a kind can be, inside the room and no higher than its walls, and no two things that stand on the
 * floor share a tile.
 */
export function misplaced(room: RoomTemplate): string[] {
  const kinds = kindsIn(room);
  const { columns, rows, wallHeight } = gridOf(room);
  const wrong: string[] = [];
  const ids = new Set<number>();
  const standing: [piece: OnFloor, x1: number, y1: number][] = [];
  for (const piece of room.pieces) {
    const kind = kinds[piece.kind];
    const what = `${piece.kind} (${piece.id})`;
    if (ids.has(piece.id)) wrong.push(`${what}: its number is used twice`);
    ids.add(piece.id);
    if (kind === undefined || room.without.includes(piece.kind)) {
      wrong.push(`${what}: this room has no such thing`);
    } else if (onFloor(piece)) {
      const [w, d] = footprintOf(kind, piece.turned);
      if (kind.wall !== undefined) wrong.push(`${what}: does not go on the floor`);
      else if (piece.x + w > columns || piece.y + d > rows) wrong.push(`${what}: reaches outside the room`);
      else if (kind.floor === undefined) standing.push([piece, piece.x + w, piece.y + d]);
    } else if (onWall(piece)) {
      if (kind.wall === undefined) wrong.push(`${what}: does not go on a wall`);
      else if (piece.at + kind.wall.length > (piece.wall === 'x0' ? rows : columns)) wrong.push(`${what}: reaches past the end of the wall`);
      else if (piece.height > wallHeight) wrong.push(`${what}: is above the top of the wall`);
    } else {
      const host = room.pieces.find((other) => other.id === piece.on);
      const under = host === undefined ? undefined : kinds[host.kind];
      if (kind.top !== true) wrong.push(`${what}: does not go on a table`);
      else if (host === undefined || under?.surface === undefined || !onFloor(host)) wrong.push(`${what}: what it is on has no top to put things on`);
      else {
        const [w, d] = footprintOf(under, host.turned);
        if (piece.dx > w || piece.dy > d) wrong.push(`${what}: is off the edge of what it is on`);
      }
    }
  }
  for (const [i, [a, ax1, ay1]] of standing.entries()) {
    for (const [b, bx1, by1] of standing.slice(i + 1)) {
      if (a.x < bx1 && b.x < ax1 && a.y < by1 && b.y < ay1) wrong.push(`${a.kind} (${a.id}) and ${b.kind} (${b.id}): stand on the same tile`);
    }
  }
  return wrong;
}

/**
 * The things on one wall that cover each other, pair by pair. This is not a fault in an arrangement: the editor lets
 * the person hang things over one another, as the approved sample's does. A room's own arrangement keeps clear of it.
 */
export function coveredOnWall(room: RoomTemplate): string[] {
  const kinds = kindsIn(room);
  const hung = room.pieces.filter(onWall).filter((piece) => kinds[piece.kind]?.wall !== undefined);
  const lengthOf = (piece: OnWall): number => kinds[piece.kind]!.wall!.length;
  return hung.flatMap((a, i) => hung.slice(i + 1).flatMap((b) => (a.wall === b.wall && a.at < b.at + lengthOf(b) && b.at < a.at + lengthOf(a) ? [`${a.kind} (${a.id}) and ${b.kind} (${b.id})`] : [])));
}

/** The four in the order they are given their places. */
export const SEATING: readonly Vendor[] = ['claude', 'gpt', 'gemini', 'grok'];
const LEAD_SEAT = 'leadchair';
export const SEAT = 'chair';

/**
 * Whose place to work is which. The one who leads has the lead's chair; the others take the chairs in the order the
 * arrangement lists them. One left without (the person took chairs away, or put more in) then takes the first place
 * to work that nobody has, a chair or a second lead's chair; one for whom nothing is left has no place: null.
 */
export function workSeats(pieces: readonly Piece[], lead: Vendor): Record<Vendor, OnFloor | null> {
  const places = pieces.filter(onFloor).filter((piece) => piece.kind === SEAT || piece.kind === LEAD_SEAT);
  const chairs = places.filter((piece) => piece.kind === SEAT);
  const others = SEATING.filter((vendor) => vendor !== lead);
  const seats = new Map<Vendor, OnFloor>();
  for (const vendor of SEATING) {
    const own = vendor === lead ? places.find((piece) => piece.kind === LEAD_SEAT) : chairs[others.indexOf(vendor)];
    if (own !== undefined) seats.set(vendor, own);
  }
  for (const vendor of SEATING) {
    const free = places.find((piece) => ![...seats.values()].includes(piece));
    if (!seats.has(vendor) && free !== undefined) seats.set(vendor, free);
  }
  return Object.fromEntries(SEATING.map((vendor) => [vendor, seats.get(vendor) ?? null])) as Record<Vendor, OnFloor | null>;
}

/**
 * Whether nobody can stand on a tile: it is outside the room, or something stands on it. A rug, and what is on a wall
 * or on a table, is in nobody's way; a seat is, until one sits on it.
 */
export function blockedAt(kinds: Kinds, room: Floor, x: number, y: number): boolean {
  const { columns, rows } = gridOf(room);
  if (x < 0 || y < 0 || x >= columns || y >= rows) return true;
  return room.pieces.some((piece) => {
    const kind = kinds[piece.kind];
    if (!onFloor(piece) || kind === undefined || kind.floor !== undefined) return false;
    const [w, d] = footprintOf(kind, piece.turned);
    return x >= piece.x && x < piece.x + w && y >= piece.y && y < piece.y + d;
  });
}

/**
 * The free tile nearest a point of the floor: where one put down on furniture, or outside the room, lands. `taken`
 * says which tiles someone else is on or walking to. With no tile free at all it is the tile under the point.
 */
export function nearestFree(kinds: Kinds, room: Floor, x: number, y: number, taken: (x: number, y: number) => boolean = () => false): [number, number] {
  const { columns, rows } = gridOf(room);
  let best: [number, number] | null = null;
  let least = Infinity;
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < columns; tx++) {
      if (blockedAt(kinds, room, tx, ty) || taken(tx, ty)) continue;
      const far = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
      if (far < least) [least, best] = [far, [tx, ty]];
    }
  }
  const within = (value: number, most: number): number => Math.min(most, Math.max(0, Math.floor(value)));
  return best ?? [within(x, columns - 1), within(y, rows - 1)];
}
