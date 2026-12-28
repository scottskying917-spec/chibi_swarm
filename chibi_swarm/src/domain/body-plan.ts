import type { Vendor } from '../contracts/activity.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { courseOf, goalOf, memberAt, nextTurn, over, stopsOf, talkOf, type Course, type Leg, type Tile } from './body-course.ts';
import { seatedOn, type Member } from './cast.ts';
import { blockedIn, callSpot, dropSpot, findPath, findPathPast, openFloor, tileOf } from './floor-path.ts';
import { RUNS_AT } from './leisure-things.ts';
import type { DeskView } from './office.ts';
import { CHARACTERS } from './poses.ts';
import { kindsIn, nearestFree, workSeats, type OnFloor } from './room.ts';
import { samePlace, type TalkPlace } from './talk-places.ts';

/**
 * Where a body that is away from its place goes next. One let go by the person comes down, stays where it landed for
 * a moment, and then walks back to its place and sits; one that has something done to show walks to the front of the
 * room and waves until it is answered. (A question part-way, and an allowance that ran out, are told from the seat:
 * that is no course.) One called to a discussion goes to its place there before anything else, and stays until it is
 * over. Each is a course (`body-course.ts`) made here from what the room and the desks say at
 * that moment, and made again when that changes. What one does in its free time is planned in `leisure.ts`; here such a
 * course is only broken off, for the person and for a discussion. Ported from the approved sample's `decide`, `raise` and `goHome`.
 */

/** One of the four on a course of its own: the course, the leg it is on, and the body as that leg begins. */
export type Body = { readonly course: Course; readonly leg: number; readonly member: Member };
export type Bodies = Readonly<Partial<Record<Vendor, Body>>>;
/** Those of the four who are called to a discussion, and the place of each there. */
export type Called = Readonly<Partial<Record<Vendor, TalkPlace>>>;

/**
 * How long it stays where it came down before it moves on, in seconds: on the floor, on a seat that is not its own,
 * each shorter when work or the person waits for it; and how long it stands before it looks again for a way home
 * that was not there.
 */
export const WAITS = { landed: 3, landedBusy: 0.5, guest: 7, guestBusy: 0.4, noWay: 4 } as const;

/** Whether a desk shows that its character wants the person and has no work to show before that. */
export const calling = (view: DeskView | undefined): boolean => view !== undefined && view.mood === null && view.call !== null;

/** Whether a desk sends its character to the front to wave at a result. */
export const fetches = (view: DeskView | undefined): boolean => calling(view) && view!.call === 'done';

const sameTile = (a: Tile, b: Tile): boolean => a[0] === b[0] && a[1] === b[1];

/** The leg a course is on at `now`: the first that has not ended, else the last. */
function legAt(course: Course, now: number): number {
  const at = course.ends.findIndex((end) => now < end);
  return at < 0 ? course.legs.length - 1 : at;
}

/** The body of a course as `now` finds it; `before` is used again while it is on the same leg of the same course. */
function bodyOf(course: Course, now: number, before?: Body): Body {
  const leg = legAt(course, now);
  if (before !== undefined && before.course === course && before.leg === leg) return before;
  return { course, leg, member: memberAt(course, leg === 0 ? course.begins : course.ends[leg - 1]!) };
}

/** The tile one of them is on or on its way to: none for one in the person's hand. */
export function standsAt(one: Member, bodies: Bodies): Tile | null {
  if (one.doing.is === 'held') return null;
  const body = bodies[one.vendor];
  return body === undefined ? tileOf(one.x, one.y) : goalOf(body.course);
}

/** The tiles these of the four are on or will yet stop at: none for one in the person's hand. */
export function keptBy(ones: readonly Member[], bodies: Bodies): Tile[] {
  return ones.flatMap((one) => {
    if (one.doing.is === 'held') return [];
    const body = bodies[one.vendor];
    return body === undefined ? [tileOf(one.x, one.y)] : [...stopsOf(body.course, body.leg, body.member), goalOf(body.course)];
  });
}

