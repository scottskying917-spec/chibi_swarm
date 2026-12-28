import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { courseOf, lengthened, memberAt, over, stopsOf, type Leg, type Tile } from './body-course.ts';
import { begunAt, homeward, keptBy, type Bodies } from './body-plan.ts';
import type { Member } from './cast.ts';
import { tileOf } from './floor-path.ts';
import { aloneAt, calmsAt, hasTelevision, neededFor, togetherAt } from './leisure-courses.ts';
import { groundOf, piecesOf, type Ground, type Pair } from './leisure-places.ts';
import {
  ALONE,
  APART_AGAIN,
  BETWEEN_SCENES,
  chanceAt,
  drawn,
  isTogether,
  LASTS,
  NATURES,
  NOT_IN_STEP,
  SECOND,
  spanAt,
  TOGETHER,
  type Alone,
  type Chance,
  type Thing,
  type Together,
} from './leisure-things.ts';

/**
 * The free time of the four: who is free sits at its place for a while, goes and does something, sometimes a second
 * thing on the way, or something with another who is free, and comes back to sit. It is kept as a value beside the
 * bodies and carried from moment to moment: whoever sits has a moment at which it next sets out; whoever is out is on a
 * course that was settled whole as it set out (`leisure-courses.ts`). Chance comes from the seed alone, so the same day
 * is always the same. Anything real breaks it off: `free` says who is free now, and one that is not is sent home, or is
 * already on its way to where it is wanted. Ported from the approved sample's `wander`, `invite`, `meet` and `part`.
 */

/** The free time of one of the four. */
export type Hours = {
  /** When it next sets out from its place; null while it is out, on its way home, or not free. */
  readonly next: number | null;
  /** Asleep in its own seat: from when to when. */
  readonly doze: { readonly from: number; readonly to: number } | null;
  /** It is to doze off as soon as it sits at its place. */
  readonly sleepy: boolean;
  /** It does one thing more before it goes back to its place. */
  readonly more: boolean;
  /** What it did last, and before that. */
  readonly had: readonly Thing[];
};
/**
 * Two together at one thing, `a` having thought of it. `begins`: when both are there; `clears`: when the smoke of a
 * fight is over; `until`: when it ends. `pair`: the tiles they stand on side by side. `calms`: who came to calm them;
 * `calls`: nobody was looked for yet.
 */
export type Scene = {
  readonly kind: Together;
  readonly a: Vendor;
  readonly b: Vendor;
  readonly begins: number;
  readonly clears: number | null;
  readonly until: number;
  readonly pair: Pair | null;
  readonly calms: Vendor | null;
  readonly calls: boolean;
};
/**
 * The free time of the four. `seed`: what chance comes from, or null: nobody goes anywhere by itself. `ended`: when the
 * last two parted; `again`: from when on the same two may be together again; `left`: when one last set out.
 */
export type Leisure = {
  readonly seed: number | null;
  readonly hours: Readonly<Record<Vendor, Hours>>;
  readonly scene: Scene | null;
  readonly ended: number | null;
  readonly again: Readonly<Partial<Record<string, number>>>;
  readonly left: number | null;
};

const NO_HOURS: Hours = { next: null, doze: null, sleepy: false, more: false, had: [] };
/** Free time that begins now: nobody has done anything yet. */
export const freshLeisure = (seed: number | null): Leisure => ({ seed, hours: { claude: NO_HOURS, gpt: NO_HOURS, gemini: NO_HOURS, grok: NO_HOURS }, scene: null, ended: null, again: {}, left: null });
/** The same with everybody at their places again, all of it still to come; what each did last is remembered. */
export const begunAgain = (leisure: Leisure, seed: number | null = leisure.seed): Leisure => {
  const hours = Object.fromEntries(VENDORS.map((vendor) => [vendor, { ...NO_HOURS, had: leisure.hours[vendor].had }])) as Leisure['hours'];
  return { ...leisure, seed, hours, scene: null, left: null };
};

