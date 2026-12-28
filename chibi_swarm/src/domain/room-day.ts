import { VENDORS, type ActivityEvent, type Vendor } from '../contracts/activity.ts';
import type { RoomTalk } from '../contracts/app-api.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { courseOf, doingAtTalk, memberAt, talkOf } from './body-course.ts';
import { begunAt, bodiesAt, calledOut, calling, landingOf, letGoCourse, newPlaces, nextLeg, standsAt, type Bodies, type Called } from './body-plan.ts';
import { atTheirPlaces, type Member } from './cast.ts';
import { begin, direct, NAP_AFTER, nextNap, type Directed, type Naps } from './director.ts';
import { tileOf, type Tile } from './floor-path.ts';
import { allHome, asked, begunAgain, freshLeisure, leisureAt, nextLeisure, restsAt, stopped, type Leisure, type Refusal, type State, type World } from './leisure.ts';
import { tilesUnder } from './leisure-places.ts';
import type { Alone, Together } from './leisure-things.ts';
import { addEvent, deskView, emptyTimeline, nextDue, NO_PROJECT, officeAt, type Desk, type DeskView, type Timeline } from './office.ts';
import { kindsIn, onFloor } from './room.ts';
import { rectOf } from './room-view.ts';
import { gathered, talkPlaces, upAt, type Gathering } from './talk-places.ts';
import { playAt } from './talk-play.ts';
import { CLEAR, helperSteps, type Step } from './tryout.ts';
import { carryTo, emptyTryout, goOn, happen, nextDue as nextStep, pausePlay, startPlay, stepOn, whereIs, type Tryout } from './tryout-play.ts';

/**
 * Everything the room shows that comes from work, as one value: the try-out's plays, the events they made (in a
 * timeline of the try-out's own, so that a made-up piece of work never stands in for a real one), and what the four
 * do. It is carried from moment to moment: the steps that came due become events, the office is looked at as of that
 * moment, and the four are directed by what their desks show then. Every change the person makes is one of the
 * functions here; each first carries the day to the moment it is made at. A day is only ever carried forward.
 *
 * One of the four may be away from its place: in the person's hand, or on a course of its own (`bodies`): coming
 * down where it was let go, walking home, or out at the front waving for the person. Its desk goes on showing its work
 * all the while; the one who leads (`lead`) says whose place is whose.
 *
 * What the desks show can also come from outside: the real work of a project, as the main process tells it (`live`).
 * While it is there it is what the desks show, and the try-out's own goes on unseen. It also tells of a discussion under
 * way: those who come to it (`gathering`) are at the sofa until it is over, whatever their desks show.
 *
 * Whoever has nothing of all that to do is free, and has a life of its own (`leisure`): it goes for a drink, reads,
 * plays, dozes, talks or fights with another. Any of the above breaks that off. With no seed to take chance from,
 * nobody goes anywhere by itself: they sit, and after a while fall asleep.
 */
export type Day = { readonly tryout: Tryout; readonly timeline: Timeline; readonly directed: Directed; readonly bodies: Bodies; readonly lead: Vendor; readonly live: LiveDesks | null; readonly gathering: Gathering | null; readonly leisure: Leisure };
/** One helper as the room tells it from the others for as long as it is there, and what it is to do, where that was said. */
export type CrewMember = { readonly id: string; readonly does: string | null };
/** What the four desks of a project show, how many helpers are at each (`crew`: the first of them one by one), as of the moment `at`, who leads, and the discussion under way there, if there is one. */
export type LiveDesks = { readonly views: Readonly<Record<Vendor, DeskView>>; readonly helpers: Readonly<Record<Vendor, number>>; readonly crew?: Readonly<Record<Vendor, readonly CrewMember[]>>; readonly lead: Vendor; readonly at: number; readonly talk: RoomTalk | null };

