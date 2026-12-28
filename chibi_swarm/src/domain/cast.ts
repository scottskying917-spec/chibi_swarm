import type { Vendor } from '../contracts/activity.ts';
import type { AtTalk } from '../contracts/app-api.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import type { Mood } from './character.ts';
import { stanceAt, type Facing, type Stance } from './figure-view.ts';
import type { Living } from './leisure-things.ts';
import { atKeys, CHARACTERS, figureAt, picturesOver, shownAs, VIEW_FACING, type Doing, type Picking } from './poses.ts';
import { facingOf, gridOf, kindsIn, nearestFree, SEATING, workSeats, type Kinds, type OnFloor } from './room.ts';
import type { Present } from './room-scene.ts';
import { deskBefore } from './room-view.ts';

/**
 * The four of a room: where each is, what its body is doing and since when. From one of them come what the room's
 * order wants of it (`presentOf`), how it is seen at a moment (`stanceOf`) and the pictures that must be in memory
 * for it (`picturesFor`), all three from the same few facts, so that they cannot disagree. Nothing here draws.
 */
export type Member = {
  vendor: Vendor;
  /** The point of the floor it is at, how high, and the seat it is on. */
  x: number;
  y: number;
  z: number;
  seat: number | null;
  /** The way it faces. One that sits faces the way its seat does. */
  facing: Facing;
  doing: Doing;
  /** What the clock read, in milliseconds, when it began what it is doing. */
  since: number;
  turning: Stance['turning'];
  swing: number;
  landing: boolean;
  atTable: boolean;
  /** At its place at a discussion: what it is there, whether the person called it together, whether all have spoken, and whether it is over and they only stay on. */
  talk?: Pick<AtTalk, 'part' | 'ready' | 'now'> & { readonly meeting: boolean; readonly summing: boolean; readonly over: boolean };
  /** Walking faster or slower than it does: how fast, in tiles a second. */
  pace?: number;
  /** Out in its free time: what for, and what of it shows just now. */
  life?: Living;
};

/** One on a seat: in the middle of a tile of it (its first, unless told), at the seat's height, facing the way the seat faces. */
export function seatedOn(kinds: Kinds, seat: OnFloor, tile: readonly [number, number] = [seat.x, seat.y]): Pick<Member, 'x' | 'y' | 'z' | 'seat' | 'facing'> {
  const kind = kinds[seat.kind]!;
  return { x: tile[0] + 0.5, y: tile[1] + 0.5, z: kind.seat!, seat: seat.id, facing: `${facingOf(kind, seat.turned)!}${kind.away ? '-' : '+'}` };
}

const STILL = { turning: null, swing: 0, landing: false, atTable: false } as const;

/**
 * The four at their own places with nothing to do, since `since`. One for whom the room has no place stands on the
 * free tile nearest the middle of the room that no other of them stands on.
 */
export function atTheirPlaces(room: RoomTemplate, lead: Vendor, since: number): Member[] {
  const kinds = kindsIn(room);
  const seats = workSeats(room.pieces, lead);
  const standing: [number, number][] = [];
  const { columns, rows } = gridOf(room);
  return SEATING.map((vendor): Member => {
    const seat = seats[vendor];
    if (seat !== null) return { vendor, ...seatedOn(kinds, seat), doing: { is: 'seated', on: 'own', act: null, work: null }, since, ...STILL };
    const tile = nearestFree(kinds, room, columns / 2, rows / 2, (x, y) => standing.some(([tx, ty]) => tx === x && ty === y));
    standing.push(tile);
    return { vendor, x: tile[0] + 0.5, y: tile[1] + 0.5, z: 0, seat: null, facing: 'y+', doing: { is: 'standing', posed: false }, since, ...STILL };
  });
}

/**
 * One at its own place, showing what its work is at (null: nothing to do) since `since`. Its hands come out only
 * when it has sat down and a keyboard is in reach before its seat. One at work does nothing else in its seat: it is
 * awake. One with no place of its own, or not on it, is left as it is: what it feels then shows another way, not here.
 */
export function showing(room: RoomTemplate, member: Member, mood: Mood | null, since: number, settled: boolean = true): Member {
  if (member.doing.is !== 'seated' || member.doing.on !== 'own' || member.seat === null) return member;
  const kinds = kindsIn(room);
  const seat = room.pieces.find((piece): piece is OnFloor => piece.id === member.seat && 'x' in piece);
  const keys = seat !== undefined && deskBefore(kinds, room.pieces, seat)?.ok === true;
  return { ...member, since, doing: mood === null ? { ...member.doing, work: null } : { ...member.doing, act: null, work: { mood, settled, keys } } };
}

/** How many seconds it has been at what it is doing, by a clock that reads `now` milliseconds. */
export const secondsInto = (member: Member, now: number): number => Math.max(0, now - member.since) / 1000;

/** What the room's order wants to know of it. Its hands are out while it is at the keys, whatever the moment. */
export const presentOf = (member: Member): Present<Vendor> => ({
  who: member.vendor,
  x: member.x,
  y: member.y,
  z: member.z,
  seat: member.seat,
  held: member.doing.is === 'held',
  hands: atKeys(figureAt(member.vendor, member.doing, 0)),
});

/** The clock its body moves by when the clock reads `now`: seconds at what it is doing; for one walking, the strides it has taken at its own pace. */
export function bodyClock(member: Member, now: number): number {
  const seconds = secondsInto(member, now);
  const { speed, stride } = CHARACTERS[member.vendor].gait;
  return member.doing.is === 'walking' ? (seconds * (member.pace ?? speed)) / stride : seconds;
}

/** How it is seen when the clock reads `now`. */
export const stanceOf = (member: Member, now: number): Stance =>
  stanceAt(member.vendor, member.doing, bodyClock(member, now), { facing: member.facing, turning: member.turning, swing: member.swing, landing: member.landing, atTable: member.atTable });

/**
 * Every picture that must be in memory for it while it keeps doing what it does. One turning round on its feet is
 * seen the old way until it is half round and the new way after: both ways' pictures, until the turn is over.
 */
export function picturesFor(member: Member, has: (picture: string) => boolean, shows: Picking = shownAs): string[] {
  const sitting = member.doing.is === 'seated' || (member.doing.is === 'dizzy' && member.doing.on !== null);
  const ways = member.turning === null || sitting ? [member.facing] : [member.facing, member.turning.from];
  return [...new Set(ways.flatMap((facing) => picturesOver(member.vendor, member.doing, VIEW_FACING[facing], has, shows)))];
}
