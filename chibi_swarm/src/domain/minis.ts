import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import type { Facing } from './figure-view.ts';
import { DROP_BELOW } from './held.ts';
import { fallAt, fallOf, type Fall } from './mini-drop.ts';
import { landingAt, miniSpots, sideOf, toward, wayIn, wayTo, type Point, type Way } from './mini-place.ts';
import type { CrewMember } from './room-day.ts';
import { floorAt, iso } from './room-view.ts';

/**
 * The subagents of the four as little ones in the room: as many as run come in by the door, walk to the one who sent
 * them and scold it until their work is done; then they put their hands on their hips and leave by the door.
 *
 * The room only knows how many each of the four has, and of each a mark and what it is to do, where that was said. What
 * each of them does is a list of times made when that changes, from which any moment is read: nothing is stepped from
 * frame to frame. Only where one is that the person holds is not in it: that is where the pointer is.
 */

/** As many of one of the four are seen at the most. */
export const MINIS_SHOWN = 12;
/** How high one is, in points of the room: one of the four is 138. */
export const MINI_SIZE = 86;
/**
 * How fast one walks, in tiles a second, and how far its stride goes on in a tile (by 4 for two steps, as `poseAt` has it).
 * On legs as short as these no foot would slide at 12.5; a fifth less is not seen, and they patter less.
 */
export const MINI_SPEED = 1.5;
export const MINI_STEPS = 10;
/** How long after the one before the next one comes in, or sets off to leave: milliseconds. */
export const APART_MS = 350;
/** How long one is proud of its work before it leaves. */
export const PROUD_MS = 1800;
/** How long it takes to come out of the door, or to be gone through it. */
export const DOOR_MS = 260;
/**
 * In the person's hand it hangs by the top of its head: so far over its feet, in points of the room. Let go it comes down
 * this much lower than it hung, as one of the four does for its size.
 */
export const MINI_HANGS = (282 / 300) * MINI_SIZE;
export const MINI_DROP = (DROP_BELOW * MINI_SIZE) / 138;
/** Back on its feet it is flat for a moment and finds its balance, for so long; then it walks back this much faster than it walks otherwise. */
export const LANDED_MS = 260;
const FLAT = { ms: 180, most: 0.12 } as const;
const HURRIES = 1.3;
/** One that comes down keeps as far as this from one of the four, and from another helper: tiles. */
const CLEAR_OF = { four: 0.8, helper: 0.4 } as const;

/** A walk that begins at a time. `fades`: it comes out of the door at its beginning, or is gone through one at its end. `pace`: how many times as fast as otherwise. */
type Walk = { readonly way: Way; readonly from: number; readonly fades?: 'in' | 'out'; readonly pace?: number };
/** It was let go: how it falls to a point of the floor, from when and until when, how aslant it hung, which way it looked and since when it was held. */
type Drop = { readonly fall: Fall; readonly to: Point; readonly from: number; readonly lands: number; readonly turn: number; readonly facing: Facing; readonly held: number };
export type Mini = {
  readonly key: string;
  readonly vendor: Vendor;
  /** Which of the helpers at work it stands for, where the room was told of them one by one, and what that one is to do, where that was said. */
  readonly id: string | null;
  readonly does: string | null;
  /** Which of the looks it has. */
  readonly look: string;
  /** The way to its place, and the place. */
  readonly comes: Walk | null;
  readonly at: Point;
  readonly since: number;
  /** Its work is done: since when, where it stood then, and the way out. */
  readonly done: { readonly at: Point; readonly since: number; readonly goes: Walk } | null;
  /** In the person's hand: since when, and which way it looks there. `ends`: its work is done, and it leaves once it is put down. */
  readonly hand: { readonly since: number; readonly facing: Facing; readonly ends: boolean } | null;
  readonly drop: Drop | null;
};
/** They stand around where each of the four was `at`. */
export type Minis = Pick<Crowd, 'room' | 'at'> & { readonly all: readonly Mini[] };