/** The room and who in it is free, as they are at the moment looked at. `kept`: tiles nobody goes to in its free time, whoever is on them. */
export type World = { readonly room: RoomTemplate; readonly lead: Vendor; readonly now: number; readonly free: (vendor: Vendor) => boolean; readonly kept: readonly Tile[] };
/** The four, their courses and their free time. */
export type State = { readonly cast: readonly Member[]; readonly bodies: Bodies; readonly leisure: Leisure };

const pairOf = (a: Vendor, b: Vendor): string => [a, b].sort().join(' ');
const memberOf = ({ cast }: State, vendor: Vendor): Member => cast.find((one) => one.vendor === vendor)!;
/** One of the four as it is at this moment. */
const liveIn = (state: State, vendor: Vendor, now: number): Member => {
  const body = state.bodies[vendor];
  return body === undefined ? memberOf(state, vendor) : memberAt(body.course, now);
};
const withHours = (leisure: Leisure, vendor: Vendor, more: Partial<Hours>): Leisure => ({ ...leisure, hours: { ...leisure.hours, [vendor]: { ...leisure.hours[vendor], ...more } } });
const lifeOf = (state: State, vendor: Vendor) => state.bodies[vendor]?.course.life;

/** Whether it is at rest where it rests: in its own seat, or, with no place of its own in the room, on its feet. */
function atRest(state: State, vendor: Vendor): boolean {
  const body = state.bodies[vendor];
  const { doing } = body?.member ?? memberOf(state, vendor);
  if (body === undefined) return doing.is === 'standing' || (doing.is === 'seated' && doing.on === 'own');
  // It may have walked there first: what counts is that it waits by now, with nothing after it.
  const last = body.course.legs.at(-1);
  return last?.is === 'wait' && last.seconds === Infinity && body.leg === body.course.legs.length - 1;
}
/** Whether it walks to its place with nothing else to do. */
const walksHome = (state: State, vendor: Vendor): boolean => {
  const course = state.bodies[vendor]?.course;
  const last = course?.legs.at(-1);
  return course !== undefined && course.life === undefined && last?.is === 'sit' && last.own && state.bodies[vendor]!.member.doing.is === 'walking';
};

/** The floor as those who look for a place find it: without the tiles they themselves have. */
const groundFor = ({ room, kept }: World, { cast, bodies }: State, own: readonly Vendor[]): Ground => groundOf(room, [...kept, ...keptBy(cast.filter(({ vendor }) => !own.includes(vendor)), bodies)]);

/** One sets out on a course of these legs from where it is, for `thing`, with another or alone. */
function sentOut(world: World, state: State, vendor: Vendor, thing: Thing, partner: Vendor | null, legs: readonly Leg[], more: boolean): State {
  const { now, room } = world;
  const body = begunAt(courseOf(liveIn(state, vendor, now), legs, now, { thing, with: partner, room: room.art }), now);
  const had = [thing, ...state.leisure.hours[vendor].had].slice(0, 2);
  return {
    cast: state.cast.map((one) => (one.vendor === vendor ? body.member : one)),
    bodies: { ...state.bodies, [vendor]: body },
    leisure: withHours(state.leisure, vendor, { next: null, doze: null, sleepy: false, more, had }),
  };
}
/** One goes back to its place from where it is. */
function sentHome({ room, lead, now, kept }: World, state: State, vendor: Vendor): State {
  const live = liveIn(state, vendor, now);
  const body = begunAt(homeward(room, lead, state.cast, state.bodies, live, now, kept), now);
  return { cast: state.cast.map((one) => (one.vendor === vendor ? body.member : one)), bodies: { ...state.bodies, [vendor]: body }, leisure: withHours(state.leisure, vendor, { more: false }) };
}

/** Those who are out for the scene, as far as they still are. */
const inScene = (state: State, { kind, a, b, calms }: Scene): Vendor[] =>
  [a, b, ...(calms === null ? [] : [calms])].filter((vendor) => {
    const life = lifeOf(state, vendor);
    return life !== undefined && (vendor === calms ? life.thing === 'calm' : life.thing === kind && life.with === (vendor === a ? b : a));
  });