/** The tiles the others are on or will yet stop at: `vendor` keeps off them. */
function takenBy(cast: readonly Member[], bodies: Bodies, vendor: Vendor): (x: number, y: number) => boolean {
  const tiles = keptBy(cast.filter((one) => one.vendor !== vendor), bodies);
  return (x, y) => tiles.some((tile) => tile[0] === x && tile[1] === y);
}

/** What a course is out for: to wave the person over, to be at a discussion, to sit down at its own place, or none of these. */
function aimOf(course: Course): 'wave' | 'talk' | 'home' | 'idle' {
  const last = course.legs[course.legs.length - 1];
  return last?.is === 'wave' || last?.is === 'talk' ? last.is : last?.is === 'sit' && last.own ? 'home' : 'idle';
}

/**
 * The course `member` sets out on at `now`. Called to a discussion (`to`), it walks to its place there; with no way there
 * it stays where it is a while and then looks again. Sent by its desk to fetch the person (`wanted`), it walks to the front and
 * waves, and waves where it is when there is no way there. Otherwise it walks to its own place and sits; with no way there,
 * or with another sitting in its place (the person put it there), it stands a while and then looks again; with no
 * place of its own it waits on its feet, on a free tile (`outOfTheWay`) that is none of `kept`. Kept out of its place while it sits in a seat itself, it first gets up and
 * stands aside, on none of `kept` if it can: two put in each other's places would else wait for each other for ever (the sample's `sitOn`).
 * So it does with no way to its place while it sits in another's.
 */
function planned(room: RoomTemplate, lead: Vendor, cast: readonly Member[], bodies: Bodies, member: Member, wanted: boolean, now: number, to: TalkPlace | null = null, kept: readonly Tile[] = []): Course {
  const kinds = kindsIn(room);
  const at = tileOf(member.x, member.y);
  const again: Leg = { is: 'wait', seconds: WAITS.noWay };
  if (to !== null) {
    const path = findPath(kinds, room, at, tileOf(to.x, to.y));
    const there: Leg = { is: 'talk', on: to };
    return courseOf(member, path === null ? [again] : path.length === 0 ? [there] : [{ is: 'walk', path }, there], now);
  }
  if (wanted) {
    const spot = callSpot(room, takenBy(cast, bodies, member.vendor));
    const path = findPath(kinds, room, at, spot);
    return courseOf(member, path === null || path.length === 0 ? [{ is: 'wave' }] : [{ is: 'walk', path }, { is: 'wave' }], now);
  }
  const seats = workSeats(room.pieces, lead);
  const seat = seats[member.vendor];
  const taken = takenBy(cast, bodies, member.vendor);
  const clear = (): Leg[] => outOfTheWay(room, member, (x, y) => taken(x, y) || kept.some((tile) => tile[0] === x && tile[1] === y));
  if (seat === null) return courseOf(member, [...clear(), { is: 'wait', seconds: Infinity }], now);
  const aside = (): Course => {
    if (member.doing.is !== 'seated') return courseOf(member, [again], now);
    const way = clear();
    return courseOf(member, [...(way.length > 0 ? way : outOfTheWay(room, member, taken)), again], now);
  };
  if (taken(seat.x, seat.y)) return aside();
  const path = findPath(kinds, room, at, [seat.x, seat.y]);
  if (path === null) return Object.values(seats).some((one) => one !== null && one.id === member.seat) ? aside() : courseOf(member, [again], now);
  const sit: Leg = { is: 'sit', on: seatedOn(kinds, seat), own: true };
  return courseOf(member, path.length === 0 ? [sit] : [{ is: 'walk', path }, sit], now);
}

/**
 * The way of one with no place of its own to the free tile nearest to it: whatever seat it is on belongs to another, or
 * is wanted by one. None when it stands on such a tile already, or there is no way to one: then it stays where it is.
 */
