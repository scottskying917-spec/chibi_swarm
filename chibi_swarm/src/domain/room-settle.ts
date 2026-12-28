import type { FurnitureKind, Piece, RoomChoices, RoomTemplate } from '../contracts/office-data.ts';
import type { Arrangement } from '../contracts/rooms.ts';
import { FIGURE_HEIGHT } from './figure-view.ts';
import { openFloor, type Tile } from './floor-path.ts';
import { frontOf, HIGH_FOR_WIDTH, isBefore } from './leisure-places.ts';
import { choicesOf } from './room-colours.ts';
import { hung, lying } from './room-edit.ts';
import { clearOnWall, waysTo } from './room-size.ts';
import { boxOf, iso, KEYS, rectOf, type Box, type OnTop, type Rect } from './room-view.ts';
import { DEFAULT_ROOM, facingOf, footprintOf, gridOf, kindsIn, ROOMS, SEAT, type Kinds, type OnFloor, type OnWall } from './room.ts';

/**
 * From what somebody wished for a room to a room that is always sound. A model that arranges one says roughly where each
 * thing is to be; where it really goes is found here: as near to that as it can stand, with a way to it and to all that
 * was there before. What has no place is left out and told of. Whatever comes in, what comes out is a room the four can
 * live in: a door, a place for each of them to work at, no two things on one tile, and one floor that hangs together.
 * Nothing here draws, and nothing is left to chance: the same wishes make the same room.
 */

/** Things of one `area` go together: they lie on its rugs, and one that has to move takes the others along. */
type InArea = { readonly area: number; readonly x: number; readonly y: number };
export type Wish =
  /** A place to work: a desk, its chair before it, a monitor and a keyboard, on two tiles by two of which (x, y) is the first. `turned`: whoever sits there faces along x, otherwise along y. */
  | (InArea & { readonly is: 'work'; readonly lead: boolean; readonly turned: boolean | null; readonly on: readonly string[] })
  /** One thing on the floor, the first of its tiles at (x, y), and the small things on its top. `turned` null: whichever way suits. */
  | (InArea & { readonly is: 'floor'; readonly kind: string; readonly turned: boolean | null; readonly on: readonly string[] })
  | { readonly is: 'wall'; readonly kind: string; readonly wall: OnWall['wall']; readonly at: number };
export type RoomWish = { readonly style: string; readonly choices: RoomChoices; readonly wishes: readonly Wish[] };
/** `left`: the kinds of what found no place, one for each; a whole place to work is a `desk`. */
export type Settled = { readonly style: string; readonly own: Arrangement; readonly left: readonly string[] };

/** So many wishes are looked at. */
export const WISHES_MOST = 240;
/** The four, one of them at the lead's desk; and the most places to work there can be. */
export const PLACES_LEAST = 4;
export const PLACES_MOST = 8;
/** So much of the floor may be stood on: with more, one no longer walks about in a room but squeezes through it. */
const FILLED_MOST = 0.46;
/** How many there can be of a kind; of one that is not named, `MOST_ELSE`. */
const MOST: Readonly<Record<string, number>> = { bookshelf: 16, plant: 20, glass: 12, pouf: 10, parcel: 24, server: 8, cabinet: 8, window: 6, arcade: 6, painting: 6, sconce: 6, rocker: 4, succulent: 10, books: 10, tray: 8, lamp: 6, door: 2, clock: 2, board: 2, counter: 3, fridge: 4, water: 2, tvset: 2, bench: 2, foosball: 2, trolley: 2, booth: 2 };
const MOST_ELSE = 4;
/** What belongs to a place to work, and is not put anywhere by itself: a chair more would be somebody's place with no desk. */
export const OF_WORK: ReadonlySet<string> = new Set(['desk', 'leaddesk', 'chair', 'leadchair', 'monitor', 'keyboard']);
/** What is drawn smaller than the tiles it stands on: at its ends a cup would hang in the air, so there is one thing in its middle. */
const SMALL_TOPS: ReadonlySet<string> = new Set(['zen.table']);
/** How many small things there is room for on this. */
export const holdsOf = (style: string, id: string, kind: FurnitureKind): number => (kind.surface === undefined ? 0 : SMALL_TOPS.has(`${style}.${id}`) ? 1 : Math.max(...footprintOf(kind, false)));
/** Things with a back that belong to a wall, though their kind does not say so. */
const BACKED: ReadonlySet<string> = new Set(['arcade']);
/** What may stand in the middle of a room with its back to nothing, as a row that parts it. */
const FREE_STANDING: ReadonlySet<string> = new Set(['bookshelf']);
/** So far from a wall it is meant to. */
const FAR_FROM_WALL = 3;
/** Something of an area goes no farther than this from where it belongs: rather it is left out. */
const ASTRAY = 6;