/** The two part, whether it is over or was broken off, and everybody who is still there goes home. */
function parted(world: World, state: State, scene: Scene): State {
  const { now } = world;
  const home = inScene(state, scene).reduce((next, vendor) => sentHome(world, next, vendor), state);
  return { ...home, leisure: { ...home.leisure, scene: null, ended: now, again: { ...home.leisure.again, [pairOf(scene.a, scene.b)]: now + APART_AGAIN[scene.kind] } } };
}

/** Whether one is out for something at a place that is kept from it now. */
function inTheWay({ kept }: World, { bodies }: State, vendor: Vendor): boolean {
  const body = bodies[vendor];
  return body?.course.life !== undefined && stopsOf(body.course, body.leg, body.member).some(([x, y]) => kept.some((tile) => tile[0] === x && tile[1] === y));
}

/** Whoever is not free any more goes home, unless it has already gone somewhere else, and has no free time; whoever is where a discussion takes place now goes too; two of whom one is gone part. */
function brokenOff(world: World, state: State): State {
  let next = state;
  for (const vendor of VENDORS) {
    if (world.free(vendor)) {
      if (inTheWay(world, next, vendor)) next = sentHome(world, next, vendor);
      continue;
    }
    if (lifeOf(next, vendor) !== undefined) next = sentHome(world, next, vendor);
    const { next: due, doze, sleepy, more } = next.leisure.hours[vendor];
    if (due !== null || doze !== null || sleepy || more) next = { ...next, leisure: withHours(next.leisure, vendor, { next: null, doze: null, sleepy: false, more: false }) };
  }
  const { scene } = next.leisure;
  if (scene === null) return next;
  const there = inScene(next, scene);
  if (!there.includes(scene.a) || !there.includes(scene.b) || world.now >= scene.until) return parted(world, next, scene);
  return scene.calms === null || there.includes(scene.calms) ? next : { ...next, leisure: { ...next.leisure, scene: { ...scene, calms: null } } };
}

/** A fight has begun: Claude, when it is free and has not just come from one, runs over to calm the two, who go on until it is there. */
function calmed(world: World, state: State): State {
  const { scene } = state.leisure;
  if (scene === null || !scene.calls || world.now < scene.begins) return state;
  const called: State = { ...state, leisure: { ...state.leisure, scene: { ...scene, calls: false } } };
  const { pair, clears } = scene;
  if (pair === null || clears === null || scene.a === 'claude' || scene.b === 'claude' || !world.free('claude')) return called;
  if (state.leisure.hours.claude.had[0] === 'calm' || !(atRest(state, 'claude') || walksHome(state, 'claude') || lifeOf(state, 'claude') !== undefined)) return called;
  const comes = calmsAt(groundFor(world, state, ['claude']), liveIn(state, 'claude', world.now), pair, clears, scene.until, world.now);
  if (comes === null) return called;
  const { legs, longer } = comes;
  const out = sentOut(world, called, 'claude', 'calm', null, legs, false);
  const bodies = [scene.a, scene.b].reduce((all: Bodies, vendor) => {
    const body = all[vendor]!;
    const smoke = body.course.legs.findIndex((leg) => leg.is === 'act' && leg.shows?.is === 'smoke');
    return { ...all, [vendor]: { ...body, course: lengthened(body.course, smoke, longer) } };
  }, out.bodies);
  return { ...out, bodies, leisure: { ...out.leisure, scene: { ...scene, calls: false, calms: 'claude', clears: clears + longer, until: scene.until + longer } } };
}

/** What the others are at alone just now: two do not do the same thing at the same time. */
const atAlone = (state: State, vendor: Vendor): Thing[] =>
  VENDORS.filter((other) => other !== vendor).flatMap((other): Thing[] => {
    const life = lifeOf(state, other);
    return state.leisure.hours[other].doze !== null ? ['doze'] : life === undefined || life.with !== null ? [] : [life.thing];
  });

