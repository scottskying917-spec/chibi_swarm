import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import type { Facing } from './figure-view.ts';
import { FIGURE_HEIGHT } from './figure-view.ts';
import { blockedIn, findPath, type Tile } from './floor-path.ts';
import { shuffled, type Chance } from './leisure-things.ts';
import { facingOf, FURNITURE, gridOf, kindsIn, onFloor, type Kinds, type OnFloor } from './room.ts';
import { boxOf, iso, rectOf, type Rect } from './room-view.ts';

/**
 * Where in a room the four do what they do in their free time: the tile before a shelf, a counter or the board, a
 * place in the open where all of one is seen, a free seat, two tiles side by side for two who talk, the seats and the
 * table two play at. All of it from the room's own arrangement and from who is where. Ported from the approved
 * sample's `visit`, `openSpot`, `roomy`, `hidden`, `covers`, `pairCells`, `toSofa`, `toRockers` and `toFoos`.
 */

/** The floor as one who looks for a place finds it: the room, on which tiles something stands, and the tiles the others are on or on their way to. */
export type Ground = { readonly room: RoomTemplate; readonly kinds: Kinds; readonly blocked: (x: number, y: number) => boolean; readonly kept: readonly Tile[] };
/** One stands on this tile facing this way; `before`: the piece it stands before. */
export type Stand = { readonly tile: Tile; readonly facing: Facing; readonly before: number | null };
/** One sits on this tile of this seat. */
export type Sit = { readonly seat: OnFloor; readonly tile: Tile };

export function groundOf(room: RoomTemplate, kept: readonly Tile[]): Ground {
  const kinds = kindsIn(room);
  return { room, kinds, blocked: blockedIn(kinds, room), kept };
}

const same = (a: Tile, b: Tile): boolean => a[0] === b[0] && a[1] === b[1];
const apart = (a: Tile, b: Tile): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
/** The way there: null when there is none, empty when it is there already. */
export const wayTo = ({ room, kinds }: Ground, from: Tile, to: Tile): Tile[] | null => findPath(kinds, room, from, to);

/** Whether one can stand on this tile with nobody on it or right beside it. */
const isOpen = ({ blocked, kept }: Ground, tile: Tile): boolean => !blocked(...tile) && !kept.some((other) => apart(other, tile) <= 1);

/** How high the pictures of things are for their width, as far as it matters for what they hide. What is not named is as high as it is wide. */
export const HIGH_FOR_WIDTH: Readonly<Record<string, number>> = { cabinet: 1.6, server: 1.75, bookshelf: 1.82, fridge: 1.38, water: 2.5, floorlamp: 2.5, plant: 1.6, chair: 1.55, leadchair: 1.55, arcade: 1.6, rocker: 1.25, monitor: 1.24, lamp: 1.46, booth: 1.74, octopus: 1.27 };

