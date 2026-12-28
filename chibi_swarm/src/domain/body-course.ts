import type { Vendor } from '../contracts/activity.ts';
import type { Member } from './cast.ts';
import type { Facing } from './figure-view.ts';
import type { Life, Shows } from './leisure-things.ts';
import { CHARACTERS, type Doing } from './poses.ts';
import type { TalkPlace } from './talk-places.ts';
import type { TalkPose } from './talk-play.ts';

/**
 * What a body does over time once it is on its own: it falls, lands, is dizzy for a moment if it was shaken, walks
 * back to its seat and sits; or walks to the front and waves, or to a place at a discussion; or goes and does something
 * in its free time. The sample steps such a body every frame; here it is a
 * course, a list of legs made once, from which the body at any moment is read. Ported from the sample's `step`
 * (`fall`, `land`, `walk`, the dizzy count), `turnTo`, `go`, `sitOn` and `raise`.
 */

/** A tile of the floor: its column and its row. */
export type Tile = readonly [number, number];

/** How far above where it comes down a body is let go, in points; how fast it falls faster, in points a second each second. */
export const DROP_HEIGHT = 44;
export const GRAVITY = 1500;
/** How long it is squashed after it comes down, how long it is dizzy after being shaken, how long a turn on its feet takes: seconds. */
export const LAND_SECONDS = 0.28;
export const DIZZY_SECONDS = 1.5;
export const TURN_SECONDS = 0.2;

/** One stretch of a course. */
export type Leg =
  /** Comes down from `DROP_HEIGHT` above where it is. `dizzy`: it was shaken. */
  | { readonly is: 'fall'; readonly dizzy: boolean }
  /** Squashed where it came down. */
  | { readonly is: 'land'; readonly dizzy: boolean }
  /** Dizzy where it is: on its seat when it sits, else on its feet. */
  | { readonly is: 'dizzy' }
  /** Stays as it is: sitting on the seat it is on, else standing. `seconds` may be `Infinity`. */
  | { readonly is: 'wait'; readonly seconds: number }
  /** Walks through these tiles, the last one last. Never empty. `pace`: how fast, in tiles a second, when it is not its own pace. */
  | { readonly is: 'walk'; readonly path: readonly Tile[]; readonly pace?: number }
  /** Sits down, in no time: from here on it is on this seat. `own`: its own place to work. */
  | { readonly is: 'sit'; readonly on: Pick<Member, 'x' | 'y' | 'z' | 'seat' | 'facing'>; readonly own: boolean }
  /**
   * Does something for so many seconds: on the seat it is on, else on its feet, turned to `facing` (null: as it is).
   * `act`: the pose, null for sitting or standing there. `atTable`: at a game table. `shows`: what is drawn with it.
   */
  | { readonly is: 'act'; readonly act: string | null; readonly facing: Facing | null; readonly seconds: number; readonly atTable?: boolean; readonly shows?: Shows }
  /** Turns to the viewer and waves until the course is replaced. Only ever the last leg. */
  | { readonly is: 'wave' }
  /** At its place at a discussion until the course is replaced. Only ever the last leg. What it does there is the play's to say (`talk-play.ts`). */
  | { readonly is: 'talk'; readonly on: TalkPlace };

/**
 * A course: the body it began from, its legs, the clock (milliseconds) at which it begins, and the clock at which each
 * leg ends: `Infinity` for one that does not end by itself. `life`: what it is out for, when it is out in its free time.
 */
export type Course = { readonly start: Member; readonly legs: readonly Leg[]; readonly begins: number; readonly ends: readonly number[]; readonly life?: Life };

/** Where a body is between two legs, and what of its past still shows in it. */
type Place = {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly seat: number | null;
  readonly facing: Facing;
  /** The seat it is on is its own place to work. */
  readonly own: boolean;
  /** The last time its facing changed on its feet (milliseconds), and the way it faced before. */
  readonly turn: { readonly from: Facing; readonly at: number } | null;
  /** When it came down after being shaken: its dizzy sway runs from then, as the sample's does. */
  readonly shaken: number | null;
};