/** Dozing off in its own seat from now on. */
const dozing = (world: World, state: State, vendor: Vendor, chance: Chance): State => ({
  ...state,
  leisure: withHours(state.leisure, vendor, { next: null, sleepy: false, more: false, doze: { from: world.now, to: world.now + spanAt(LASTS.dozes, chance('dozes')) }, had: ['doze' as Thing, ...state.leisure.hours[vendor].had].slice(0, 2) }),
});

/** One does this alone, from its place or on its way; null when it cannot be done now. In its own seat it may doze off right there. */
function alone(world: World, state: State, vendor: Vendor, thing: Alone, chance: Chance, more: boolean): State | null {
  const member = liveIn(state, vendor, world.now);
  const inSeat = state.bodies[vendor] === undefined && member.doing.is === 'seated';
  if (thing === 'doze' && inSeat && chance('in its seat') < 0.5) return dozing(world, state, vendor, chance);
  const legs = aloneAt(groundFor(world, state, [vendor]), member, thing, chance);
  if (legs !== null) return sentOut(world, state, vendor, thing, null, legs, more);
  return thing === 'doze' && inSeat ? dozing(world, state, vendor, chance) : null;
}

/** One goes and does something alone that is neither of the last two things it did, nor what another is at; when nothing else is left, only not the very last. Null when there is nothing to do. */
function setsOut(world: World, state: State, vendor: Vendor, chance: Chance, more: boolean): State | null {
  const { had } = state.leisure.hours[vendor];
  const others = atAlone(state, vendor);
  const order = drawn(ALONE.map((thing) => [thing, NATURES[vendor].alone[thing]] as const), chance).filter((thing) => thing !== had[0] && !others.includes(thing));
  for (const thing of [...order.filter((one) => one !== had[1]), ...order.filter((one) => one === had[1])]) {
    const out = alone(world, state, vendor, thing, chance, more);
    if (out !== null) return out;
  }
  return null;
}

/** `one` and `other` do this together; null when the room has no place for it or one of them has no way there. The more easily angered begins a fight. */
function meets(world: World, state: State, kind: Together, one: Vendor, other: Vendor, chance: Chance): State | null {
  const [a, b] = kind === 'fight' && NATURES[other].fiery > NATURES[one].fiery ? [other, one] : [one, other];
  const [first, second] = [liveIn(state, a, world.now), liveIn(state, b, world.now)];
  const both = togetherAt(groundFor(world, state, [a, b]), first, second, kind, world.now, chance);
  if (both === null) return null;
  const out = sentOut(world, sentOut(world, state, a, kind, b, both.a, false), b, kind, a, both.b, false);
  const until = Math.ceil(Math.max(...[a, b].map((vendor) => out.bodies[vendor]!.course.ends.at(-1)!)));
  return { ...out, leisure: { ...out.leisure, scene: { kind, a, b, begins: both.begins, clears: both.clears, until, pair: both.pair, calms: null, calls: kind === 'fight' } } };
}

/** One looks for company: another who is free too and sits, or walks back to its place. Null when it goes alone. */
function invited(world: World, state: State, vendor: Vendor, chance: Chance): State | null {
  const { scene, ended, again, hours } = state.leisure;
  if (scene !== null || (ended !== null && world.now < ended + BETWEEN_SCENES) || chance('invites') >= NATURES[vendor].invites) return null;
  const able = VENDORS.filter(
    (other) => other !== vendor && world.free(other) && hours[other].doze === null && (atRest(state, other) || walksHome(state, other)) && (again[pairOf(vendor, other)] ?? 0) <= world.now,
  );
  const other = able[Math.floor(chance('whom') * able.length)];
  if (other === undefined) return null;
  const { together, fiery } = NATURES[vendor];
  // Nobody fights with one who never does.
  const heat = (kind: Together): number => (kind === 'fight' ? together.fight * Math.min(1, fiery) * NATURES[other].fiery : together[kind]);
  const fresh = drawn(TOGETHER.map((kind) => [kind, heat(kind)] as const), chance).filter((kind) => !hours[vendor].had.includes(kind) && !hours[other].had.includes(kind));
  for (const kind of fresh) {
    const met = meets(world, state, kind, vendor, other, chance);
    if (met !== null) return met;
  }
  return null;
}