const within = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));

// ---------- the room while it fills ----------

/** One gets to something from one of these tiles; with `seat`, one who sits on one of them is there too. */
type Need = { readonly any: readonly Tile[]; readonly seat: boolean };
type Standing = { readonly piece: OnFloor; readonly rect: Rect; readonly seen: Box; readonly item: Item };
type Filling = {
  readonly style: string;
  /** The style in its size, with nothing in it. */
  readonly room: RoomTemplate;
  readonly kinds: Kinds;
  /** How many tiles there are along each wall. */
  readonly side: number;
  readonly standing: Standing[];
  readonly rugs: { readonly piece: OnFloor; readonly rect: Rect }[];
  readonly walls: { readonly piece: OnWall; readonly seen: Box }[];
  readonly tops: OnTop[];
  readonly needs: Need[];
  /** By the tile: 1 where something stands, 2 where nothing may: before a door, and beside one who sits at a desk. */
  readonly tiles: Uint8Array;
  /** The faces of those at work. */
  readonly faces: { readonly rect: Rect; readonly seen: Box }[];
  readonly left: string[];
  ids: number;
  filled: number;
};

const area = ({ w, h }: Box): number => w * h;
const over = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Where a thing's picture is, as nearly as it matters for what it hides: without the air at its sides. */
function seenOf(kinds: Kinds, piece: Piece): Box {
  const { x, y, w, h } = boxOf(kinds, [], piece, { w: 1, h: HIGH_FOR_WIDTH[piece.kind] ?? ('wall' in piece ? 1.3 : 0.9) });
  return { x: x + w * 0.08, y: y + h * 0.08, w: w * 0.84, h: h * 0.92 };
}
/** Where the face of one is who sits on this seat. */
function faceOf(kinds: Kinds, seat: OnFloor): Box {
  const push = kinds[seat.kind]!.push ?? 0;
  const [x, y] = iso(seat.x + 0.5 + (seat.turned ? push : 0), seat.y + 0.5 + (seat.turned ? 0 : push));
  return { x: x - 34, y: y - FIGURE_HEIGHT + 14, w: 68, h: 68 };
}

const tilesOf = ({ x0, y0, x1, y1 }: Rect): Tile[] => Array.from({ length: (x1 - x0) * (y1 - y0) }, (_, i): Tile => [x0 + (i % (x1 - x0)), y0 + Math.floor(i / (x1 - x0))]);
const meet = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** From where one gets to a piece. On a long seat each place wants a way of its own; at a football table there is one at either side; a piano may have its bench before it. */
function needsOf(kinds: Kinds, piece: OnFloor): readonly Need[] {
  // One walks round a partition, and to none.
  if (kinds[piece.kind]!.edge === true) return [];
  const { ways } = waysTo(kinds, piece);
  if (piece.kind === 'foosball') {
    const { x0, x1, y0, y1 } = rectOf(kinds, piece);
    const isLong = x1 - x0 > y1 - y0;
    return ways.filter(([x, y]) => (isLong ? x >= x0 && x < x1 : y >= y0 && y < y1)).map((tile) => ({ any: [tile], seat: false }));
  }
  if (kinds[piece.kind]!.seat !== undefined) return tilesOf(rectOf(kinds, piece)).map(([x, y]) => ({ any: ways.filter((way) => Math.abs(way[0] - x) + Math.abs(way[1] - y) === 1), seat: false }));
  return [{ any: ways, seat: piece.kind === 'tvset' }];
}