/** A day's beginning: nothing played, nothing heard, the four at their places with nothing to do. `seed`: what their free time takes its chance from, or null for none of it. */
export function beginDay(room: RoomTemplate, lead: Vendor, now: number, seed: number | null = null): Day {
  const day: Day = { tryout: emptyTryout(), timeline: emptyTimeline(), directed: begin(room, lead, now), bodies: {}, lead, live: null, gathering: null, leisure: freshLeisure(seed) };
  return seed === null ? day : dayAt(room, day, now);
}

const NO_DESK: Desk = { works: [], helpers: [], foretold: [] };

/** What the desk of each of the four shows at `now`. One with no desk yet shows what an empty desk does. */
export function viewsAt(day: Day, now: number): Readonly<Record<Vendor, DeskView>> {
  if (day.live !== null) {
    const { views, at } = day.live;
    const later = Math.max(0, now - at);
    return Object.fromEntries(VENDORS.map((vendor) => [vendor, views[vendor].mood === null ? views[vendor] : { ...views[vendor], moodFor: views[vendor].moodFor + later }])) as Record<Vendor, DeskView>;
  }
  const desks = officeAt(day.timeline.office, now).rooms[NO_PROJECT]?.desks ?? {};
  return Object.fromEntries(VENDORS.map((vendor) => [vendor, deskView(desks[vendor] ?? NO_DESK)])) as Record<Vendor, DeskView>;
}

/** How many helpers each of the four has at its desk. */
export function helpersOf(day: Day): Readonly<Record<Vendor, number>> {
  if (day.live !== null) return day.live.helpers;
  const desks = day.timeline.office.rooms[NO_PROJECT]?.desks ?? {};
  return Object.fromEntries(VENDORS.map((vendor) => [vendor, desks[vendor]?.helpers.length ?? 0])) as Record<Vendor, number>;
}

/** The same one by one, who came first first, as far as they are told of: not all of them where there are many. */
export function crewOf(day: Day): Readonly<Partial<Record<Vendor, readonly CrewMember[]>>> {
  if (day.live !== null) return day.live.crew ?? {};
  const desks = day.timeline.office.rooms[NO_PROJECT]?.desks ?? {};
  return Object.fromEntries(VENDORS.map((vendor) => [vendor, (desks[vendor]?.helpers ?? []).map(({ actor, does }) => ({ id: actor, does }))]));
}

/** The place at the discussion of each who comes to it. */
function calledTo(room: RoomTemplate, gathering: Gathering | null): Called {
  if (gathering === null) return {};
  const places = talkPlaces(room);
  return Object.fromEntries(Object.entries(gathering.places).map(([vendor, i]) => [vendor, places[i]!]));
}
/** Who comes to the discussion told of, as the four stand. One out in its free time is in nobody's way: it leaves the places there to those who come. */
const gatheredIn = (room: RoomTemplate, { gathering, live, directed, bodies }: Day, now: number): Gathering | null =>
  gathered(gathering, live?.talk ?? null, talkPlaces(room), (vendor) => (bodies[vendor]?.course.life === undefined ? standsAt(directed.cast.find((one) => one.vendor === vendor)!, bodies) : null), now);

/** The tiles where a discussion takes place in a room, all of a seat one of it sits on: nobody sits down beside them there. */
function talkTiles(room: RoomTemplate): Tile[] {
  const kinds = kindsIn(room);
  return talkPlaces(room).flatMap(({ x, y, seat }) => {
    const piece = room.pieces.filter(onFloor).find(({ id }) => id === seat);
    return piece === undefined ? [tileOf(x, y)] : tilesUnder(rectOf(kinds, piece));
  });
}
/** The room of a day at `now` as its free time finds it: who is free, and that a discussion has its places to itself. */
function worldOf(room: RoomTemplate, day: Day, views: Readonly<Record<Vendor, DeskView>>, now: number): World {
  const called = calledTo(room, day.gathering);
  const helpers = helpersOf(day);
  const free = (vendor: Vendor): boolean => {
    const { mood, call, allowanceGone } = views[vendor];
    const plays = day.live === null && whereIs(day.tryout, vendor)?.over === false;
    const { is } = day.directed.cast.find((one) => one.vendor === vendor)!.doing;
    return mood === null && call === null && !allowanceGone && helpers[vendor] === 0 && !plays && called[vendor] === undefined && is !== 'held' && is !== 'falling' && is !== 'dizzy';
  };
  return { room, lead: day.lead, now, free, kept: day.gathering === null ? [] : talkTiles(room) };
}
const stateOf = ({ directed, bodies, leisure }: Day): State => ({ cast: directed.cast, bodies, leisure });
/** The day with the four, their courses and their free time as `state` has them. */
const withState = (day: Day, { cast, bodies, leisure }: State): Day => ({ ...day, directed: { ...day.directed, cast }, bodies, leisure });