/** A walk from one point to the middle of the next tile: where it goes, how many seconds into the walk it begins and how long it takes, the way it faces (null for one of no length). */
type Stretch = { readonly from: readonly [number, number]; readonly to: readonly [number, number]; readonly at: number; readonly seconds: number; readonly facing: Facing | null };

const STANDING: Doing = { is: 'standing', posed: false };
/** Waiting on its feet, it strikes its pose when this many seconds are left (the sample's `c.t < 2`). */
export const POSED_SECONDS = 2;

/** The way along the larger of the two axes, the y axis when they are equal, as the sample turns one that walks. */
const wayOf = (gx: number, gy: number): Facing => (Math.abs(gx) > Math.abs(gy) ? (gx > 0 ? 'x+' : 'x-') : gy > 0 ? 'y+' : 'y-');

/** The stretches of a walk from (x, y) through `path`, distance counted as the sample counts it: the two axes added. */
function stretchesOf(vendor: Vendor, x: number, y: number, { path, pace }: Extract<Leg, { is: 'walk' }>): Stretch[] {
  const speed = pace ?? CHARACTERS[vendor].gait.speed;
  let [from, at]: [readonly [number, number], number] = [[x, y], 0];
  return path.map(([tx, ty]): Stretch => {
    const to = [tx + 0.5, ty + 0.5] as const;
    const [gx, gy] = [to[0] - from[0], to[1] - from[1]];
    const distance = Math.abs(gx) + Math.abs(gy);
    const stretch = { from, to, at, seconds: distance / speed, facing: distance > 1e-6 ? wayOf(gx, gy) : null };
    [from, at] = [to, at + stretch.seconds];
    return stretch;
  });
}

/** Facing `facing` from the moment `at`: a turn from the way it faced, unless it already faced that way. */
const turnedTo = (place: Place, facing: Facing, at: number): Pick<Place, 'facing' | 'turn'> =>
  facing === place.facing ? { facing, turn: place.turn } : { facing, turn: { from: place.facing, at } };

/** Where a walk begun at `begin` from `place` has taken it `seconds` into it, which way it faces and its last turn. */
function walked(vendor: Vendor, place: Place, leg: Extract<Leg, { is: 'walk' }>, begin: number, seconds: number): Pick<Place, 'x' | 'y' | 'facing' | 'turn'> {
  let now: Pick<Place, 'x' | 'y' | 'facing' | 'turn'> = place;
  for (const stretch of stretchesOf(vendor, place.x, place.y, leg)) {
    if (stretch.at > seconds) break;
    const way = stretch.facing === null ? now : turnedTo({ ...place, ...now }, stretch.facing, begin + stretch.at * 1000);
    const share = stretch.seconds === 0 ? 1 : Math.min(1, (seconds - stretch.at) / stretch.seconds);
    now = { ...way, x: stretch.from[0] + (stretch.to[0] - stretch.from[0]) * share, y: stretch.from[1] + (stretch.to[1] - stretch.from[1]) * share };
  }
  return now;
}

/** How many seconds a leg takes, begun from `place`. */
function secondsOf(vendor: Vendor, place: Place, leg: Leg): number {
  switch (leg.is) {
    case 'fall':
      return Math.sqrt((2 * DROP_HEIGHT) / GRAVITY);
    case 'land':
      return LAND_SECONDS;
    case 'dizzy':
      return DIZZY_SECONDS;
    case 'wait':
    case 'act':
      return leg.seconds;
    case 'walk': {
      const last = stretchesOf(vendor, place.x, place.y, leg).at(-1)!;
      return last.at + last.seconds;
    }
    case 'sit':
      return 0;
    case 'wave':
    case 'talk':
      return Infinity;
  }
}