/** Whether these can stand here as well: on free tiles, with a way to each of them and to all there was before, and no part of the floor cut off. */
function canStand(filling: Filling, more: readonly Placed[]): boolean {
  const { room, kinds, side, tiles } = filling;
  const pieces = more.flatMap((one) => one.pieces);
  const taken: number[] = [];
  /** The tile is taken for now; false: it was not free. */
  const take = ([x, y]: Tile): boolean => {
    const at = y * side + x;
    if (x < 0 || y < 0 || x >= side || y >= side || tiles[at] !== 0) return false;
    tiles[at] = 1;
    taken.push(at);
    return true;
  };
  let can = pieces.every((piece) => tilesOf(rectOf(kinds, piece)).every(take)) && more.every(({ elbow }) => elbow === null || tiles[elbow[1] * side + elbow[0]] !== 1);
  if (can) {
    const all = [...filling.standing.map(({ piece }) => piece), ...pieces];
    const open = openFloor(kinds, { size: room.size, pieces: all });
    const isSeat = ([x, y]: Tile): boolean => all.some((one) => kinds[one.kind]!.seat !== undefined && meet(rectOf(kinds, one), { x0: x, y0: y, x1: x + 1, y1: y + 1 }));
    const isMet = ({ any, seat }: Need): boolean => any.some(([x, y]) => open(x, y)) || (seat && any.some(isSeat));
    can = tiles.every((tile, at) => tile === 1 || open(at % side, Math.floor(at / side))) && filling.needs.every(isMet) && pieces.every((piece) => needsOf(kinds, piece).every(isMet));
  }
  for (const at of taken) tiles[at] = 0;
  return can;
}

/**
 * How ill it looks to have a piece here, in tiles it would rather go: before the face of one at work, before what hangs
 * on a wall, before something else that is then hardly seen, or behind such a thing itself.
 */
function illAt({ kinds, faces, walls, standing }: Filling, piece: OnFloor): number {
  if (kinds[piece.kind]!.edge === true) return 0;
  const [rect, seen] = [rectOf(kinds, piece), seenOf(kinds, piece)];
  let ill = 0;
  for (const face of faces) if (isBefore(face.rect, rect)) ill += 9 * Math.max(0, over(face.seen, seen) / area(face.seen) - 0.1);
  for (const { seen: there } of walls) ill += 7 * Math.max(0, over(there, seen) / area(there) - 0.12);
  for (const other of standing) {
    if (kinds[other.piece.kind]!.edge === true) continue;
    const hidden = isBefore(other.rect, rect) ? over(other.seen, seen) / area(other.seen) : isBefore(rect, other.rect) ? over(seen, other.seen) / area(seen) : 0;
    ill += 6 * Math.max(0, hidden - 0.45);
  }
  return ill;
}