/** Whoever is through with what it was out for alone goes on to one thing more, or home. */
function through(world: World, state: State): State {
  let next = state;
  for (const vendor of VENDORS) {
    const course = next.bodies[vendor]?.course;
    if (course?.life === undefined || course.life.with !== null || course.life.thing === 'calm' || !over(course, world.now)) continue;
    const { seed, hours } = next.leisure;
    const on = hours[vendor].more && seed !== null ? setsOut(world, next, vendor, chanceAt(seed, vendor, world.now), false) : null;
    next = on ?? sentHome(world, next, vendor);
  }
  return next;
}

/** Whoever has sat long enough sets out: with another, or alone. */
function due(world: World, state: State): State {
  const { now } = world;
  let next = state;
  for (const vendor of VENDORS) {
    const { seed, hours, left } = next.leisure;
    const { next: at, doze } = hours[vendor];
    // Awake again, it sits a while first.
    if (doze !== null && doze.to <= now) next = { ...next, leisure: withHours(next.leisure, vendor, { doze: null }) };
    if (at === null || at > now || seed === null || !atRest(next, vendor)) continue;
    const chance = chanceAt(seed, vendor, now);
    if (left !== null && now < left + NOT_IN_STEP) {
      next = { ...next, leisure: withHours(next.leisure, vendor, { next: left + spanAt([NOT_IN_STEP, 3 * NOT_IN_STEP], chance('step')) }) };
      continue;
    }
    const met = invited(world, next, vendor, chance);
    if (met !== null) {
      next = { ...met, leisure: { ...met.leisure, left: now } };
      continue;
    }
    const out = setsOut(world, next, vendor, chance, chance('more') < SECOND);
    next = out === null ? { ...next, leisure: withHours(next.leisure, vendor, { next: null }) } : { ...out, leisure: { ...out.leisure, left: now } };
  }
  return next;
}

/**
 * The four, their courses and their free time carried to `now`: what is broken off is broken off, what is over is
 * over, and whoever has sat long enough sets out. The very same object when nothing changes.
 */
export const leisureAt = (world: World, state: State): State => due(world, through(world, calmed(world, brokenOff(world, state))));

/** Whoever is free and at rest at its place, with nothing before it yet, is given the moment it next sets out; one that is sleepy dozes off. */
export function restsAt(world: World, state: State): Leisure {
  let next = state;
  for (const vendor of VENDORS) {
    const { seed, hours } = next.leisure;
    const { next: at, doze, sleepy } = hours[vendor];
    if (at !== null || doze !== null || !world.free(vendor) || !atRest(next, vendor)) continue;
    const chance = chanceAt(seed ?? 0, vendor, world.now);
    if (sleepy) next = dozing(world, next, vendor, chance);
    else if (seed !== null) next = { ...next, leisure: withHours(next.leisure, vendor, { next: world.now + spanAt(NATURES[vendor].rests, chance('rests')) }) };
  }
  return next.leisure;
}

/** The next moment after `now` at which the free time of the four changes by itself, courses apart; null when none will. */
export function nextLeisure({ hours, scene }: Leisure, now: number): number | null {
  const times = [
    ...VENDORS.flatMap((vendor) => [hours[vendor].next, hours[vendor].doze?.to ?? null]),
    ...(scene === null ? [] : [scene.until, scene.calls ? Math.ceil(scene.begins) : null]),
  ].filter((time) => time !== null && time > now) as number[];
  return times.length === 0 ? null : Math.min(...times);
}

/** Everybody who is out in its free time goes home, and all of it is still to come. */
export function allHome(world: World, state: State, seed: number | null = state.leisure.seed): State {
  const home = VENDORS.reduce((next, vendor) => (lifeOf(next, vendor) === undefined ? next : sentHome(world, next, vendor)), state);
  return { ...home, leisure: begunAgain(home.leisure, seed) };
}