function outOfTheWay(room: RoomTemplate, member: Member, taken: (x: number, y: number) => boolean): Leg[] {
  const kinds = kindsIn(room);
  const open = openFloor(kinds, room);
  // The nearest may be shut in by furniture: then the nearest of the open floor.
  for (const not of [taken, (x: number, y: number) => taken(x, y) || !open(x, y)]) {
    const tile = nearestFree(kinds, room, member.x, member.y, not);
    const path = findPath(kinds, room, tileOf(member.x, member.y), tile);
    if (path === null) continue;
    // Turned round on its way it may be on that tile, but not yet in the middle of it.
    if (path.length === 0) return member.x === tile[0] + 0.5 && member.y === tile[1] + 0.5 ? [] : [{ is: 'walk', path: [tile] }];
    return [{ is: 'walk', path }];
  }
  return [];
}

/** The course that takes `member` from where it is at `now` to its own place, to sit down there. `kept`: where others are about to stand; with no place of its own it does not wait there. */
export const homeward = (room: RoomTemplate, lead: Vendor, cast: readonly Member[], bodies: Bodies, member: Member, now: number, kept: readonly Tile[] = []): Course => planned(room, lead, cast, bodies, member, false, now, null, kept);

/**
 * The course of one let go at `now` over the point `above` of the floor, held until then as `held` says: it comes
 * down on the seat under the point when nobody sits there, else on the floor (the nearest free tile); shaken, it is
 * dizzy a moment; then it stays a while, shorter when it is `busy` (work or the person waits), unless it came down
 * on its own place.
 */
export function letGoCourse(room: RoomTemplate, lead: Vendor, cast: readonly Member[], bodies: Bodies, held: Member, above: readonly [number, number], busy: boolean, now: number): Course {
  const kinds = kindsIn(room);
  const { tile, seat } = landingOf(room, cast, bodies, held.vendor, above);
  const dizzy = held.doing.is === 'held' && held.doing.dizzy;
  const own = seat !== null && workSeats(room.pieces, lead)[held.vendor]?.id === seat.id;
  const start: Member = { ...held, x: tile[0] + 0.5, y: tile[1] + 0.5, z: seat === null ? 0 : kinds[seat.kind]!.seat!, seat: null, facing: 'y+', doing: { is: 'falling', dizzy }, since: now, turning: null, swing: 0, landing: false };
  const legs: Leg[] = [
    { is: 'fall', dizzy },
    { is: 'land', dizzy },
  ];
  if (seat !== null) legs.push({ is: 'sit', on: seatedOn(kinds, seat, tile), own });
  if (dizzy) legs.push({ is: 'dizzy' });
  if (!own) legs.push({ is: 'wait', seconds: seat === null ? (busy ? WAITS.landedBusy : WAITS.landed) : busy ? WAITS.guestBusy : WAITS.guest });
  return courseOf(start, legs, now);
}

/**
 * Where `vendor`, let go over the point `above` of the floor, would come down: the tile, and the seat there when it
 * would sit. A seat another sits on, and a tile another is on or on its way to, are not free.
 */
export function landingOf(room: RoomTemplate, cast: readonly Member[], bodies: Bodies, vendor: Vendor, above: readonly [number, number]): { tile: Tile; seat: OnFloor | null } {
  const others = cast.filter((one) => one.vendor !== vendor);
  const taken = takenBy(cast, bodies, vendor);
  const free = (seat: OnFloor, tile: Tile): boolean => !taken(tile[0], tile[1]) && !others.some((one) => one.seat === seat.id && sameTile(tileOf(one.x, one.y), tile));
  return dropSpot(kindsIn(room), room, above[0], above[1], taken, free);
}

/** The body of a course begun at `now`. */
export const begunAt = (course: Course, now: number): Body => bodyOf(course, now);

/** Whether a body on a course can be sent somewhere else at this moment: not while it falls, lands or is dizzy. */
const free = (member: Member): boolean => member.doing.is !== 'falling' && member.doing.is !== 'dizzy' && !member.landing;