function stand(filling: Filling, item: Item, { pieces, elbow }: Placed): void {
  const { kinds, side, tiles } = filling;
  for (const piece of pieces) {
    const rect = rectOf(kinds, piece);
    for (const [x, y] of tilesOf(rect)) tiles[y * side + x] = 1;
    filling.filled += (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
    filling.standing.push({ piece, rect, seen: seenOf(kinds, piece), item });
    filling.needs.push(...needsOf(kinds, piece));
    if (kinds[piece.kind]!.work === true) filling.faces.push({ rect, seen: faceOf(kinds, piece) });
  }
  if (elbow !== null) tiles[elbow[1] * side + elbow[0]] = 2;
}

// ---------- what is to stand in it ----------

/** What is put on the floor in one: a piece, or a whole place to work. */
type Item = { readonly kind: string; readonly isWork: boolean; readonly lead: boolean; readonly area: number; readonly x: number; readonly y: number; readonly turned: boolean | null; readonly on: readonly string[] };
/** `elbow`: at a place to work, the tile beside the chair, which stays free. */
type Placed = { readonly pieces: readonly OnFloor[]; readonly elbow: Tile | null; readonly turned: boolean; readonly x: number; readonly y: number };

const sizeOf = (kinds: Kinds, { isWork, kind }: Item, turned: boolean): readonly [number, number] => (isWork ? [2, 2] : footprintOf(kinds[kind]!, turned));

function placedAt(filling: Filling, item: Item, x: number, y: number, turned: boolean): Placed {
  // Their numbers are theirs once they stand: a place that is only tried uses none up.
  const id = filling.ids;
  if (!item.isWork) return { pieces: [{ id, kind: item.kind, turned, x, y }], elbow: null, turned, x, y };
  const [chair, desk] = item.lead ? ['leadchair', 'leaddesk'] : [SEAT, 'desk'];
  // The chair stands before the far half of the desk; the monitor is on the near one.
  const seat = { id, kind: chair!, turned, x: turned ? x : x + 1, y: turned ? y + 1 : y };
  const table = { id: id + 1, kind: desk!, turned: !turned, x: turned ? x + 1 : x, y: turned ? y : y + 1 };
  return { pieces: [seat, table], elbow: [x, y], turned, x, y };
}

/** The ways round it can be, each with how much against the wish that is. */
function waysRound({ kinds }: Filling, { kind, isWork, turned }: Item): readonly (readonly [boolean, number])[] {
  const [w, d] = isWork ? [2, 2] : footprintOf(kinds[kind]!, false);
  if (!isWork && w === d && facingOf(kinds[kind]!, false) === null) return [[turned ?? false, 0]];
  return turned === null ? [[false, 0], [true, 0.01]] : [[turned, 0], [!turned, 3]];
}
/** Whether it wants a wall behind it, and is not wished for right in the middle. */
const wantsWall = ({ kinds }: Filling, { kind, isWork, x, y }: Item): boolean =>
  !isWork && (kinds[kind]!.wallBack === true || BACKED.has(kind)) && !(FREE_STANDING.has(kind) && Math.min(x, y) >= FAR_FROM_WALL);
const atWall = ({ kinds }: Filling, { kind }: Item, x: number, y: number, turned: boolean): boolean => (facingOf(kinds[kind]!, turned) === 'x' ? x : y) === 0;

/** The best place for one thing whose wish is moved over by `shift`. */
function placeFor(filling: Filling, item: Item, [sx, sy]: readonly [number, number], astray: number): Placed | null {
  const { kinds, side } = filling;
  const isWalled = wantsWall(filling, item);
  const tries: { readonly x: number; readonly y: number; readonly turned: boolean; readonly far: number }[] = [];
  for (const [turned, against] of waysRound(filling, item)) {
    const [w, d] = sizeOf(kinds, item, turned);
    // Turned the other way it keeps its middle where it was wished.
    const [ow, od] = sizeOf(kinds, item, item.turned ?? turned);
    const [tx, ty] = [item.x + sx + (ow - w) / 2, item.y + sy + (od - d) / 2];
    for (let y = 0; y <= side - d; y++) {
      for (let x = 0; x <= side - w; x++) {
        if (isWalled && !atWall(filling, item, x, y, turned)) continue;
        // What wants a wall is measured along it: how far off the wall it was wished counts for little.
        const off = isWalled ? (facingOf(kinds[item.kind]!, turned) === 'x' ? Math.hypot((x - tx) * 0.5, y - ty) : Math.hypot(x - tx, (y - ty) * 0.5)) : Math.hypot(x - tx, y - ty);
        if (off <= astray) tries.push({ x, y, turned, far: off + against });
      }
    }
  }
  tries.sort((a, b) => a.far - b.far);
  let [best, least]: [Placed | null, number] = [null, Infinity];
  for (const { x, y, turned, far } of tries) {
    if (far >= least) break;
    const there = placedAt(filling, item, x, y, turned);
    const cost = far + there.pieces.reduce((sum, piece) => sum + illAt(filling, piece), 0) + hiddenFace(filling, item, there);
    if (cost < least && canStand(filling, [there])) [best, least] = [there, cost];
  }
  return best;
}
/** The face of one who would sit at this place to work, as far as what stands before it hides it. */
function hiddenFace({ kinds, standing }: Filling, { isWork }: Item, { pieces: [seat] }: Placed): number {
  if (!isWork) return 0;
  const [rect, face] = [rectOf(kinds, seat!), faceOf(kinds, seat!)];
  return standing.reduce((sum, other) => sum + (isBefore(rect, other.rect) ? 9 * Math.max(0, over(face, other.seen) / area(face) - 0.1) : 0), 0);
}

const SHIFTS: readonly (readonly [number, number])[] = Array.from({ length: 81 }, (_, i) => [(i % 9) - 4, Math.floor(i / 9) - 4] as const)
  .filter((shift) => Math.hypot(...shift) <= 4)
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** Whether there is room for so many tiles more. */
const holdsMore = ({ filled, side }: Filling, more: number): boolean => filled + more <= FILLED_MOST * side * side;

/**
 * Puts these on the floor, which go together: all as they were wished, or all moved over by as little as there is room
 * for; where there is none for that, one after the other, each as far over as those before it had to go. `shift`: how
 * far others of theirs have gone already. Says how far these did.
 */
function putTogether(filling: Filling, items: readonly Item[], shift: readonly [number, number], astray: number): readonly [number, number] {
  const { kinds } = filling;
  const snapped = items.map((item) => {
    if (!wantsWall(filling, item)) return item;
    // Against the wall it says, or the nearer one.
    const turned = item.turned ?? ((facingOf(kinds[item.kind]!, false) === 'x') !== item.x <= item.y);
    return { ...item, turned, ...(facingOf(kinds[item.kind]!, turned) === 'x' ? { x: 0 } : { y: 0 }) };
  });
  const tilesIn = (item: Item): number => { const [w, d] = sizeOf(kinds, item, false); return w * d; };
  if (items.length > 1 && holdsMore(filling, items.reduce((sum, item) => sum + tilesIn(item), 0))) {
    let best: { readonly all: readonly Placed[]; readonly by: readonly [number, number] } | null = null;
    let least = 5;
    for (const [dx, dy] of SHIFTS) {
      const far = Math.hypot(dx, dy);
      if (far >= least) break;
      const by = [shift[0] + dx, shift[1] + dy] as const;
      const ids = filling.ids;
      const all = snapped.map((item) => {
        const isWalled = wantsWall(filling, item);
        const turned = item.turned ?? false;
        // What stands against a wall moves along it alone.
        const along = isWalled ? facingOf(kinds[item.kind]!, turned) : null;
        const there = placedAt(filling, item, item.x + (along === 'x' ? 0 : by[0]), item.y + (along === 'y' ? 0 : by[1]), turned);
        filling.ids += there.pieces.length;
        return there;
      });
      filling.ids = ids;
      if (all.some(({ x, y }) => x < 0 || y < 0)) continue;
      const cost = far + all.reduce((sum, there, i) => sum + there.pieces.reduce((ill, piece) => ill + illAt(filling, piece), 0) + hiddenFace(filling, snapped[i]!, there), 0);
      if (cost < least && canStand(filling, all)) [best, least] = [{ all, by }, cost];
    }
    if (best !== null) {
      best.all.forEach((there, i) => {
        filling.ids += there.pieces.length;
        stand(filling, snapped[i]!, there);
      });
      return best.by;
    }
  }
  const gone: (readonly [number, number])[] = [];
  let by = shift;
  for (const item of snapped) {
    const there = holdsMore(filling, tilesIn(item)) || item.isWork ? placeFor(filling, item, by, astray) : null;
    if (there === null) {
      filling.left.push(item.isWork ? 'desk' : item.kind);
      continue;
    }
    filling.ids += there.pieces.length;
    stand(filling, item, there);
    if (wantsWall(filling, item)) continue;
    gone.push([there.x - item.x, there.y - item.y]);
    by = [0, 1].map((i) => Math.round(gone.reduce((sum, one) => sum + one[i]!, 0) / gone.length)) as unknown as readonly [number, number];
  }
  return by;
}

// ---------- the rugs, the walls and the small things ----------

/** How much a rug is worth here: it is for what lies on it of its own area, and not for what is of another's. */
function rugWorth({ standing, side }: Filling, { x0, y0, x1, y1 }: Rect, itsArea: number): number {
  let worth = 0;
  for (const { rect, item } of standing) {
    const on = Math.max(0, Math.min(x1, rect.x1) - Math.max(x0, rect.x0)) * Math.max(0, Math.min(y1, rect.y1) - Math.max(y0, rect.y0));
    if (on === 0) continue;
    const all = (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
    // What is half on it stands askew.
    worth += item.area === itsArea ? on * 0.5 - (on < all ? 0.35 : 0) : -on * 0.6;
  }
  return worth - (x1 > side || y1 > side ? 99 : 0);
}
function layRug(filling: Filling, { kind, x, y, turned, area: its }: Item, shift: readonly [number, number]): void {
  const { kinds, side, rugs } = filling;
  const isSquare = footprintOf(kinds[kind]!, false)[0] === footprintOf(kinds[kind]!, false)[1];
  let [best, least]: [{ readonly piece: OnFloor; readonly rect: Rect } | null, number] = [null, Infinity];
  for (const way of isSquare ? [false] : turned === null ? [false, true] : [turned]) {
    for (let ty = 0; ty < side; ty++) {
      for (let tx = 0; tx < side; tx++) {
        const far = Math.hypot(tx - x - shift[0], ty - y - shift[1]);
        if (far > ASTRAY / 2) continue;
        const piece = { id: filling.ids, kind, turned: way, x: tx, y: ty };
        const rect = rectOf(kinds, piece);
        const cost = far * 0.8 - rugWorth(filling, rect, its);
        if (cost < least && rect.x1 <= side && rect.y1 <= side && !rugs.some((other) => meet(rect, other.rect))) [best, least] = [{ piece, rect }, cost];
      }
    }
  }
  if (best === null) return void filling.left.push(kind);
  filling.ids += 1;
  rugs.push(best);
}

/** What hangs keeps so far from what hangs beside it, where there is room for that, and from the corner. */
const BESIDE = 0.25;
/** The tiles right before a door. */
export const beforeDoor = ({ wall, at }: OnWall, long: number): Tile[] => {
  const from = Math.floor(at + 0.3);
  return Array.from({ length: Math.ceil(at + long - 0.3) - from }, (_, i): Tile => (wall === 'x0' ? [0, from + i] : [from + i, 0]));
};
function hang(filling: Filling, { kind, wall, at }: Extract<Wish, { is: 'wall' }>): boolean {
  const { room, kinds, side, walls } = filling;
  const { length, height } = kinds[kind]!.wall!;
  const there = walls.map(({ piece }) => piece);
  let [best, least]: [OnWall | null, number] = [null, Infinity];
  for (const [on, against] of [[wall, 0], [wall === 'x0' ? 'y0' : 'x0', 4]] as const) {
    for (let along = 0; along <= side - length; along += 0.25) {
      if (!clearOnWall(kinds, there, on, along, length)) continue;
      const isTight = along < BESIDE || !clearOnWall(kinds, there, on, along - BESIDE, length + 2 * BESIDE);
      const cost = against + Math.abs(along - at) + (isTight ? 1.5 : 0);
      if (cost < least) [best, least] = [hung(room, { id: filling.ids, kind, turned: false, x: 0, y: 0 }, on, along, height), cost];
    }
  }
  if (best === null) return false;
  filling.ids += 1;
  walls.push({ piece: best, seen: seenOf(kinds, best) });
  if (kind === 'door') for (const [x, y] of beforeDoor(best, length)) filling.tiles[y * side + x] = 2;
  // The four go and stand before a board.
  if (kind === 'board') filling.needs.push({ any: frontOf({ room, kinds }, best).map(({ tile }) => tile), seat: false });
  return true;
}

/** How many small things there is room for on a top, and where: beside a keyboard one; else one on each tile. */
function setOut(filling: Filling, host: OnFloor, on: readonly string[], isWork: boolean): readonly string[] {
  const { kinds, style } = filling;
  const size = footprintOf(kinds[host.kind]!, host.turned);
  const isLong = size[0] > size[1];
  const put = (kind: string, along: number, deep: number, turned: boolean): void => {
    const [dx, dy] = isLong ? [along, deep] : [deep, along];
    const [id, piece] = [filling.ids++, { kind, turned }];
    filling.tops.push(kind === 'keyboard' ? lying(host, size, { ...piece, id, x: 0, y: 0 }, dx, dy) : { ...piece, id, on: host.id, dx, dy });
  };
  if (isWork) {
    put('monitor', 0.3, 0.5, host.turned);
    put('keyboard', 1.2, KEYS.deep, false);
    if (on.length > 0) put(on[0]!, 0.2, 0.84, !host.turned);
    return on.slice(1);
  }
  const long = Math.max(...size);
  const there = filling.tops.filter((top) => top.on === host.id).length;
  const free = on.slice(0, Math.max(0, holdsOf(style, host.kind, kinds[host.kind]!) - there));
  // One alone lies in the middle, unless another is to come beside it.
  free.forEach((kind, i) => put(kind, there + free.length === 1 || SMALL_TOPS.has(`${style}.${host.kind}`) ? long / 2 : there + i + 0.5, 0.5, long > 1 && kinds[host.kind]!.face === undefined && !host.turned));
  return on.slice(free.length);
}

// ---------- all of it ----------

const finite = (value: number, usual: number): number => (Number.isFinite(value) ? value : usual);

/** The wishes as what is put in the room, held to what this style has and to how many of a kind there can be. */
function sorted(filling: Filling, wishes: readonly Wish[]): { readonly items: readonly Item[]; readonly loose: readonly Item[]; readonly walls: readonly Extract<Wish, { is: 'wall' }>[] } {
  const { kinds, room, side, left } = filling;
  const counts = new Map<string, number>();
  const has = (kind: string): boolean => {
    // What is of a place to work comes with it, and is not told of as having found no place.
    if (kinds[kind] === undefined || OF_WORK.has(kind)) return false;
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    const isThere = !room.without.includes(kind) && count <= (MOST[kind] ?? MOST_ELSE);
    if (!isThere) left.push(kind);
    return isThere;
  };
  const tops = (on: readonly string[]): string[] => on.slice(0, 6).filter((kind) => kinds[kind]?.top === true && has(kind));
  const [items, loose, walls]: [Item[], Item[], Extract<Wish, { is: 'wall' }>[]] = [[], [], []];
  let places = 0;
  for (const wish of wishes.slice(0, WISHES_MOST)) {
    if (wish.is === 'wall') {
      if (kinds[wish.kind]?.wall !== undefined && has(wish.kind)) walls.push({ ...wish, at: finite(wish.at, side / 2) });
      continue;
    }
    const at = { area: wish.area, x: Math.round(within(finite(wish.x, side / 2), 0, side - 1)), y: Math.round(within(finite(wish.y, side / 2), 0, side - 1)), turned: wish.turned };
    if (wish.is === 'work') {
      if (++places > PLACES_MOST) left.push('desk');
      else items.push({ ...at, kind: '', isWork: true, lead: wish.lead, on: tops(wish.on) });
    } else {
      const kind = kinds[wish.kind];
      if (kind === undefined || kind.wall !== undefined || !has(wish.kind)) continue;
      (kind.top === true ? loose : items).push({ ...at, kind: wish.kind, isWork: false, lead: false, on: kind.surface === undefined ? [] : tops(wish.on) });
    }
  }
  return { items, loose, walls };
}

/** What an area is there for: what one sits on or plays at, and the table that goes with it. */
const isCore = ({ kinds }: Filling, { kind }: Item): boolean => kinds[kind]!.seat !== undefined || ['table', 'tvset', 'foosball'].includes(kind);

/** The way a thing goes by what is beside it in its area, where nobody said: a table as the sofa stands, a cushion toward the table, a chair to play in before the screen. */
function turnedBy(item: Item, others: readonly Item[]): Item {
  const mine = others.filter((other) => other.area === item.area && other !== item);
  const [sofa, table, screen] = ['sofa', 'table', 'tvset'].map((kind) => mine.find((other) => other.kind === kind));
  if (item.kind === 'rocker' || item.kind === 'bench') return screen === undefined ? item : { ...item, turned: screen.turned ?? screen.x > screen.y };
  if (item.turned !== null) return item;
  if (item.kind === 'table' && sofa !== undefined) return { ...item, turned: sofa.turned };
  if (item.kind === 'pouf' && table !== undefined) return { ...item, turned: table.x - item.x > table.y - item.y };
  return item;
}

/** A bench is drawn up to the piano, where it can be played from it. */
function drawnUp({ kinds, standing }: Filling, item: Item): Item {
  const piano = item.kind === 'bench' ? standing.find(({ piece }) => piece.kind === 'tvset') : undefined;
  if (piano === undefined) return item;
  const alongX = facingOf(kinds[piano.piece.kind]!, piano.piece.turned) === 'x';
  return { ...item, turned: !alongX, x: alongX ? piano.rect.x1 : piano.rect.x0, y: alongX ? piano.rect.y0 : piano.rect.y1 };
}

/** One lead's place, and enough others: whoever is wished for as a second lead sits at a desk as the others do. */
function placesOf(items: readonly Item[], side: number): readonly Item[] {
  const works = items.filter(({ isWork }) => isWork);
  const lead = works.find((item) => item.lead) ?? works[0];
  const all = works.map((item) => ({ ...item, lead: item === lead }));
  const none = { kind: '', isWork: true, area: -1, turned: false, on: [] };
  if (all.length === 0) all.push({ ...none, lead: true, x: 2, y: 2 });
  while (all.length < PLACES_LEAST) {
    // Beside the last one, in the row it is in; at the end of the row, in a row of their own.
    const last = all.at(-1)!;
    const x = last.x + 3;
    all.push({ ...none, area: last.area, turned: last.turned, lead: false, ...(x + 2 < side ? { x, y: last.y } : { x: 2, y: Math.min(side - 3, last.y + 4) }) });
  }
  return all;
}

/** The room these wishes make. */
export function settled({ style: asked, choices, wishes }: RoomWish): Settled {
  const style = Object.hasOwn(ROOMS, asked) ? asked : DEFAULT_ROOM;
  const its = choicesOf(choices);
  const { wall: _wall, floor: _floor, size: _size, ...bare } = ROOMS[style]!;
  const room: RoomTemplate = { ...bare, ...its, pieces: [] };
  const side = gridOf(room).columns;
  const filling: Filling = { style, room, kinds: kindsIn(room), side, standing: [], rugs: [], walls: [], tops: [], needs: [], tiles: new Uint8Array(side * side), faces: [], left: [], ids: 1, filled: 0 };
  const { items: all, loose, walls } = sorted(filling, wishes);

  // The door is hung before anything else, and all that hangs before what stands under it.
  const door = walls.find(({ kind }) => kind === 'door') ?? { is: 'wall', kind: 'door', wall: 'x0', at: side / 2 };
  for (const wish of [door, ...walls.filter((wish) => wish !== door)]) if (!hang(filling, wish)) filling.left.push(wish.kind);

  const isRug = ({ kind }: Item): boolean => filling.kinds[kind]?.floor !== undefined;
  const areas = new Map<number, { readonly works: Item[]; readonly things: Item[]; readonly rugs: Item[] }>();
  const areaOf = (at: number) => areas.get(at) ?? areas.set(at, { works: [], things: [], rugs: [] }).get(at)!;
  for (const work of placesOf(all, side)) areaOf(work.area).works.push(work);
  for (const item of all) if (!item.isWork) (isRug(item) ? areaOf(item.area).rugs : areaOf(item.area).things).push(turnedBy(item, all));
  // The four have their places before anything else has one.
  const shifts = new Map([...areas].map(([at, { works }]) => [at, putTogether(filling, works, [0, 0], Infinity)]));
  for (const [at, { things, rugs }] of areas) {
    // First what makes it what it is, seats and what they stand round; then what is set beside that; a bench when the piano has its place.
    const parts = [things.filter((item) => isCore(filling, item) && item.kind !== 'bench'), things.filter((item) => !isCore(filling, item))];
    let shift = shifts.get(at)!;
    shift = putTogether(filling, parts[0]!, shift, ASTRAY);
    for (const bench of things.filter(({ kind }) => kind === 'bench')) putTogether(filling, [drawnUp(filling, bench)], shift, ASTRAY);
    for (const item of parts[1]!) putTogether(filling, [item], shift, item.kind === 'glass' ? 1.5 : ASTRAY);
    for (const rug of rugs) layRug(filling, rug, shift);
  }

  for (const { piece, item } of filling.standing) if (filling.kinds[piece.kind]!.surface !== undefined && (item.isWork || item.on.length > 0)) filling.left.push(...setOut(filling, piece, item.on, item.isWork));
  for (const item of loose) {
    // A small thing nobody said what it is to be on goes on the nearest top with room.
    const farFrom = ({ rect }: Standing): number => Math.hypot(rect.x0 - item.x, rect.y0 - item.y);
    const hosts = filling.standing.filter(({ piece }) => filling.kinds[piece.kind]!.surface !== undefined && !OF_WORK.has(piece.kind)).sort((a, b) => farFrom(a) - farFrom(b));
    if (!hosts.some(({ piece }) => setOut(filling, piece, [item.kind], false).length === 0)) filling.left.push(item.kind);
  }

  const pieces: Piece[] = [...filling.rugs, ...filling.standing, ...filling.walls].map(({ piece }) => piece);
  pieces.push(...filling.tops);
  const numbers = new Map(pieces.map(({ id }, i) => [id, i + 1]));
  const own = { ...its, pieces: pieces.map((piece): Piece => ({ ...piece, id: numbers.get(piece.id)!, ...('on' in piece && { on: numbers.get(piece.on)! }) }) as Piece) };
  return { style, own, left: filling.left };
}