/** What `vendor` is at is broken off, and two of whom it was one part; on its way home it is `sleepy` or not. */
export function stopped(world: World, state: State, vendor: Vendor, sleepy: boolean): State {
  const home = lifeOf(state, vendor) === undefined ? state : sentHome(world, state, vendor);
  const next = brokenOff(world, home);
  return { ...next, leisure: withHours(next.leisure, vendor, { next: null, doze: null, more: false, sleepy }) };
}

/** Why something that was asked for cannot be done now. */
export type Refusal = { readonly is: 'alone' } | { readonly is: 'missing'; readonly kinds: readonly string[] } | { readonly is: 'full'; readonly kinds: readonly string[] } | { readonly is: 'no way' };

/** What the room is asked for a thing, and lacks: nothing when it has it. */
function lacks(ground: Ground, thing: Alone | Together): Refusal | null {
  const kinds = neededFor(ground, thing);
  if (kinds.length === 0 || thing === 'doze') return null;
  if (thing === 'watch' && !hasTelevision(ground)) return { is: 'missing', kinds: ['tvset'] };
  if (thing === 'game' && kinds[0] !== 'foosball' && !kinds.includes('sofa') && piecesOf(ground, ['tvset']).length === 0) return { is: 'missing', kinds: ['tvset'] };
  return piecesOf(ground, kinds).length === 0 ? { is: 'missing', kinds } : null;
}

/**
 * `vendor`, who is free, does this at once, whatever it is at: alone, or with the nearest who is free, sooner with one
 * who is in no scene with another. There is one scene at a time: the one there was is over when another is asked for.
 * When it cannot be, nothing changes, and why is said.
 */
export function asked(world: World, state: State, vendor: Vendor, thing: Alone | Together): { readonly state: State; readonly why: Refusal | null } {
  const { now } = world;
  const chance = chanceAt(state.leisure.seed ?? 0, vendor, now);
  const no = (why: Refusal): { state: State; why: Refusal } => ({ state, why });
  const missing = lacks(groundFor(world, state, [vendor]), thing);
  if (missing !== null) return no(missing);
  // What it is at now is over: two of whom it was one part.
  const { scene } = state.leisure;
  const others = scene === null ? [] : inScene(state, scene);
  const rid = scene !== null && others.includes(vendor) && vendor !== scene.calms ? { ...state, leisure: { ...state.leisure, scene: null } } : state;
  const [x, y] = tileOf(liveIn(state, vendor, now).x, liveIn(state, vendor, now).y);
  if (!isTogether(thing)) {
    const out = alone(world, rid, vendor, thing, chance, false);
    if (out === null) return no(thing === 'sofa' || thing === 'doze' || thing === 'watch' ? { is: 'full', kinds: neededFor(groundFor(world, state, [vendor]), thing) } : { is: 'no way' });
    return { state: brokenOff(world, scene === null ? out : { ...out, leisure: { ...out.leisure, scene } }), why: null };
  }
  const able = VENDORS.filter((other) => {
    if (other === vendor || !world.free(other)) return false;
    return atRest(state, other) || walksHome(state, other) || lifeOf(state, other) !== undefined;
  });
  const far = (other: Vendor): number => {
    const live = liveIn(state, other, now);
    return Math.abs(live.x - x) + Math.abs(live.y - y);
  };
  const partner = able.sort((p, q) => Number(others.includes(p)) - Number(others.includes(q)) || far(p) - far(q))[0];
  if (partner === undefined) return no({ is: 'alone' });
  const met = meets(world, rid, thing, vendor, partner, chance);
  if (met === null) return no(thing === 'game' ? { is: 'full', kinds: neededFor(groundFor(world, state, [vendor]), thing) } : { is: 'no way' });
  // Whoever else was with either of them goes back to its own life.
  const left = others.filter((other) => other !== vendor && other !== partner);
  return { state: left.reduce((next, other) => sentHome(world, next, other), met), why: null };
}