/**
 * The four and their courses carried to `now`, given what each desk shows then. One whose course is over and who
 * sits at its own place (as `lead` has it now) is on no course any more. One whose course is over elsewhere sets out
 * again. One on its way is turned round when its desk begins or stops sending it to the front, and one that waits
 * where it landed with nothing to do sets out at once when work or a call comes. One who is `called` to a discussion sets
 * out for it as soon as it is on its feet, whatever its desk shows, and one no longer called goes on from there. A short wait (one with work let go,
 * or one with no way home) is waited to its end whatever the desk shows: it is short because of the work. A body on the same leg of the same course is the
 * same object as before. One out in its free time goes on, until the person or a discussion wants it. One for whom `still` holds (its play is paused) is not sent to fetch the person. A course
 * that was over before `now` is followed from the moment it was over, not from now: where a body is does not depend
 * on how often the day was looked at.
 */
export function bodiesAt(
  room: RoomTemplate,
  lead: Vendor,
  cast: readonly Member[],
  bodies: Bodies,
  views: Readonly<Partial<Record<Vendor, DeskView>>>,
  now: number,
  still: (vendor: Vendor) => boolean = () => false,
  called: Called = {},
): { cast: readonly Member[]; bodies: Bodies } {
  let [nextCast, nextBodies] = [cast, bodies];
  const seats = workSeats(room.pieces, lead);
  for (const { vendor } of cast) {
    const before = nextBodies[vendor];
    if (before === undefined) continue;
    const view = views[vendor];
    const wanted = !still(vendor) && fetches(view);
    const busy = view !== undefined && (view.mood !== null || (calling(view) && !still(vendor)));
    const to = called[vendor] ?? null;
    let { course } = before;
    let seatedAtOwn: Member | null = null;
    // Set out again at most a few times in one moment: a course may be over the moment it begins (it is where it wanted to be).
    for (let round = 0; round < 3; round++) {
      const live = memberAt(course, now);
      let from = now;
      if (course.life !== undefined) {
        // What it is out for is over when `leisure.ts` says so.
        if (to === null && !wanted) break;
      } else if (over(course, now)) {
        from = Math.min(now, course.ends[course.ends.length - 1] ?? course.begins);
        if (live.doing.is === 'seated' && live.doing.on === 'own' && live.seat === seats[vendor]?.id) {
          seatedAtOwn = live;
          break;
        }
      } else {
        const [aim, last] = [aimOf(course), course.legs[course.legs.length - 1]];
        const waits = aim === 'idle' && last?.is === 'wait' && Number.isFinite(last.seconds);
        const atEase = waits && (last.seconds === WAITS.landed || last.seconds === WAITS.guest);
        const talk = talkOf(course);
        const elsewhere = to !== null ? talk === null || !samePlace(talk.on, to) : talk !== null;
        // One that found no way to the talk looks again when its wait is over, not every time it is looked at.
        const lost = to !== null && waits && last.seconds === WAITS.noWay;
        const turn = free(live) && !lost && (elsewhere || (to === null && (waits ? atEase && busy : wanted !== (aim === 'wave'))));
        if (!turn) break;
      }
      course = planned(room, lead, nextCast, nextBodies, live, wanted, from, to);
    }
    if (seatedAtOwn !== null) {
      const { [vendor]: _, ...rest } = nextBodies;
      nextBodies = rest;
      nextCast = nextCast.map((one) => (one.vendor === vendor ? seatedAtOwn : one));
      continue;
    }
    const body = bodyOf(course, now, before);
    if (body === before) continue;
    nextBodies = { ...nextBodies, [vendor]: body };
    nextCast = nextCast.map((one) => (one.vendor === vendor ? body.member : one));
  }
  return { cast: nextCast, bodies: nextBodies };
}

/**
 * Those of the four who sit at their own places, or stand for want of one, and whose desks send them to the front set
 * out at `now` to fetch the person, each to a spot of its own. `still` says who is left as it is. Those `called` to a discussion get up for that
 * instead, asleep or not, and one with no place of its own goes too; one with no way there stays where it is.
 */