/** Where a leg begun at `begin` from `place` leaves the body. */
function placeAfter(vendor: Vendor, place: Place, leg: Leg, begin: number): Place {
  switch (leg.is) {
    case 'fall':
      return { ...place, seat: null, facing: 'y+', turn: null, shaken: null };
    case 'land':
      return { ...place, shaken: leg.dizzy ? begin : null };
    case 'sit':
      return { ...place, x: leg.on.x, y: leg.on.y, z: leg.on.z, seat: leg.on.seat, facing: leg.on.facing, own: leg.own, turn: null };
    case 'walk':
      return { ...place, ...walked(vendor, place, leg, begin, Infinity), z: 0, seat: null, shaken: null };
    case 'wave':
      return { ...place, ...turnedTo(place, 'y+', begin), z: 0, seat: null, shaken: null };
    case 'talk':
      return { ...place, ...turnedTo(place, leg.on.facing, begin), x: leg.on.x, y: leg.on.y, z: leg.on.z, seat: leg.on.seat, own: false, shaken: null };
    case 'act':
      return { ...place, ...(place.seat === null && leg.facing !== null && turnedTo(place, leg.facing, begin)), shaken: null };
    default:
      return { ...place, shaken: null };
  }
}

/** The place a body as `start` says is in at the clock `now`, a turn it is in the middle of included. */
function placeOf(start: Member, now: number): Place {
  const on = start.doing.is === 'seated' || start.doing.is === 'dizzy' ? start.doing.on : null;
  const turn = start.turning === null ? null : { from: start.turning.from, at: now - start.turning.done * TURN_SECONDS * 1000 };
  return { x: start.x, y: start.y, z: start.z, seat: start.seat, facing: start.facing, own: on === 'own', turn, shaken: null };
}

/** The clock at which leg `i` begins. */
const beginOf = (course: Course, i: number): number => (i === 0 ? course.begins : course.ends[i - 1]!);

/** The place at the beginning of each leg, and after the last. */
function placesOf(course: Course): Place[] {
  const places = [placeOf(course.start, course.begins)];
  course.legs.forEach((leg, i) => places.push(placeAfter(course.start.vendor, places[i]!, leg, beginOf(course, i))));
  return places;
}

/** How far round a turn on its feet is at the clock `clock`: null on a seat, or once the turn is over. */
function turningAt(turn: Place['turn'], seat: number | null, clock: number): Member['turning'] {
  if (turn === null || seat !== null) return null;
  const done = (clock - turn.at) / (TURN_SECONDS * 1000);
  return done >= 1 ? null : { from: turn.from, done: Math.max(0, done) };
}

/** The seat it sits on, as what it does says it: its own, another, or none. */
const sittingOn = (place: Place): 'own' | 'other' | null => (place.seat === null ? null : place.own ? 'own' : 'other');

/** What one does at a discussion in a pose of the play: on a seat as it is named, on its feet talking or standing. */
export function doingAtTalk(seat: number | null, pose: TalkPose): Doing {
  const speaks = pose === 'talk' || pose === 'sofasay' || pose === 'sofasay2';
  if (seat === null) return speaks ? { is: 'acting', act: 'talk', frame: 0 } : STANDING;
  return { is: 'seated', on: 'other', act: pose === 'talk' ? 'sofasay2' : pose === 'stand' ? 'sofahear' : pose, work: null };
}
/** Everything the play has one do, on a seat and on its feet: what is wanted in memory before it is at the talk. */
const PLAYED = { seated: ['sofahear', 'sofasay', 'sofasay2', 'sofareact'], standing: ['stand', 'talk'] } as const satisfies Record<string, readonly TalkPose[]>;