/** When each falls asleep in its own seat: when its free time says so, or, when it has none of its own, after a while. */
const napsOf =
  ({ seed, hours }: Leisure): Naps =>
  (vendor, free) =>
    hours[vendor].doze?.from ?? (seed === null ? free + NAP_AFTER[vendor] : Infinity);

/**
 * One of the four as it is at `now`: on a course where the course has it by then, and at its place at a discussion doing
 * what the play has it do.
 */
export function memberIn(day: Day, member: Member, now: number): Member {
  const body = day.bodies[member.vendor];
  if (body === undefined) return member;
  const live = memberAt(body.course, now);
  const [{ gathering }, talk] = [day, day.live?.talk ?? null];
  const at = talkOf(body.course)?.at ?? Infinity;
  const part = talk?.who.find(({ vendor }) => vendor === member.vendor);
  if (gathering === null || talk === null || part === undefined || now < at) return live;
  const there = (Object.keys(gathering.places) as Vendor[]).flatMap((vendor) => {
    const since = day.bodies[vendor] === undefined ? undefined : talkOf(day.bodies[vendor].course)?.at;
    return since === undefined ? [] : [{ vendor, at: since }];
  });
  const { pose, since } = playAt({ ...gathering, there, ...(talk.speaks !== undefined && { speaks: talk.speaks }) }, member.vendor, now);
  return { ...live, doing: doingAtTalk(live.seat, pose), since, talk: { part: part.part, ready: part.ready, ...(part.now !== undefined && { now: part.now }), meeting: talk.meeting, summing: gathering.summing, over: talk.state === 'done' } };
}

/**
 * The day after `events`, with the four directed by what their desks show at `now`. One whose play stands still is
 * left as it is seen, whatever time does to what its desk shows: the person stopped it to look at it. Only a move of
 * its very own (`moved`: a step on) is taken up. When it goes on again it shows what its desk shows by then. A body
 * that is away from its place goes on by its course all the same, and comes under its desk again when it sits down.
 * Whoever is free goes on with its free time, and whoever no longer is breaks it off.
 */