export function calledOut(room: RoomTemplate, lead: Vendor, cast: readonly Member[], bodies: Bodies, views: Readonly<Partial<Record<Vendor, DeskView>>>, now: number, still: (vendor: Vendor) => boolean, called: Called = {}): { cast: readonly Member[]; bodies: Bodies } {
  let [nextCast, nextBodies] = [cast, bodies];
  for (const member of cast) {
    const { vendor } = member;
    const to = called[vendor] ?? null;
    const atPlace = member.doing.is === 'standing' || (member.doing.is === 'seated' && member.doing.on === 'own');
    if (nextBodies[vendor] !== undefined || member.doing.is === 'held' || (to === null && (!atPlace || !fetches(views[vendor]) || still(vendor)))) continue;
    const course = planned(room, lead, nextCast, nextBodies, member, true, now, to);
    if (to !== null && talkOf(course) === null) continue;
    const body = begunAt(course, now);
    nextBodies = { ...nextBodies, [vendor]: body };
    nextCast = nextCast.map((one) => (one.vendor === vendor ? body.member : one));
  }
  return { cast: nextCast, bodies: nextBodies };
}

/**
 * Those of the four whose place is not where it was, now that `lead` leads, set out for the new one at `now`: one
 * sitting at its old place gets up, one on its way to it turns to the new one, and one that waited for want of a place
 * goes to the one it has now. One in the hand, coming down, out
 * at the front for the person or waiting where it landed goes on as it is, and to the new place when it next sets
 * out. They get up together, so that one goes straight to a place another is leaving, and they go past each other, not
 * through (`pastOthers`). Kept out of its new place by one who stays there, it stands aside a while first (`planned`).
 */
export function newPlaces(room: RoomTemplate, lead: Vendor, cast: readonly Member[], bodies: Bodies, now: number, kept: readonly Tile[] = []): { cast: readonly Member[]; bodies: Bodies } {
  const seats = workSeats(room.pieces, lead);
  const goers = cast.flatMap((member): Member[] => {
    const { vendor } = member;
    const body = bodies[vendor];
    const live = body === undefined ? member : memberAt(body.course, now);
    const last = body?.course.legs.at(-1);
    const seat = seats[vendor]?.id ?? null;
    // On no course: sitting at what was its place, or standing for want of one when there is one now.
    const resting = member.doing.is === 'seated' ? member.doing.on === 'own' && member.seat !== seat : member.doing.is === 'standing' && seat !== null;
    // Only one with no place waits without end.
    const placeless = last?.is === 'wait' && last.seconds === Infinity;
    const goes = body === undefined ? resting : free(live) && (body.course.life !== undefined || (last?.is === 'sit' && last.on.seat !== seat) || (placeless && seat !== null));
    return goes ? [live] : [];
  });
  if (goers.length === 0) return { cast, bodies };
  // Those on their feet first: one that sits can wait until they are by.
  const settled = ({ doing }: Member): number => (doing.is === 'walking' ? 0 : doing.is === 'seated' ? 2 : 1);
  goers.sort((a, b) => settled(a) - settled(b));
  // Who gets away: not one whose new place is kept by one who stays or is on its way there, or that has no way there.
  const kinds = kindsIn(room);
  const isGoing = ({ vendor }: Member): boolean => goers.some((one) => one.vendor === vendor);
  const staying = cast.flatMap((one): readonly Tile[] => (isGoing(one) ? [] : [standsAt(one, bodies)].filter((tile) => tile !== null)));
  const isStaying = (x: number, y: number): boolean => staying.some((tile) => tile[0] === x && tile[1] === y);
  const getsAway = ({ vendor, x, y }: Member): boolean => {
    const seat = seats[vendor];
    return seat !== null && !isStaying(seat.x, seat.y) && findPath(kinds, room, tileOf(x, y), [seat.x, seat.y]) !== null;
  };
  // One of them that is kept out gets up all the same and stands aside: it keeps nobody from its old place, unless there is nowhere to stand.
  for (let before = -1; before < staying.length; ) {
    before = staying.length;
    for (const one of goers) if (one.doing.is === 'seated' && !isStaying(...tileOf(one.x, one.y)) && !getsAway(one) && outOfTheWay(room, one, isStaying).length === 0) staying.push(tileOf(one.x, one.y));
  }
  const leaving = goers.filter(getsAway);

  // Where any of them was on its way to is nothing any more: until each sets out it is where it is now.
  let nextCast = cast.map((one) => goers.find(({ vendor }) => vendor === one.vendor) ?? one);
  let nextBodies: Bodies = Object.fromEntries(Object.entries(bodies).filter(([vendor]) => !goers.some((one) => one.vendor === vendor)));
  // Those who are on their way already and go on.
  const out = cast.flatMap((one): Course[] => {
    const body = bodies[one.vendor];
    if (isGoing(one) || (body !== undefined && over(body.course, now))) return [];
    // One that stands about for want of a place is gone round too.
    return body !== undefined ? [body.course] : one.doing.is === 'standing' ? [courseOf(one, [{ is: 'wait', seconds: Infinity }], now)] : [];
  });
  for (const live of goers) {
    const { vendor } = live;
    // The place of one who gets away is its own by the time it is there.
    const course = pastOthers(room, planned(room, lead, leaving.includes(live) ? [live] : nextCast, nextBodies, live, false, now, null, [...kept, ...waysOf(out, now)]), out);
    out.push(course);
    const next = begunAt(course, now);
    nextBodies = { ...nextBodies, [vendor]: next };
    nextCast = nextCast.map((one) => (one.vendor === vendor ? next.member : one));
  }
  return { cast: nextCast, bodies: nextBodies };
}