/** What the room has to say of the four: where each works, and how many it has sent. */
export type Crowd = {
  readonly room: RoomTemplate;
  readonly at: Readonly<Record<Vendor, Point>>;
  readonly counts: Readonly<Record<Vendor, number>>;
  /** The helpers one by one, who came first first, as far as they are told of. */
  readonly crew?: Readonly<Partial<Record<Vendor, readonly CrewMember[]>>>;
  readonly looks: readonly string[];
  /** Nothing is to move that need not. */
  readonly calm: boolean;
};

const lengthOf = (way: Way): number => way.reduce((sum, [x, y], i) => (i === 0 ? 0 : sum + Math.abs(x - way[i - 1]![0]) + Math.abs(y - way[i - 1]![1])), 0);
/** When a walk is over. */
const overAt = ({ way, from, pace = 1 }: Walk): number => from + (lengthOf(way) / (MINI_SPEED * pace)) * 1000;

type Place = { readonly at: Point; readonly facing: Facing; /** How far it has come: tiles. */ readonly gone: number };
/** Where a walk has taken one at a moment. */
function along({ way, from, pace = 1 }: Walk, now: number): Place {
  const gone = Math.max(0, ((now - from) / 1000) * MINI_SPEED * pace);
  let left = gone;
  let facing: Facing = 'y+';
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1]!, way[i]!];
    const long = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
    facing = toward(a, b);
    if (left <= long) return { at: [a[0] + ((b[0] - a[0]) * left) / long, a[1] + ((b[1] - a[1]) * left) / long], facing, gone };
    left -= long;
  }
  return { at: way.at(-1)!, facing, gone: lengthOf(way) };
}

/** Where one is at a moment, on its way or at its place. Before it has come in it is at the door; coming down, where it will stand. */
const standsAt = (mini: Mini, now: number): Point => (mini.comes !== null && now < overAt(mini.comes) ? along(mini.comes, now).at : mini.at);

/** The look that fewest of those there have, the first in the list of these after the one given last. */
function lookFor(looks: readonly string[], there: readonly Mini[], last: string | undefined): string {
  const begins = last === undefined ? 0 : looks.indexOf(last) + 1;
  const turned = looks.map((_, i) => looks[(begins + i) % looks.length]!);
  const have = (look: string): number => there.filter((mini) => mini.look === look).length;
  return turned.reduce((a, b) => (have(b) < have(a) ? b : a));
}

/** Whether it waits behind the door for its turn to come in. */
const waitsAt = ({ comes }: Mini, now: number): boolean => comes !== null && comes.fades === 'in' && now <= comes.from;
/** The moment one that is let go stands on its feet again: until then it cannot set off, nor be proud. */
const standsFrom = ({ drop }: Mini, now: number): number => Math.max(now, drop === null ? -Infinity : drop.lands + LANDED_MS);

/** Those at work whose helper is gone: the ones told of that are no longer among them; and of the rest as many as are too many, first those nobody can tell apart, who came first first. */
function gone(working: readonly Mini[], wanted: number, crew: readonly CrewMember[] | undefined): ReadonlySet<Mini> {
  const over = new Set(crew === undefined ? [] : working.filter(({ id }) => id !== null && !crew.some((one) => one.id === id)));
  const rest = working.filter((mini) => !over.has(mini));
  const [unknown, known] = crew === undefined ? [rest, []] : [rest.filter(({ id }) => id === null), rest.filter(({ id }) => id !== null)];
  return new Set([...over, ...[...unknown, ...known].slice(0, Math.max(0, rest.length - wanted))]);
}

/** Those who go over to the other side of the one they scold when so many `come`: as many as make the two sides alike again, those who came last first. None as long as one side has only one more. */
function goOver(room: RoomTemplate, lead: Point, stays: readonly Mini[], come: number): ReadonlySet<Mini> {
  const [left, right] = [-1, 1].map((side) => stays.filter((mini) => sideOf(room, lead, mini.at) === side));
  const [fewer, more] = left!.length < right!.length ? [left!, right!] : [right!, left!];
  const many = Math.floor((more.length - fewer.length - come) / 2);
  return new Set(many < 1 ? [] : more.filter(({ hand }) => hand === null).slice(-many));
}

