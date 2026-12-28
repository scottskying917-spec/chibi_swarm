import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { RoomTalk } from '../contracts/app-api.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { seatedOn, type Member } from './cast.ts';
import { FIGURE_HEIGHT, type Facing } from './figure-view.ts';
import type { Tile } from './floor-path.ts';
import { blockedAt, facingOf, footprintOf, gridOf, kindsIn, nearestFree, onFloor, type Kinds, type OnFloor } from './room.ts';
import { spotOf } from './room-scene.ts';
import { viewRoom, ZOOMS } from './room-shell.ts';
import { rectOf, type Rect } from './room-view.ts';

/**
 * Where a discussion takes place in a room: round the low table before the sofa. Who is given which of the places, and
 * how near the room is looked at for all of them to be seen. All of it from the room's own arrangement. Nothing here
 * draws, and nothing here moves.
 */

/** One place at a discussion: the point of the floor, how high, the seat (null: one stands there), and the way one faces there. */
export type TalkPlace = Pick<Member, 'x' | 'y' | 'z' | 'seat' | 'facing'>;

/** How many tiles of floor there may be between the sofa and the table that belongs to it. */
const BEFORE_SOFA = 2;

/** The middle of a stretch of tiles. */
const middleOf = ({ x0, y0, x1, y1 }: Rect): readonly [number, number] => [(x0 + x1) / 2, (y0 + y1) / 2];
/** How far the middle of a tile is from the edge of a stretch of tiles: 0 inside it. */
const awayFrom = ({ x0, y0, x1, y1 }: Rect, [x, y]: Tile): number => Math.hypot(Math.max(x0 - x - 0.5, 0, x + 0.5 - x1), Math.max(y0 - y - 0.5, 0, y + 0.5 - y1));

/** The low table that stands before a sofa, or null. */
function tableBefore(kinds: Kinds, tables: readonly OnFloor[], sofa: OnFloor): OnFloor | null {
  const [s, alongX] = [rectOf(kinds, sofa), facingOf(kinds[sofa.kind]!, sofa.turned) === 'x'];
  return (
    tables.find((table) => {
      const t = rectOf(kinds, table);
      const gap = alongX ? t.x0 - s.x1 : t.y0 - s.y1;
      return gap >= 0 && gap <= BEFORE_SOFA && (alongX ? t.y0 < s.y1 && s.y0 < t.y1 : t.x0 < s.x1 && s.x0 < t.x1);
    }) ?? null
  );
}

/** The tiles along one of the table's two upper sides, a tile past either end: the side towards y = 0, whose people face `y+`, or the one towards x = 0, whose people face `x+`. */
function besideTable({ x0, y0, x1, y1 }: Rect, facing: Facing): Tile[] {
  const [from, to] = facing === 'y+' ? [x0 - 1, x1] : [y0 - 1, y1];
  return Array.from({ length: to - from + 1 }, (_, i): Tile => (facing === 'y+' ? [from + i, y0 - 1] : [x0 - 1, from + i]));
}

/** Whether this tile is at one of the table's two lower sides, or at the corner between them: before it, for the viewer. */
const isBefore = ({ x0, y0, x1, y1 }: Rect, { x, y }: { readonly x: number; readonly y: number }): boolean => (y === y1 && x >= x0 - 1 && x <= x1) || (x === x1 && y >= y0 - 1 && y <= y1);

/**
 * The four places at a discussion in this room: first the host's, then those of the voices in the order they are taken.
 * One sits on the sofa; one on the pouf beside the table, at the upper side of it that the sofa is not at; one on the
 * pouf before the table, turned the way the sofa is, so that no back is to the viewer. The host stands on the pouf's
 * side, where those who sit hide it least. So they are all round the table and everybody's face is seen. Where there is
 * no pouf before the table the third sits on the sofa too. What the room does not have a seat for is a free tile round
 * the table, or before the sofa, or in the middle of the room.
 */