function heard(room: RoomTemplate, day: Day, tryout: Tryout, events: readonly ActivityEvent[], now: number, moved: Vendor | null = null): Day {
  const timeline = events.reduce(addEvent, day.timeline);
  const views = viewsAt({ ...day, timeline }, now);
  const still = (vendor: Vendor): boolean => day.live === null && vendor !== moved && typeof tryout.plays[vendor]?.pausedAt === 'number';
  const gathering = gatheredIn(room, day, now);
  const called = calledTo(room, gathering);
  const bodiesOf = (cast: readonly Member[], bodies: Bodies) => bodiesAt(room, day.lead, cast, bodies, views, now, still, called);
  const turned = bodiesOf(day.directed.cast, day.bodies);
  const world = worldOf(room, { ...day, tryout, timeline, gathering, directed: { ...day.directed, cast: turned.cast } }, views, now);
  const before: State = { ...turned, leisure: day.leisure };
  const lived = leisureAt(world, before);
  // Sent home from its own place, or to one beside it, it may be there already.
  const away = lived === before ? turned : bodiesOf(lived.cast, lived.bodies);
  const leisure = restsAt(world, { ...away, leisure: lived.leisure });
  // One who was at the talk with nothing else to do was awake all the while: it does not fall asleep the moment it is back.
  const back = VENDORS.filter((vendor) => day.gathering?.places[vendor] !== undefined && called[vendor] === undefined && day.directed.freeSince[vendor] !== null);
  const was = back.length === 0 ? day.directed.freeSince : { ...day.directed.freeSince, ...Object.fromEntries(back.map((vendor) => [vendor, now])) };
  const told = direct(room, away.cast === day.directed.cast && was === day.directed.freeSince ? day.directed : { cast: away.cast, freeSince: was }, views, now, napsOf(leisure));
  const seated = told.cast.map((member, i) => (still(member.vendor) && day.bodies[member.vendor] === undefined ? day.directed.cast[i]! : member));
  const out = calledOut(room, day.lead, seated, away.bodies, views, now, still, called);
  const freeSince = Object.fromEntries(VENDORS.map((vendor) => [vendor, (still(vendor) ? day.directed : told).freeSince[vendor]])) as Directed['freeSince'];
  const same = out.cast.every((member, i) => member === day.directed.cast[i]) && VENDORS.every((vendor) => freeSince[vendor] === day.directed.freeSince[vendor]);
  const directed = same ? day.directed : { cast: out.cast, freeSince };
  const bodies = VENDORS.every((vendor) => out.bodies[vendor] === day.bodies[vendor]) ? day.bodies : out.bodies;
  return tryout === day.tryout && timeline === day.timeline && directed === day.directed && bodies === day.bodies && gathering === day.gathering && leisure === day.leisure ? day : { ...day, tryout, timeline, directed, bodies, gathering, leisure };
}

/** The day carried to `now`. When nothing came due and nobody changes, it is the same day. */
export function dayAt(room: RoomTemplate, day: Day, now: number): Day {
  const { tryout, events } = carryTo(day.tryout, now);
  return heard(room, day, tryout, events, now);
}

/** A day is carried over this many changes of its own at the most in one go; past that it is looked at as of the moment asked for. */
const CHANGES_MOST = 2000;

/** Looked away from for longer than this, in milliseconds, the free time of the four is not followed through but begins anew. */
const MADE_UP_FOR = 180_000;
/** The day with everybody who is out in its free time at its own place again at once, and nobody going anywhere by itself from there. */
function seatedQuietly(room: RoomTemplate, day: Day, now: number): Day {
  const out = VENDORS.filter((vendor) => day.bodies[vendor]?.course.life !== undefined);
  const places = atTheirPlaces(room, day.lead, now);
  const cast = day.directed.cast.map((member) => (out.includes(member.vendor) ? places.find(({ vendor }) => vendor === member.vendor)! : member));
  const bodies: Bodies = Object.fromEntries(Object.entries(day.bodies).filter(([vendor]) => !out.includes(vendor as Vendor)));
  return withState(day, { cast, bodies, leisure: begunAgain(day.leisure, null) });
}

/**
 * The day, last carried to `from`, carried to `now` change by change: through every moment between at which it
 * changes by itself, in their order. So what a day is at a moment does not depend on how often it was looked at
 * before: a clock that jumps (the window was put away for a minute) finds each of the four where it would be had
 * every change been seen. `dayAt` alone looks only at the moment asked for. Only their free time is not made up for
 * when it was long: they are at their places then, and it begins anew.
 */
export function carried(room: RoomTemplate, day: Day, from: number, now: number): Day {
  const { seed } = day.leisure;
  if (seed !== null && now - from > MADE_UP_FOR) {
    const quiet = carried(room, seatedQuietly(room, day, from), from, now);
    return dayAt(room, { ...quiet, leisure: begunAgain(quiet.leisure, seed) }, now);
  }
  let [next, at] = [day, from];
  for (let changes = 0; changes < CHANGES_MOST; changes++) {
    const due = nextChange(next, at);
    if (due === null || due >= now) break;
    [next, at] = [dayAt(room, next, due), due];
  }
  return dayAt(room, next, now);
}