/**
 * The minis as they are from `now` on, when the four have so many. Whoever stays keeps its place for as long as the one it
 * scolds keeps its own, and goes after it otherwise; only when others have left and one side has become empty beside the
 * other some go over to that one. `last` null, or of another room: whoever is there is at its place.
 */
export function minisFrom(last: Minis | null, crowd: Crowd, now: number): Minis {
  const { room, at, counts, crew = {}, looks, calm } = crowd;
  const before = last?.room === room ? last : null;
  const wanted = (vendor: Vendor): number => (looks.length === 0 ? 0 : Math.min(MINIS_SHOWN, Math.max(0, Math.floor(counts[vendor]))));
  const kept = before === null ? [] : before.all.filter((mini) => mini.done === null || now < overAt(mini.done.goes));
  const all: Mini[] = [];
  /** When the last one that is on its way in or out set off: nobody walks on another's heels. */
  let door = Math.max(-Infinity, ...kept.flatMap(({ comes, done }) => [comes?.fades === 'in' ? comes.from : -Infinity, done?.goes.from ?? -Infinity]));
  const next = (soonest: number): number => (door = Math.max(soonest, door + APART_MS));

  const crowds = VENDORS.map((vendor) => {
    const its = kept.filter((mini) => mini.vendor === vendor);
    const working = its.filter(({ done, hand }) => done === null && hand?.ends !== true);
    const over = gone(working, wanted(vendor), crew[vendor]);
    const moved = before !== null && Math.hypot(before.at[vendor][0] - at[vendor][0], before.at[vendor][1] - at[vendor][1]) > 0.5;
    const stays = working.filter((mini) => !over.has(mini));
    // Who is sent to another place: all of them after the one they scold, or a few to its other side.
    const sent = moved ? new Set(stays) : over.size === 0 ? new Set<Mini>() : goOver(room, at[vendor], stays, wanted(vendor) - stays.length);
    // Those there is no mini for yet: for one that nobody could tell from the others so far, or for one that comes.
    const others = (crew[vendor] ?? []).filter(({ id }) => !stays.some((mini) => mini.id === id));
    return { vendor, its, working, leaves: working.filter((mini) => over.has(mini)), stays, others, moved, sent };
  });
  // One that is done stands there a while yet: nobody is sent into it.
  const there = crowds.flatMap(({ its, leaves, stays, moved }) => [
    ...its.flatMap(({ done }) => (done !== null && now < done.goes.from ? [done.at] : [])),
    ...(calm ? [] : leaves.flatMap((mini) => (mini.hand === null ? [standsAt(mini, now)] : []))),
    ...(moved ? [] : stays.map((mini) => mini.at)),
  ]);
  const spots = miniSpots(room, crowds.map(({ vendor, stays, sent }) => ({ vendor, at: at[vendor], count: wanted(vendor) - stays.length + sent.size, has: stays.flatMap((mini) => (sent.has(mini) ? [] : [mini.at])) })), there);

  /** Who stands there, or will: whoever walks goes round them. */
  const standing = [...there, ...VENDORS.flatMap((vendor) => (spots[vendor] ?? []).map((spot) => spot.at))];

  for (const { vendor, its, working, leaves, stays, others, moved, sent } of crowds) {
    const told = (mini: Mini): Mini => {
      const is = mini.id === null ? others.shift() : crew[vendor]?.find(({ id }) => id === mini.id);
      return is === undefined ? mini : { ...mini, ...is };
    };
    all.push(...its.filter((mini) => !working.includes(mini)));
    for (const mini of leaves) {
      // Nobody takes it out of the person's hand: it goes once it is put down.
      if (mini.hand !== null) {
        all.push({ ...mini, hand: { ...mini.hand, ends: true } });
        continue;
      }
      if (calm) continue;
      const [stood, since] = [standsAt(mini, now), standsFrom(mini, now)];
      const back = wayIn(room, stood, standing);
      // One who has not come in yet does not come at all.
      if (back === null || waitsAt(mini, now)) continue;
      all.push({ ...mini, done: { at: stood, since, goes: { way: [...back].reverse(), from: next(since + PROUD_MS), fades: 'out' } } });
    }
    const free = [...(spots[vendor] ?? [])];
    for (const [mini, goes] of stays.map((mini) => [told(mini), sent.has(mini)] as const)) {
      const place = goes ? free.shift() : undefined;
      // Without room on the other side there is nothing to go over for.
      const spot = place !== undefined && !moved && sideOf(room, at[vendor], place.at) === sideOf(room, at[vendor], mini.at) ? undefined : place;
      if (spot === undefined || mini.hand !== null) {
        all.push(spot === undefined ? mini : { ...mini, at: spot.at });
        continue;
      }
      // One still behind the door comes in as it would have, to the other place.
      const waits = waitsAt(mini, now);
      const way = calm ? null : waits ? wayIn(room, spot.at, standing) : wayTo(room, standsAt(mini, now), spot.at, standing);
      const from = standsFrom(mini, now);
      all.push({ ...mini, at: spot.at, comes: way === null || way.length < 2 ? null : waits ? { ...mini.comes!, way } : { way, from }, since: from });
    }
    let named = Math.max(-1, ...its.map(({ key }) => Number(key.split(':')[1])));
    let last = working.at(-1)?.look ?? before?.all.at(-1)?.look;
    for (const spot of free) {
      const way = before === null || calm ? null : wayIn(room, spot.at, standing);
      last = lookFor(looks, all, last);
      const { id = null, does = null } = others.shift() ?? {};
      all.push({ key: `${vendor}:${++named}`, vendor, id, does, look: last, at: spot.at, since: now, comes: way === null ? null : { way, from: next(now), fades: 'in' }, done: null, hand: null, drop: null });
    }
  }
  return { room, at, all };
}