export function talkPlaces(room: RoomTemplate): readonly TalkPlace[] {
  const kinds = kindsIn(room);
  const { columns, rows } = gridOf(room);
  const floor = room.pieces.filter(onFloor);
  const all = (kind: string): OnFloor[] => floor.filter((piece) => piece.kind === kind);
  // One whose back is to the viewer hides the faces.
  const sofas = all('sofa').filter(({ kind }) => kinds[kind]!.away !== true);
  const sofa = sofas.find((one) => tableBefore(kinds, all('table'), one) !== null) ?? sofas[0] ?? null;
  const table = sofa === null ? (all('table')[0] ?? null) : tableBefore(kinds, all('table'), sofa);
  const sofaWay = sofa === null ? null : seatedOn(kinds, sofa).facing;
  const round = table === null ? null : rectOf(kinds, table);

  // The pouf beside the table, on an upper side of it that the sofa is not at.
  const ways = (['y+', 'x+'] as const).filter((way) => way !== sofaWay);
  const beside = round === null ? [] : ways.flatMap((way) => besideTable(round, way).flatMap((tile) => all('pouf').filter(({ x, y }) => x === tile[0] && y === tile[1]).map((pouf) => ({ pouf, way }))));
  const pouf = beside[0] ?? null;
  const way = pouf?.way ?? ways[0]!;

  // What everybody is round: the table, else the floor before the sofa, else the middle of the room.
  const [sx, sy] = sofa === null ? [columns / 2, rows / 2] : middleOf(rectOf(kinds, sofa));
  const [mx, my] = round !== null ? middleOf(round) : [sx + (sofaWay === 'x+' ? 1 : 0), sy + (sofaWay === 'y+' ? 1 : 0)];
  const standing: Tile[] = [];
  /** One who stands on this tile. */
  const on = (tile: Tile, facing: Facing): TalkPlace => {
    standing.push(tile);
    return { x: tile[0] + 0.5, y: tile[1] + 0.5, z: 0, seat: null, facing };
  };
  /** One who finds no seat: on the nearest free tile, turned to the middle as far as its face still shows. */
  const free = (): TalkPlace => {
    const tile = nearestFree(kinds, room, mx, my, (x, y) => standing.some((one) => one[0] === x && one[1] === y));
    return on(tile, mx - tile[0] > my - tile[1] ? 'x+' : 'y+');
  };

  const near = pouf?.pouf ?? null;
  const second = near === null ? null : { ...seatedOn(kinds, near), facing: way };
  const front = round === null ? undefined : all('pouf').filter((one) => one !== near && isBefore(round, one)).sort((a, b) => b.x + b.y - a.x - a.y)[0];
  const before = front === undefined ? null : { ...seatedOn(kinds, front), facing: sofaWay ?? 'y+' };

  // The sofa's places, the one nearer to the pouf before the other. Alone there one sits on the other, clear of the host.
  const aim: readonly [number, number] = near === null ? [mx, my] : [near.x, near.y];
  const onSofa = sofa === null ? [] : tilesOf(kinds, sofa).sort((a, b) => Math.hypot(a[0] - aim[0], a[1] - aim[1]) - Math.hypot(b[0] - aim[0], b[1] - aim[1])).map((tile) => seatedOn(kinds, sofa, tile));
  const [first = null, third = null] = before === null ? onSofa : [onSofa.at(-1), before];

  const seated = [first, second, third].flatMap((place) => (place === null ? [] : [spotOf(kinds, room.pieces, place)]));
  /**
   * How far on the picture from whoever sits nearest one would be seen that stands on this tile: the less, the more the
   * two hide each other. Of one it would stand before only what lies to the side counts: that one's face is behind it.
   */
  const clear = ([tx, ty]: Tile): number => {
    const [x, y] = spotOf(kinds, room.pieces, { x: tx + 0.5, y: ty + 0.5, z: 0, seat: null });
    return Math.min(1e6, ...seated.map((one) => (y > one[1] ? Math.abs(one[0] - x) : Math.hypot(one[0] - x, one[1] - y))));
  };
  // Clear of those who sit, then close to the table, then the farther from the viewer: behind them, not before them.
  const hosts = round === null ? [] : besideTable(round, way).filter(([x, y]) => !blockedAt(kinds, room, x, y));
  const best = hosts.sort((a, b) => clear(b) - clear(a) || awayFrom(round!, a) - awayFrom(round!, b) || a[0] + a[1] - b[0] - b[1])[0];
  const host = best === undefined ? free() : on(best, way);
  return [host, first ?? free(), second ?? free(), third ?? free()];
}

/** Every tile a piece covers. */
function tilesOf(kinds: Kinds, piece: OnFloor): Tile[] {
  const [w, d] = footprintOf(kinds[piece.kind]!, piece.turned);
  return Array.from({ length: w * d }, (_, i): Tile => [piece.x + (i % w), piece.y + Math.floor(i / w)]);
}

/** Whether two places are one and the same. */
export const samePlace = (a: TalkPlace, b: TalkPlace): boolean => a.x === b.x && a.y === b.y && a.seat === b.seat && a.facing === b.facing;

/**
 * A discussion as the room has it: whose place is which of `talkPlaces`, for those who come. `host`: the one who leads
 * it, null when that one stays at its own place. `since`: the moment from which the talk now going on is counted: when
 * it began, or the last time it was broken off, by one leaving it or by the host beginning to sum up.
 */
export type Gathering = { readonly talk: string; readonly host: Vendor | null; readonly summing: boolean; readonly since: number; readonly places: Readonly<Partial<Record<Vendor, number>>> };

/** How long those at a meeting stay where they are once it is done, in milliseconds, for the person to look at what it came to; less where the conversation goes on before that. */
export const STAY_ON = 120_000;
/** When those at a meeting that is done get up; null for a talk that goes on. */
export const upAt = (talk: RoomTalk | null): number | null => (talk?.ended === undefined ? null : talk.ended + STAY_ON);