/**
 * The next moment after `now` (to which the day has been carried) that the day changes by itself: a step of a play,
 * a look that comes with time, someone falling asleep, a body coming to the next leg of its course, someone setting
 * out in its free time, or those who stayed on after a meeting getting up. Null when nothing will.
 */
export function nextChange(day: Day, now: number): number | null {
  const times = [nextStep(day.tryout), nextDue(officeAt(day.timeline.office, now)), nextNap(day.directed, napsOf(day.leisure)), nextLeg(day.bodies, now), nextLeisure(day.leisure, now), day.gathering === null ? null : upAt(day.live?.talk ?? null)].filter((time) => time !== null);
  return times.length === 0 ? null : Math.min(...times);
}

/** `vendor` plays `steps` from `now` on, in place of whatever it was playing. */
export function played(room: RoomTemplate, day: Day, vendor: Vendor, steps: readonly Step[], now: number): Day {
  const carried = dayAt(room, day, now);
  return dayAt(room, { ...carried, tryout: startPlay(carried.tryout, vendor, steps, now) }, now);
}

/** `vendor`'s play stands still from `now` on, or goes on again; a step that is due the moment it goes on happens then. */
export function paused(room: RoomTemplate, day: Day, vendor: Vendor, on: boolean, now: number): Day {
  const carried = dayAt(room, day, now);
  return dayAt(room, { ...carried, tryout: (on ? pausePlay : goOn)(carried.tryout, vendor, now) }, now);
}

/**
 * The next step of `vendor`'s play happens at `now`, whatever its wait, and with it the steps that follow it with no
 * wait at all. Of a play that stands still only the one step happens.
 */
export function steppedOn(room: RoomTemplate, day: Day, vendor: Vendor, now: number): Day {
  const carried = dayAt(room, day, now);
  const { tryout, events } = stepOn(carried.tryout, vendor, now);
  return dayAt(room, heard(room, carried, tryout, events, now, vendor), now);
}

/** `vendor` has `count` helpers from `now` on: the ones that come or go do so at this moment, whatever it is playing, which goes on. */
export function helped(room: RoomTemplate, day: Day, vendor: Vendor, count: number, now: number): Day {
  const carried = dayAt(room, day, now);
  const { tryout, events } = happen(carried.tryout, vendor, helperSteps(helpersOf(carried)[vendor], count), now);
  return heard(room, carried, tryout, events, now);
}

/** `vendor` puts its work away, breaks off what it was at in its free time, and has had nothing to do since `since`. `sleepy`: it dozes off once it sits at its place. */
function freed(room: RoomTemplate, day: Day, vendor: Vendor, since: number, now: number, sleepy: boolean): Day {
  const worked = played(room, day, vendor, [CLEAR], now);
  const cleared = withState(worked, stopped(worldOf(room, worked, viewsAt(worked, now), now), stateOf(worked), vendor, sleepy && worked.leisure.seed !== null));
  return dayAt(room, { ...cleared, directed: { ...cleared.directed, freeSince: { ...cleared.directed.freeSince, [vendor]: since } } }, now);
}

/** `vendor` puts its work away and sits awake with nothing to do from `now` on, also one that was asleep. */
export const rested = (room: RoomTemplate, day: Day, vendor: Vendor, now: number): Day => freed(room, day, vendor, now, now, false);

/** `vendor` puts its work away and is asleep at `now`, as if it had had nothing to do for as long as it takes. */
export const asleep = (room: RoomTemplate, day: Day, vendor: Vendor, now: number): Day => freed(room, day, vendor, now - NAP_AFTER[vendor], now, true);