/** So near two who walk at one time may come: tiles. */
const PAST = 0.9;
/** So many more tiles one goes to keep from another, and so many ways are tried. */
const ROUND = { longer: 6, tries: 24 } as const;
/** Where the only way is a narrow one they are not to meet in it: one walks so many times as fast as it does otherwise, or, not on its way yet, sets out so many seconds later. */
const GOES = [[1, 0], [1.15, 0], [0.87, 0], [1.3, 0], [0.77, 0], [1, 0.7], [1, 1.4], [1, 2.1], [1, 2.8]] as const;
/** So many seconds one stands aside by a narrow way to let another by, the shortest that will do. */
const ASIDE = [0.4, 0.8, 1.2, 1.6, 2, 2.4, 2.8, 3.2, 3.6, 4] as const;
/** Where they are is looked at every so many milliseconds. */
const LOOKS = 40;

const FASTEST = Math.max(...Object.values(CHARACTERS).map(({ gait }) => gait.speed)) * Math.max(...GOES.map(([times]) => times));
/** Two come nearer to each other by so much at the most from one look to the next, one of them running: tiles. */
const NEARER = ((FASTEST + Math.max(FASTEST, RUNS_AT)) * LOOKS) / 1000;
/** Where no way keeps from the others, another one is taken for no less than this much more room between them. */
const WORTH = 0.1;

/** The tiles these walk over from `now` on: nobody is to wait there. */
const waysOf = (out: readonly Course[], now: number): Tile[] => out.flatMap(({ legs, ends }) => legs.flatMap((leg, i) => (leg.is === 'walk' && ends[i]! > now ? leg.path : [])));

/** Where a course has its body at each look from `now` on, looked for once. */
function trackOf(course: Course, now: number): (look: number) => readonly [number, number] {
  const track = new Map<number, readonly [number, number]>();
  return (look) => {
    let at = track.get(look);
    if (at === undefined) {
      const { x, y } = memberAt(course, now + look * LOOKS);
      track.set(look, (at = [x, y]));
    }
    return at;
  };
}