/** The one of this name is in the person's hand from `now` on, whatever it was at. One that was leaving leaves once it is put down. */
export function pickedMini(minis: Minis, key: string, facing: Facing, now: number): Minis {
  // Held it shows its face, on the side it looked to.
  const shown = facing === 'x+' || facing === 'y-' ? 'x+' : 'y+';
  return { ...minis, all: minis.all.map((mini) => (mini.key === key ? { ...mini, comes: null, done: null, drop: null, hand: { since: now, facing: shown, ends: mini.done !== null } } : mini)) };
}

/** The point of the floor one is over whose feet are at this point of the picture as it hangs. */
export const underMini = ([x, y]: readonly [number, number]): Point => floorAt(x, y + MINI_DROP);
/** Where it comes down when it is let go there: on the nearest floor where nothing stands, beside whoever is there. `four`: where those are just now. */
export const miniLands = ({ room, all }: Minis, key: string, feet: readonly [number, number], four: readonly Point[], now: number): Point =>
  landingAt(room, underMini(feet), [...four.map((at) => ({ at, apart: CLEAR_OF.four })), ...all.flatMap((mini) => (mini.key === key || mini.hand !== null ? [] : [{ at: mini.done?.at ?? standsAt(mini, now), apart: CLEAR_OF.helper }]))]);

/**
 * The one in the hand is let go with its feet at this point of the picture, hanging so far aslant: it comes down and walks
 * back to its place, faster than it walks otherwise; or, with its work done, is proud there and leaves. Nothing is to move
 * that need not (`calm`): then it is at its place at once.
 */