/** Which of the places each is given first: the host its own, a voice the seats in their order. */
const HOST_FIRST = [0, 1, 2, 3];
const SEATS_FIRST = [1, 2, 3, 0];

/**
 * The discussion of the room after `before`, now that `talk` is told of it: who comes to it, and to which place. It takes
 * two to come; once they have, each stays for as long as it is told of. One who has a place keeps it, and one who comes
 * later has the next that is free. `standsAt`: the tile each of the four is on or on its way to (null: none). A place
 * where one stands who has nothing to do with the talk is not free. The very same object where nothing changed.
 */
export function gathered(before: Gathering | null, talk: RoomTalk | null, places: readonly TalkPlace[], standsAt: (vendor: Vendor) => Tile | null, now: number): Gathering | null {
  if (talk === null || (upAt(talk) ?? Infinity) <= now) return null;
  const was = before?.talk === talk.talk ? before : null;
  const had = (vendor: Vendor): number | undefined => was?.places[vendor];
  const comes = talk.who.filter(({ stays }) => !stays);
  if (comes.length < 2 && !comes.some(({ vendor }) => had(vendor) !== undefined)) return null;
  const others = VENDORS.filter((vendor) => had(vendor) === undefined && !comes.some((one) => one.vendor === vendor));
  const isOn = (vendor: Vendor, i: number): boolean => {
    const tile = standsAt(vendor);
    return tile !== null && tile[0] === Math.floor(places[i]!.x) && tile[1] === Math.floor(places[i]!.y);
  };
  const open = (i: number): boolean => !others.some((vendor) => isOn(vendor, i));
  const given: Partial<Record<Vendor, number>> = {};
  for (const { vendor } of comes) {
    const own = had(vendor);
    // Its own place, unless it is away from it and somebody was put there meanwhile.
    if (own !== undefined && (isOn(vendor, own) || open(own))) given[vendor] = own;
  }
  for (const { vendor, part } of comes) {
    if (given[vendor] !== undefined) continue;
    given[vendor] = (part === 'host' ? HOST_FIRST : SEATS_FIRST).find((i) => open(i) && !Object.values(given).includes(i))!;
  }
  const host = comes.find(({ part }) => part === 'host')?.vendor ?? null;
  const summing = talk.state !== 'talking';
  if (was === null) return { talk: talk.talk, host, summing, since: talk.began, places: given };
  const names = Object.keys(was.places) as Vendor[];
  const left = names.some((vendor) => given[vendor] === undefined);
  const same = !left && names.length === comes.length && names.every((vendor) => given[vendor] === was.places[vendor]);
  if (same && was.host === host && was.summing === summing) return was;
  return { talk: was.talk, host, summing, since: left || was.summing !== summing ? now : was.since, places: given };
}

/** One at the talk with what is over its head, for the view: how far it reaches to each side, and how far below its feet, in points of the room. */
const FIGURE = { half: 60, below: 10, seatedLower: 18 };
/** The widest bubble of a talk to each side, and two rows of them over a head, in window points at a size of 1: those of two next to each other do not fit side by side. */
const BUBBLE = { half: 63, tall: 92 };

/**
 * How the room is looked at for a talk, in a space of the window: the largest step of `ZOOMS` at which all of its places
 * are in sight, with the heads there and the bubbles over them, and how far the room is moved for their middle to be in
 * the middle, as far as it can be moved. `size`: how large the bubbles are, whatever the step.
 */
export function closeOn(room: RoomTemplate, space: { readonly w: number; readonly h: number }, size = 1): { readonly zoom: number; readonly pan: readonly [number, number] } {
  const kinds = kindsIn(room);
  const spots = talkPlaces(room).map((place) => ({ at: spotOf(kinds, room.pieces, place), high: FIGURE_HEIGHT - (place.seat === null ? 0 : FIGURE.seatedLower) }));
  const whole = { x: 0, y: 0, ...space };
  for (const zoom of [...ZOOMS].reverse()) {
    const plain = viewRoom(whole, zoom, [0, 0], gridOf(room));
    const beside = Math.max(FIGURE.half * plain.scale, BUBBLE.half * size);
    const box = {
      left: Math.min(...spots.map(({ at }) => at[0])) * plain.scale - beside,
      right: Math.max(...spots.map(({ at }) => at[0])) * plain.scale + beside,
      top: Math.min(...spots.map(({ at, high }) => at[1] - high)) * plain.scale - BUBBLE.tall * size,
      bottom: Math.max(...spots.map(({ at }) => at[1] + FIGURE.below)) * plain.scale,
    };
    const { x, y, pan } = viewRoom(whole, zoom, [space.w / 2 - plain.x - (box.left + box.right) / 2, space.h / 2 - plain.y - (box.top + box.bottom) / 2], gridOf(room));
    if (x + box.left >= 0 && x + box.right <= space.w && y + box.top >= 0 && y + box.bottom <= space.h) return { zoom, pan };
  }
  return { zoom: ZOOMS[0]!, pan: [0, 0] };
}