/** The body `seconds` into leg `leg`, begun at `begin` from `place`, its turning read at `clock`. */
function bodyIn(vendor: Vendor, place: Place, leg: Leg, begin: number, seconds: number, clock: number): Member {
  const body = (at: Place, doing: Doing, since: number, landing: boolean = false, pace?: number): Member => ({
    vendor,
    x: at.x,
    y: at.y,
    z: at.z,
    seat: at.seat,
    facing: at.facing,
    doing,
    since,
    turning: turningAt(at.turn, at.seat, clock),
    swing: 0,
    landing,
    atTable: false,
    ...(pace !== undefined && { pace }),
  });
  switch (leg.is) {
    case 'fall': {
      const z = Math.max(place.z, place.z + DROP_HEIGHT - (GRAVITY * seconds * seconds) / 2);
      return body({ ...placeAfter(vendor, place, leg, begin), z }, { is: 'falling', dizzy: leg.dizzy }, begin);
    }
    case 'land':
      return body(place, leg.dizzy ? { is: 'dizzy', on: null } : { is: 'standing', posed: true }, begin, true);
    case 'dizzy':
      return body(place, { is: 'dizzy', on: sittingOn(place) }, place.shaken ?? begin);
    case 'wait': {
      const on = sittingOn(place);
      return body(place, on !== null ? { is: 'seated', on, act: null, work: null } : leg.seconds - seconds < POSED_SECONDS ? { is: 'standing', posed: true } : STANDING, begin);
    }
    case 'walk':
      return body({ ...place, ...walked(vendor, place, leg, begin, seconds), z: 0, seat: null }, { is: 'walking' }, begin, false, leg.pace);
    case 'sit': {
      const sat = placeAfter(vendor, place, leg, begin);
      return body(sat, { is: 'seated', on: sittingOn(sat)!, act: null, work: null }, begin);
    }
    case 'act': {
      const at = placeAfter(vendor, place, leg, begin);
      const on = sittingOn(at);
      const doing: Doing = on !== null ? { is: 'seated', on, act: leg.act, work: null } : leg.act === null ? STANDING : { is: 'acting', act: leg.act, frame: 0 };
      return { ...body(at, doing, begin), atTable: leg.atTable === true };
    }
    case 'wave':
      return body(placeAfter(vendor, place, leg, begin), { is: 'acting', act: 'wave', frame: 0 }, begin);
    case 'talk':
      return body(placeAfter(vendor, place, leg, begin), doingAtTalk(leg.on.seat, 'stand'), begin);
  }
}

/** The course of `legs` begun at `now` by a body that is as `start` says; `life`: what it is out for in its free time. */
export function courseOf(start: Member, legs: readonly Leg[], now: number, life?: Life): Course {
  const ends: number[] = [];
  let place = placeOf(start, now);
  for (const leg of legs) {
    const begin = ends.at(-1) ?? now;
    ends.push(begin + secondsOf(start.vendor, place, leg) * 1000);
    place = placeAfter(start.vendor, place, leg, begin);
  }
  return { start, legs, begins: now, ends, ...(life && { life }) };
}

/** The same course with leg `i`, one that takes a set time, `ms` longer, and all that comes after it so much later. */
export function lengthened(course: Course, i: number, ms: number): Course {
  const legs = course.legs.map((leg, at): Leg => (at === i && (leg.is === 'act' || leg.is === 'wait') ? { ...leg, seconds: leg.seconds + ms / 1000 } : leg));
  return { ...course, legs, ends: course.ends.map((end, at) => (at < i ? end : end + ms)) };
}

/** A body on leg `i` of a course, with what it is out for in its free time, if it is. */
function living({ life, legs }: Course, i: number, body: Member): Member {
  if (life === undefined) return body;
  const leg = legs[i]!;
  return { ...body, life: { ...life, there: leg.is === 'act', shows: leg.is === 'act' ? (leg.shows ?? null) : null } };
}

/**
 * The body at `now`. Before the course began it is as at its beginning; after its last leg ended it stays as it
 * ended, standing where its last walk ended, `since` unchanged; only a turn on its feet still under way goes on to
 * its end, as the sample's does.
 */