/**
 * `vendor` does this at `now`, whatever it was at in its free time, alone or with the nearest who is free: what a person
 * who tries it out asks for. `why`: what is in the way, and nothing changes then. (`busy`: it is not free; `waits`: it
 * waits for the person.)
 */
export function doesNow(room: RoomTemplate, day: Day, vendor: Vendor, thing: Alone | Together, now: number): { readonly day: Day; readonly why: Refusal | { readonly is: 'busy' | 'waits' } | null } {
  const carried = dayAt(room, day, now);
  const views = viewsAt(carried, now);
  const world = worldOf(room, carried, views, now);
  if (!world.free(vendor)) return { day: carried, why: { is: views[vendor].call !== null ? 'waits' : 'busy' } };
  const { state, why } = asked(world, stateOf(carried), vendor, thing);
  return { day: why === null ? dayAt(room, withState(carried, state), now) : carried, why };
}

/** The four have a free time of their own from `now` on, its chance taken from `seed`, or with null none any more: whoever is out goes home. */
export function withLeisure(room: RoomTemplate, day: Day, seed: number | null, now: number): Day {
  const carried = dayAt(room, day, now);
  if ((seed === null) === (carried.leisure.seed === null)) return carried;
  return dayAt(room, withState(carried, allHome(worldOf(room, carried, viewsAt(carried, now), now), stateOf(carried), seed)), now);
}

/**
 * The desks show the real work `live` from `now` on, with the one leading who leads there, or, with null, what the
 * try-out plays again. A play that stands
 * still holds nobody back while the real work shows: `heard` asks only for the try-out's own.
 */
export function shownLive(room: RoomTemplate, day: Day, live: LiveDesks | null, now: number): Day {
  const carried = dayAt(room, day, now);
  const shown = dayAt(room, { ...carried, live }, now);
  return live === null ? shown : ledBy(room, shown, live.lead, now);
}

/**
 * The day in another room: the four at their places there, each doing what its desk shows, free since when it was. Those
 * who come to a discussion are at their places at it, as if they had been there from its beginning. Nobody else is away
 * from its place any more, and the same one leads. What anybody was at in its free time is over, and that begins anew.
 */
export function movedTo(room: RoomTemplate, day: Day, now: number): Day {
  const seated: Day = { ...day, directed: { cast: atTheirPlaces(room, day.lead, now), freeSince: day.directed.freeSince }, bodies: {}, leisure: begunAgain(day.leisure) };
  const gathering = gatheredIn(room, seated, now);
  const called = calledTo(room, gathering);
  const began = Math.min(now, day.live?.talk?.began ?? now);
  const bodies: Bodies = Object.fromEntries(
    seated.directed.cast.flatMap((member) => {
      const on = called[member.vendor];
      return on === undefined ? [] : [[member.vendor, begunAt(courseOf({ ...member, ...on }, [{ is: 'talk', on }], began), now)]];
    }),
  );
  const cast = seated.directed.cast.map((member) => bodies[member.vendor]?.member ?? member);
  return dayAt(room, { ...seated, directed: { ...seated.directed, cast }, bodies, gathering }, now);
}

/** The day in `room` for another project: the four at their places there, showing `live` from the start. */
export const placedAt = (room: RoomTemplate, day: Day, live: LiveDesks | null, now: number): Day => movedTo(room, { ...day, live, lead: live?.lead ?? day.lead }, now);

/**
 * The day with `lead` leading from `now` on: whose place is whose changes with it. Each whose place moved gets up and
 * walks to the new one, and once it sits there does what its desk shows. One out at the front for the person goes on
 * calling, and one in the hand goes on hanging: each goes to its new place when it next sets out. Whoever is out in its
 * free time goes home. The same one again changes nothing.
 */