type Screen = { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
const over = (a: Screen, b: Screen): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** Whether what takes `near` stands before one who takes `one`, for the viewer. */
export function isBefore(one: Rect, near: Rect): boolean {
  const oneIsBehind = one.x1 <= near.x0 || one.y1 <= near.y0;
  const nearIsBehind = near.x1 <= one.x0 || near.y1 <= one.y0;
  return oneIsBehind && !nearIsBehind;
}

/** What stands in the room, and what is on it: the tiles it takes and where its picture is. */
function thingsIn({ room, kinds }: Ground): { readonly on: Rect; readonly at: Screen }[] {
  const hostOf = (piece: Piece): OnFloor | undefined => (onFloor(piece) ? piece : 'on' in piece ? room.pieces.filter(onFloor).find((other) => other.id === piece.on) : undefined);
  return room.pieces.flatMap((piece) => {
    const [host, kind] = [hostOf(piece), kinds[piece.kind]!];
    if (host === undefined || kind.width === undefined || kinds[host.kind]!.edge === true) return [];
    const { x, y, w, h } = boxOf(kinds, room.pieces, piece, { w: 1, h: HIGH_FOR_WIDTH[piece.kind] ?? 0.95 });
    return [{ on: rectOf(kinds, host), at: { x0: x + w * 0.08, y0: y + h * 0.08, x1: x + w * 0.92, y1: y + h } }];
  });
}

/**
 * How much of one who would stand on a tile is hidden, by what stands before it and by the others, and how much of the
 * others' faces it would hide: the less, the better. `tall`: how much over its head is to be seen too; `low`: up to
 * which share of its height from below nothing counts.
 */
function hidingIn(ground: Ground): (tile: Tile, tall?: number, low?: number) => number {
  const things = thingsIn(ground);
  return ([x, y], tall = 0, low = 0.4) => {
    const [sx, sy] = iso(x + 0.5, y + 0.5);
    const body: Screen = { x0: sx - 54, y0: sy - FIGURE_HEIGHT - tall, x1: sx + 54, y1: sy - FIGURE_HEIGHT * low };
    const own: Rect = { x0: x + 0.22, y0: y + 0.22, x1: x + 0.78, y1: y + 0.78 };
    let hidden = 0;
    for (const { on, at } of things) if (isBefore(own, on)) hidden += over(body, at);
    for (const [ox, oy] of ground.kept) {
      const [tx, ty] = iso(ox + 0.5, oy + 0.5);
      if (ox + oy > x + y) hidden += over(body, { x0: tx - 50, y0: ty - FIGURE_HEIGHT, x1: tx + 50, y1: ty });
      else if (ox + oy < x + y) hidden += over({ x0: sx - 50, y0: sy - FIGURE_HEIGHT, x1: sx + 50, y1: sy }, { x0: tx - 54, y0: ty - FIGURE_HEIGHT, x1: tx + 54, y1: ty - FIGURE_HEIGHT * 0.4 });
    }
    return hidden;
  };
}

/** Every tile a piece covers. */
export function tilesUnder({ x0, y0, x1, y1 }: Rect): Tile[] {
  return Array.from({ length: (x1 - x0) * (y1 - y0) }, (_, i): Tile => [x0 + (i % (x1 - x0)), y0 + Math.floor(i / (x1 - x0))]);
}
function everyTile({ room }: Ground): Tile[] {
  const { columns, rows } = gridOf(room);
  return tilesUnder({ x0: 0, y0: 0, x1: columns, y1: rows });
}

/** Where one stands before a piece, facing it: a tile from the wall for what hangs there, else along its front. */
export function frontOf({ room, kinds }: Pick<Ground, 'room' | 'kinds'>, piece: Piece): Stand[] {
  const kind = kinds[piece.kind]!;
  if ('wall' in piece) {
    const from = Math.ceil(piece.at - 0.2);
    const along = Array.from({ length: gridOf(room).columns }, (_, i) => from + i).filter((i) => i >= 0 && i + 0.8 <= piece.at + kind.wall!.length);
    return along.map((i): Stand => ({ tile: piece.wall === 'y0' ? [i, 1] : [1, i], facing: piece.wall === 'y0' ? 'y-' : 'x-', before: piece.id }));
  }
  if (!onFloor(piece)) return [];
  const r = rectOf(kinds, piece);
  if (facingOf(kind, piece.turned) === 'x') return Array.from({ length: r.y1 - r.y0 }, (_, i): Stand => ({ tile: [r.x1, r.y0 + i], facing: 'x-', before: piece.id }));
  return Array.from({ length: r.x1 - r.x0 }, (_, i): Stand => ({ tile: [r.x0 + i, r.y1], facing: 'y-', before: piece.id }));
}

/** The pieces of these kinds in the room, on the floor or on a wall. */
export const piecesOf = ({ room }: Ground, kinds: readonly string[]): Piece[] => room.pieces.filter((piece) => kinds.includes(piece.kind) && !('on' in piece));

/** A free tile before one of the pieces of these kinds that there is a way to, where it is hidden least; which kind and which piece is chance's to say. */
export function standBefore(ground: Ground, from: Tile, kinds: readonly string[], chance: Chance): Stand | null {
  const hidden = hidingIn(ground);
  for (const kind of shuffled(kinds, 'kind', chance)) {
    for (const piece of shuffled(piecesOf(ground, [kind]), `one ${kind}`, chance)) {
      const free = frontOf(ground, piece).filter(({ tile }) => isOpen(ground, tile));
      const best = free.sort((a, b) => hidden(a.tile) - hidden(b.tile)).find(({ tile }) => wayTo(ground, from, tile) !== null);
      if (best !== undefined) return best;
    }
  }
  return null;
}

/** So many of the best places are as good as each other: chance has one of them. */
const AS_GOOD = 4;
/** One of the best of these tiles that there is a way to. */
function oneOfBest(ground: Ground, from: Tile, tiles: readonly { readonly tile: Tile; readonly cost: number }[], chance: Chance): Tile | null {
  const best = [...tiles].sort((a, b) => a.cost - b.cost).slice(0, 3 * AS_GOOD).filter(({ tile }) => wayTo(ground, from, tile) !== null).slice(0, AS_GOOD);
  return best[Math.floor(chance('place') * best.length)]?.tile ?? null;
}

/** A place in the open not far from `from` where all of one is seen: where one drinks what it got. */
export function openPlace(ground: Ground, from: Tile, chance: Chance): Tile | null {
  const hidden = hidingIn(ground);
  return oneOfBest(ground, from, everyTile(ground).filter((tile) => isOpen(ground, tile)).map((tile) => ({ tile, cost: hidden(tile) / 60 + apart(tile, from) * 4 })), chance);
}

/** Round where there is room to stretch, in a room as large as it came, and how far from there. */
const ROOMY: { readonly at: readonly [number, number]; readonly within: number } = { at: [5.5, 10.5], within: 4.5 };
/** A place with room round it, in sight from head to foot. */
export function roomyPlace(ground: Ground, from: Tile, chance: Chance): Tile | null {
  const hidden = hidingIn(ground);
  const share = gridOf(ground.room).columns / FURNITURE.grid.columns;
  const far = ([x, y]: Tile): number => Math.hypot(x + 0.5 - ROOMY.at[0] * share, y + 0.5 - ROOMY.at[1] * share);
  const open = everyTile(ground).filter((tile) => far(tile) < ROOMY.within && isOpen(ground, tile));
  return oneOfBest(ground, from, open.map((tile) => ({ tile, cost: hidden(tile, 16, 0.03) / 60 + far(tile) * 5 })), chance);
}

const isKept = ({ kept }: Ground, tile: Tile): boolean => kept.some((other) => same(other, tile));
/** The free places on the seats of these kinds. */
function freeSeats(ground: Ground, kinds: readonly string[]): Sit[] {
  return piecesOf(ground, kinds).filter(onFloor).flatMap((seat) => tilesUnder(rectOf(ground.kinds, seat)).filter((tile) => !isKept(ground, tile)).map((tile) => ({ seat, tile })));
}
/** A free place on one of the seats of these kinds that there is a way to, one of those that `will` do; which kind, and which seat, is chance's to say. */
export function seatOn(ground: Ground, from: Tile, kinds: readonly string[], chance: Chance, will: (sit: Sit) => boolean = () => true): Sit | null {
  for (const kind of shuffled(kinds, 'seat', chance)) {
    const found = shuffled(freeSeats(ground, [kind]).filter(will), `on ${kind}`, chance).find(({ tile }) => wayTo(ground, from, tile) !== null);
    if (found !== undefined) return found;
  }
  return null;
}

/** Both of two have a way, each to its own. */
const bothReach = (ground: Ground, a: Tile, toA: Tile, b: Tile, toB: Tile): boolean => wayTo(ground, a, toA) !== null && wayTo(ground, b, toB) !== null;

/** Two tiles beside each other on the picture, for the one on the left, who faces down to the right, and the one on the right, who faces down to the left: both faces are seen. */
export type Pair = { readonly left: Tile; readonly right: Tile };

/**
 * Where two who are at `a` and at `b` meet to talk: near the middle between them, with room round it, where neither is
 * hidden and there is a way for both; and which of them goes to the left. `rightFor`: the one who must be on the right.
 */
export function pairPlace(ground: Ground, a: Tile, b: Tile, rightFor: 'a' | 'b' | null = null): (Pair & { readonly aIsLeft: boolean }) | null {
  const hidden = hidingIn(ground);
  const [mx, my] = [(a[0] + b[0]) / 2 + 0.5, (a[1] + b[1]) / 2 + 0.5];
  /** The more stands round a tile, the more crowded it is. */
  const crowd = ([x, y]: Tile): number => {
    let much = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (ground.blocked(x + i, y + j)) much += Math.abs(i) + Math.abs(j) <= 1 ? 3 : 1;
    return much;
  };
  const open = new Set(everyTile(ground).filter((tile) => isOpen(ground, tile)).map(String));
  const pairs = everyTile(ground).flatMap((left): (Pair & { cost: number })[] => {
    const right: Tile = [left[0] + 1, left[1] - 1];
    if (!open.has(String(left)) || !open.has(String(right))) return [];
    const cost = Math.hypot(left[0] + 1 - mx, left[1] - my) * 1.5 + (crowd(left) + crowd(right)) * 2.5 + (hidden(left, 60) + hidden(right, 60)) / 60;
    return [{ left, right, cost }];
  });
  for (const { left, right } of pairs.sort((p, q) => p.cost - q.cost)) {
    const aIsLeft = rightFor === null ? apart(a, left) + apart(b, right) <= apart(a, right) + apart(b, left) : rightFor === 'b';
    if (bothReach(ground, a, aIsLeft ? left : right, b, aIsLeft ? right : left)) return { left, right, aIsLeft };
  }
  return null;
}

/** Where one stands to listen to two who fight: in line with them on either side, facing them. The nearest first that there is a way to and nobody is at. */
export function besidePair(ground: Ground, from: Tile, { left, right }: Pair): { readonly tile: Tile; readonly facing: Facing; readonly path: Tile[] } | null {
  const [[lx, ly], [rx, ry]] = [left, right];
  const places: { tile: Tile; facing: Facing }[] = [
    { tile: [lx - 1, ly + 1], facing: 'x+' },
    { tile: [rx + 1, ry - 1], facing: 'y+' },
    { tile: [lx - 2, ly + 2], facing: 'x+' },
    { tile: [rx + 2, ry - 2], facing: 'y+' },
  ];
  for (const place of places) {
    const path = isOpen(ground, place.tile) ? wayTo(ground, from, place.tile) : null;
    if (path !== null) return { ...place, path };
  }
  return null;
}

/** Two on seats, each on its own place. `a` and `b` are the tiles the two are at. */
export type Seats = { readonly a: Sit; readonly b: Sit };

/** Two free places on one sofa that both have a way to. One who sits on it already keeps its place. */
export function sofaForTwo(ground: Ground, a: Tile, b: Tile, chance: Chance): Seats | null {
  const sofas = shuffled(piecesOf(ground, ['sofa']).filter(onFloor), 'sofa', chance).map((seat) => ({ seat, tiles: tilesUnder(rectOf(ground.kinds, seat)) }));
  const sitsOn = (tiles: readonly Tile[]): boolean => tiles.some((tile) => same(tile, a) || same(tile, b));
  for (const { seat, tiles } of sofas.sort((p, q) => Number(sitsOn(q.tiles)) - Number(sitsOn(p.tiles)))) {
    if (tiles.some((tile) => isKept(ground, tile))) continue;
    const own = [a, b].map((at) => tiles.find((tile) => same(tile, at)) ?? null);
    const rest = tiles.filter((tile) => !own.some((mine) => mine !== null && same(mine, tile)));
    const [toA, toB] = own.map((mine) => mine ?? rest.shift() ?? null);
    if (toA == null || toB == null || !bothReach(ground, a, toA, b, toB)) continue;
    return { a: { seat, tile: toA }, b: { seat, tile: toB } };
  }
  return null;
}

/** The seats one plays at before a screen, and before the keys of a piano. */
const PLAY_SEATS = ['rocker', 'bench'];
const SCREEN = 'tvset';
/** Whether one who sits on this place has the keys of the piano right before it. */
function atKeys(ground: Ground, { seat, tile: [x, y] }: Sit): boolean {
  const kind = ground.kinds[seat.kind]!;
  const step = kind.away === true ? -1 : 1;
  const [ax, ay] = facingOf(kind, seat.turned) === 'x' ? [x + step, y] : [x, y + step];
  return piecesOf(ground, [SCREEN]).filter(onFloor).some((piano) => {
    const r = rectOf(ground.kinds, piano);
    return ax >= r.x0 && ax < r.x1 && ay >= r.y0 && ay < r.y1 && (facingOf(ground.kinds[piano.kind]!, piano.turned) === 'x' ? x === r.x1 : y === r.y1);
  });
}
/** Two free places to play at that both have a way to: a seat each, or with `keys` both on one bench before the piano. */
export function playSeats(ground: Ground, a: Tile, b: Tile, keys: boolean, chance: Chance): Seats | null {
  const free = shuffled(freeSeats(ground, PLAY_SEATS).filter((sit) => !keys || atKeys(ground, sit)), 'play', chance);
  for (const one of free) {
    for (const other of free) {
      if (one === other || (keys && one.seat !== other.seat) || !bothReach(ground, a, one.tile, b, other.tile)) continue;
      return { a: one, b: other };
    }
  }
  return null;
}

/** Where two stand at a football table, one on either long side: `far` behind it, whose face is seen, and `near` before it. */
export function atFootball(ground: Ground, a: Tile, b: Tile, chance: Chance): { readonly far: Stand; readonly near: Stand; readonly aIsFar: boolean } | null {
  for (const table of shuffled(piecesOf(ground, ['foosball']).filter(onFloor), 'table', chance)) {
    const r = rectOf(ground.kinds, table);
    const alongX = r.x1 - r.x0 > r.y1 - r.y0;
    const sides = alongX
      ? Array.from({ length: r.x1 - r.x0 }, (_, i): [Stand, Stand] => [{ tile: [r.x0 + i, r.y0 - 1], facing: 'y+', before: table.id }, { tile: [r.x0 + i, r.y1], facing: 'y-', before: table.id }])
      : Array.from({ length: r.y1 - r.y0 }, (_, i): [Stand, Stand] => [{ tile: [r.x0 - 1, r.y0 + i], facing: 'x+', before: table.id }, { tile: [r.x1, r.y0 + i], facing: 'x-', before: table.id }]);
    for (const [far, near] of shuffled(sides, 'side', chance)) {
      if (!isOpen(ground, far.tile) || !isOpen(ground, near.tile)) continue;
      const aIsFar = apart(a, far.tile) + apart(b, near.tile) <= apart(a, near.tile) + apart(b, far.tile);
      if (bothReach(ground, a, aIsFar ? far.tile : near.tile, b, aIsFar ? near.tile : far.tile)) return { far, near, aIsFar };
    }
  }
  return null;
}