export function memberAt(course: Course, now: number): Member {
  const { start, legs, ends } = course;
  if (legs.length === 0) return start;
  const places = placesOf(course);
  const at = Math.max(now, course.begins);
  const i = ends.findIndex((end) => at < end);
  if (i !== -1) {
    const begin = beginOf(course, i);
    return living(course, i, bodyIn(start.vendor, places[i]!, legs[i]!, begin, (at - begin) / 1000, at));
  }
  const last = legs.length - 1;
  const body = living(course, last, bodyIn(start.vendor, places[last]!, legs[last]!, beginOf(course, last), Infinity, now));
  return legs[last]!.is === 'walk' ? { ...body, doing: STANDING, since: ends[last]! } : body;
}

/** The next moment after `now` at which a leg ends, or null when none will. */
export function nextTurn(course: Course, now: number): number | null {
  return course.ends.find((end) => end > now && end !== Infinity) ?? null;
}

/** Whether its last leg has ended at `now` (never, when that leg does not end by itself). */
export function over(course: Course, now: number): boolean {
  return now >= (course.ends.at(-1) ?? course.begins);
}

/**
 * The body as it is at the beginning of each leg, and after the last: one of each, for whoever must have its pictures
 * ready before it gets there. A walk gives one more for every stretch on which it faces another way, a talk one for
 * everything done there.
 */
export function membersOver(course: Course): Member[] {
  const vendor = course.start.vendor;
  const places = placesOf(course);
  const members = course.legs.flatMap((leg, i) => {
    const [place, begin] = [places[i]!, beginOf(course, i)];
    const at = (seconds: number): Member => living(course, i, bodyIn(vendor, place, leg, begin, seconds, begin + seconds * 1000));
    if (leg.is === 'talk') return PLAYED[leg.on.seat === null ? 'standing' : 'seated'].map((pose) => ({ ...at(0), doing: doingAtTalk(leg.on.seat, pose) }));
    if (leg.is !== 'walk') return [at(0)];
    const bodies = [at(0)];
    let facing = at(0).facing;
    for (const stretch of stretchesOf(vendor, place.x, place.y, leg)) {
      if (stretch.facing === null || stretch.facing === facing) continue;
      bodies.push(at(stretch.at));
      facing = stretch.facing;
    }
    return bodies;
  });
  const last = course.ends.at(-1) ?? course.begins;
  return last === Infinity ? members : [...members, memberAt(course, last)];
}

/** The place at a discussion a course goes to or is at, and from when on it is there; null for any other course. */
export function talkOf(course: Course): { readonly on: TalkPlace; readonly at: number } | null {
  const last = course.legs.at(-1);
  return last?.is === 'talk' ? { on: last.on, at: beginOf(course, course.legs.length - 1) } : null;
}

/** The tile it is on when the course is over: where its last walk, its last seat or its place at a talk takes it, else where it began. */
export function goalOf(course: Course): Tile {
  const last = course.legs.findLast((leg) => leg.is === 'walk' || leg.is === 'sit' || leg.is === 'talk');
  if (last?.is === 'walk') return last.path.at(-1)!;
  const at = last === undefined ? course.start : last.on;
  return [Math.floor(at.x), Math.floor(at.y)];
}

/** The tiles a body on leg `at` of a course is on or will yet stop at: others keep off all of them. */
export function stopsOf(course: Course, at: number, member: Member): Tile[] {
  const here: Tile[] = course.legs[at]?.is === 'walk' ? [] : [[Math.floor(member.x), Math.floor(member.y)]];
  const ahead = course.legs.slice(at).flatMap((leg): Tile[] => (leg.is === 'walk' ? [leg.path.at(-1)!] : leg.is === 'sit' || leg.is === 'talk' ? [[Math.floor(leg.on.x), Math.floor(leg.on.y)]] : []));
  return [...here, ...ahead];
}