export function ledBy(room: RoomTemplate, day: Day, lead: Vendor, now: number): Day {
  const carried = dayAt(room, day, now);
  if (lead === carried.lead) return carried;
  const { kept } = worldOf(room, carried, viewsAt(carried, now), now);
  const moved = newPlaces(room, lead, carried.directed.cast, carried.bodies, now, kept);
  const led: Day = { ...carried, lead, directed: { cast: moved.cast, freeSince: carried.directed.freeSince }, bodies: moved.bodies };
  return dayAt(room, withState(led, allHome(worldOf(room, led, viewsAt(led, now), now), stateOf(led))), now);
}

/** The day with `vendor` as `member` says, on no course. */
function inHand(day: Day, vendor: Vendor, member: Member, freeSince: Directed['freeSince'] = day.directed.freeSince): Day {
  const { [vendor]: _, ...bodies } = day.bodies;
  return { ...day, directed: { cast: day.directed.cast.map((one) => (one.vendor === vendor ? member : one)), freeSince }, bodies };
}

/**
 * The person picks `vendor` up at `now`, from wherever it is: it hangs in the hand facing the viewer (the one way it
 * is drawn held), awake, on no seat, and what it was on its way to is dropped. Its work goes on at its desk. One that had nothing to do has had nothing to do since
 * now: it does not fall asleep the moment it is back. Taken from one it was together with, it leaves that one to go its own way.
 */
export function pickedUp(room: RoomTemplate, day: Day, vendor: Vendor, now: number): Day {
  const carried = dayAt(room, day, now);
  const body = carried.bodies[vendor];
  const { life, pace: _, ...was } = body === undefined ? carried.directed.cast.find((one) => one.vendor === vendor)! : memberAt(body.course, now);
  if (was.doing.is === 'held') return carried;
  const free = carried.directed.freeSince[vendor];
  const freeSince = free === null ? carried.directed.freeSince : { ...carried.directed.freeSince, [vendor]: now };
  // Taken from a discussion, it breaks off what was being said there.
  const { gathering } = carried;
  const sat = body === undefined ? null : talkOf(body.course);
  const before = gathering !== null && sat !== null && sat.at <= now ? { ...carried, gathering: { ...gathering, since: now } } : carried;
  const held = inHand(before, vendor, { ...was, seat: null, facing: 'y+', doing: { is: 'held', dizzy: false }, since: now, turning: null, swing: 0, landing: false, atTable: false }, freeSince);
  return life === undefined ? held : dayAt(room, held, now);
}

/** `vendor`, held, has been shaken until it is dizzy. */
export function dizzied(room: RoomTemplate, day: Day, vendor: Vendor, now: number): Day {
  const carried = dayAt(room, day, now);
  const held = carried.directed.cast.find((one) => one.vendor === vendor)!;
  if (held.doing.is !== 'held' || held.doing.dizzy) return carried;
  return inHand(carried, vendor, { ...held, doing: { is: 'held', dizzy: true } });
}

/** Where `vendor` would come down, let go over the point `above` of the floor as the day stands: for showing it before it is let go. */
export const wouldLand = (room: RoomTemplate, day: Day, vendor: Vendor, above: readonly [number, number]): ReturnType<typeof landingOf> => landingOf(room, day.directed.cast, day.bodies, vendor, above);

/**
 * The person lets `vendor` go at `now` over the point `above` of the floor: it comes down there (on a free seat
 * under the point, else on the nearest free tile), and goes on from there by itself.
 */
export function letGo(room: RoomTemplate, day: Day, vendor: Vendor, above: readonly [number, number], now: number): Day {
  const carried = dayAt(room, day, now);
  const held = carried.directed.cast.find((one) => one.vendor === vendor)!;
  if (held.doing.is !== 'held') return carried;
  const view = viewsAt(carried, now)[vendor];
  const body = begunAt(letGoCourse(room, carried.lead, carried.directed.cast, carried.bodies, held, above, view.mood !== null || calling(view), now), now);
  const cast = carried.directed.cast.map((one) => (one.vendor === vendor ? body.member : one));
  return dayAt(room, { ...carried, directed: { cast, freeSince: carried.directed.freeSince }, bodies: { ...carried.bodies, [vendor]: body } }, now);
}