/** A course that begins with a walk, by a way that keeps from those already `out`: the first that does, or the one that keeps farthest from them. */
function pastOthers(room: RoomTemplate, course: Course, out: readonly Course[]): Course {
  const [walk, ...then] = course.legs;
  if (walk?.is !== 'walk' || out.length === 0) return course;
  const kinds = kindsIn(room);
  const [from, to] = [tileOf(course.start.x, course.start.y), walk.path.at(-1)!];
  const others = out.map((other) => trackOf(other, course.begins));
  let best = { course, apart: -1 };
  /** Takes the course when it keeps farther from the others than the best so far. Where it does not: the tile it is on as it comes too near. */
  const met = (next: Course): Tile | null => {
    const looks = Math.ceil(((next.ends[next.legs.findLastIndex((leg) => leg.is === 'walk')] ?? next.begins) - next.begins) / LOOKS);
    const me = trackOf(next, next.begins);
    let [apart, at]: [number, Tile | null] = [Infinity, null];
    for (let look = 0, near = Infinity; look < looks; look += Math.max(1, Math.floor((near - PAST) / NEARER)), near = Infinity) {
      const [x, y] = me(look);
      for (const other of others) {
        const [ox, oy] = other(look);
        const far = Math.hypot(x - ox, y - oy);
        near = Math.min(near, far);
        if (far < apart) [apart, at] = [far, tileOf(x, y)];
      }
      if (apart < PAST && apart <= best.apart + WORTH) return at;
    }
    best = { course: next, apart };
    return apart < PAST ? at : null;
  };
  const by = (legs: readonly Leg[]): Course => courseOf(course.start, [...legs, ...then], course.begins);

  for (const [times, sits] of GOES) {
    if (sits > 0 && course.start.doing.is === 'walking') break;
    const shut: Tile[] = [];
    for (let [path, tries]: [readonly Tile[] | null, number] = [walk.path, 0]; path !== null && path.length <= walk.path.length + ROUND.longer && tries <= ROUND.tries; tries++) {
      const goes: Leg = { is: 'walk', path, ...(times !== 1 && { pace: CHARACTERS[course.start.vendor].gait.speed * times }) };
      const at = met(times === 1 && sits === 0 && tries === 0 ? course : by(sits === 0 ? [goes] : [{ is: 'wait', seconds: sits }, goes]));
      if (at === null) return best.course;
      if (sameTile(at, from) || sameTile(at, to)) break;
      shut.push(at);
      path = findPathPast(kinds, room, from, to, (x, y) => shut.some((tile) => sameTile(tile, [x, y])));
    }
  }

  const blocked = blockedIn(kinds, room);
  // Straight to the next tile there is no way past them: it goes round by the floor beside the two.
  if (walk.path.length === 1) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      const beside: Tile = [from[0] + dx, from[1] + dy];
      if (sameTile(beside, to) || blocked(...beside)) continue;
      const [out, on] = [findPathPast(kinds, room, from, beside, (x, y) => sameTile(to, [x, y])), findPathPast(kinds, room, beside, to, (x, y) => sameTile(from, [x, y]))];
      if (out === null || on === null || out.length + on.length > 1 + ROUND.longer) continue;
      if (met(by([{ is: 'walk', path: [...out, ...on] }])) === null) return best.course;
    }
  }

  // No way past them: it stands aside by the way until they are by.
  let most = walk.path.length - 2;
  for (const seconds of ASIDE) {
    for (let i = 0; i <= most; i++) {
      const [x, y] = walk.path[i]!;
      for (const aside of [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]] as const) {
        if (blocked(...aside) || walk.path.some((tile) => sameTile(tile, aside))) continue;
        const [there, on] = [[...walk.path.slice(0, i + 1), aside], [[x, y] as Tile, ...walk.path.slice(i + 1)]];
        const at = met(by([{ is: 'walk', path: there }, { is: 'wait', seconds }, { is: 'walk', path: on }]));
        if (at === null) return best.course;
        // Too near one before it is there: so it is wherever else it goes aside after that, for however long.
        const near = walk.path.findIndex((tile) => sameTile(tile, at));
        if (near >= 0 && near < i) most = near;
      }
    }
  }
  return best.course;
}

/** The next moment after `now` at which one of the courses has come to a new leg, or null when none will: a whole millisecond, as the room's clock reads. */
export function nextLeg(bodies: Bodies, now: number): number | null {
  const times = Object.values(bodies).flatMap((body) => nextTurn(body.course, now) ?? []);
  return times.length === 0 ? null : Math.ceil(Math.min(...times));
}