export function letMiniDown(minis: Minis, key: string, feet: readonly [number, number], turn: number, four: readonly Point[], now: number, calm: boolean): Minis {
  const { room } = minis;
  const others = minis.all.flatMap((mini) => (mini.key === key || mini.hand !== null ? [] : [mini.done?.at ?? mini.at]));
  const all = minis.all.flatMap((mini): Mini[] => {
    const { hand } = mini;
    if (mini.key !== key || hand === null) return [mini];
    if (calm) return hand.ends ? [] : [{ ...mini, hand: null, since: now }];
    const to = miniLands(minis, key, feet, four, now);
    const fall = fallOf(feet, iso(...to));
    const lands = now + fall.ms;
    const down = { ...mini, hand: null, drop: { fall, to, from: now, lands, turn, facing: hand.facing, held: hand.since } };
    const from = lands + LANDED_MS;
    if (hand.ends) {
      const back = wayIn(room, to, others);
      return back === null ? [] : [{ ...down, done: { at: to, since: from, goes: { way: [...back].reverse(), from: from + PROUD_MS, fades: 'out' } } }];
    }
    const way = wayTo(room, to, mini.at, others);
    return [{ ...down, comes: way === null || way.length < 2 ? null : { way, from, pace: HURRIES }, since: from }];
  });
  return { ...minis, all };
}

export type MiniNow = {
  readonly at: Point;
  readonly facing: Facing;
  readonly act: 'walk' | 'scold' | 'proud' | 'held' | 'stand';
  /** Milliseconds into what it does. */
  readonly t: number;
  /** How far its stride has gone on. */
  readonly steps: number;
  /** How much of it is there to be seen: less than 1 only in the door. */
  readonly there: number;
  /** As it comes down: where its feet are on the picture, how far aslant it is, and whether it is still over everything, on its way up. */
  readonly falls?: { readonly feet: readonly [number, number]; readonly turn: number; readonly over: boolean };
  /** How much lower than it is it stands, as part of its height: for a moment after it came down. */
  readonly flat?: number;
};

/** One of them at a moment, `lead` being where the one is that sent it. Null when it is not in the room. `under`: the point of the floor it hangs over, when it is in the person's hand. */
export function miniNow(mini: Mini, lead: Point, now: number, under: Point = mini.at): MiniNow | null {
  if (mini.hand !== null) return { at: under, facing: mini.hand.facing, act: 'held', t: now - mini.hand.since, steps: 0, there: 1 };
  if (mini.drop !== null && now < mini.drop.lands + LANDED_MS) {
    const { fall, to, from, lands, turn, facing, held } = mini.drop;
    if (now < lands) {
      const { spot, part, rises } = fallAt(fall, now - from);
      return { at: to, facing, act: 'held', t: now - held, steps: 0, there: 1, falls: { feet: spot, turn: turn * (1 - part) ** 2, over: rises } };
    }
    const flat = FLAT.most * Math.sin(Math.PI * Math.min(1, (now - lands) / FLAT.ms));
    return { at: to, facing, act: 'stand', t: now - lands, steps: 0, there: 1, flat };
  }
  const walking = (walk: Walk): MiniNow | null => {
    const over = overAt(walk);
    const there = walk.fades === 'in' ? (now - walk.from) / DOOR_MS : walk.fades === 'out' ? (over - now) / DOOR_MS : 1;
    if (now < walk.from || there <= 0) return null;
    const { at, facing, gone } = along(walk, now);
    return { at, facing, act: 'walk', t: now - walk.from, steps: gone * MINI_STEPS, there: Math.min(1, there) };
  };
  if (mini.done !== null) {
    const { at, since, goes } = mini.done;
    // It shows its smile to the viewer.
    if (now < goes.from) return { at, facing: toward(at, lead) === 'x+' || toward(at, lead) === 'x-' ? 'x+' : 'y+', act: 'proud', t: now - since, steps: 0, there: 1 };
    return walking(goes);
  }
  if (mini.comes !== null && now < overAt(mini.comes)) return walking(mini.comes);
  return { at: mini.at, facing: toward(mini.at, lead), act: 'scold', t: now - (mini.comes === null ? mini.since : overAt(mini.comes)), steps: 0, there: 1 };
}

/** Until when what `minisFrom` said still holds: the moment the next one that leaves is gone. Infinity when nobody leaves. */
export const goneAt = ({ all }: Minis): number => Math.min(Infinity, ...all.flatMap(({ done }) => (done === null ? [] : [overAt(done.goes)])));
