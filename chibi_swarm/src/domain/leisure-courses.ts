import type { Vendor } from '../contracts/activity.ts';
import { courseOf, TURN_SECONDS, type Leg, type Tile } from './body-course.ts';
import { seatedOn, type Member } from './cast.ts';
import type { Facing } from './figure-view.ts';
import { tileOf } from './floor-path.ts';
import { atFootball, besidePair, openPlace, pairPlace, piecesOf, playSeats, roomyPlace, seatOn, sofaForTwo, standBefore, wayTo, type Ground, type Pair, type Sit } from './leisure-places.ts';
import { LASTS, NATURES, RUNS_AT, spanAt, WAITS_MOST, type Alone, type Chance, type Together } from './leisure-things.ts';
import { CHARACTERS } from './poses.ts';
import { televisionBefore, televisionsIn } from './screens.ts';

/**
 * What one does in its free time as the legs of a course, the whole of it settled as it sets out: the way there, what
 * it does there and for how long. For two together both courses are made at once: each knows when the other will be
 * there, and what each then does when. So nothing has to be decided on the way, and a course that is not broken off
 * always ends as it was made. Ported from the approved sample's `DO`, `play`, `playArcade`, `begin`, `after` and
 * `mediate`.
 */

const seconds = (ms: number): number => ms / 1000;
const act = (pose: string | null, facing: Facing | null, ms: number): Leg => ({ is: 'act', act: pose, facing, seconds: seconds(ms) });
const at = (member: Member): Tile => tileOf(member.x, member.y);
/** The legs that take one from `from` to a tile: none when it is there; null when there is no way. */
function going(ground: Ground, from: Tile, to: Tile): Leg[] | null {
  const path = wayTo(ground, from, to);
  return path === null ? null : path.length === 0 ? [] : [{ is: 'walk', path }];
}
/** Turned to the room, one way or the other: both ways its face is seen. */
const toRoom = (chance: Chance): Facing => (chance('turned') < 0.5 ? 'y+' : 'x+');

/** What each room has in its own way, by the letter its pictures begin with: where one gets a drink, what one drinks from, and what two play: a game that can be played on the sofa too, or the room's own on the seats before the screen, on the bench at the piano, at the football table. `eats`: its arcade is a shelf of snacks. */
type Ways = { readonly drinksAt: readonly string[]; readonly drinks: string; readonly plays: 'anywhere' | 'seats' | 'keys' | 'football'; readonly eats: boolean };
const PLAIN: Ways = { drinksAt: ['counter', 'water'], drinks: 'cup', plays: 'anywhere', eats: false };
const WAYS: Readonly<Record<string, Ways>> = {
  'g:': { ...PLAIN, drinksAt: ['fridge'], drinks: 'can' },
  'r:': { ...PLAIN, plays: 'keys' },
  'd:': { ...PLAIN, plays: 'seats' },
  'j:': { ...PLAIN, drinks: 'tea', plays: 'seats' },
  's:': { ...PLAIN, plays: 'football', eats: true },
};
const waysIn = (art: string): Ways => WAYS[art] ?? PLAIN;

/** What stands in the room for a thing to be done at: any of these kinds will do. A stretch needs nothing. */
export function neededFor(ground: Ground, thing: Alone | Together): readonly string[] {
  switch (thing) {
    case 'cup':
      return waysIn(ground.room.art).drinksAt;
    case 'board':
      return ['board'];
    case 'file':
      return ['bookshelf', 'server', 'cabinet'];
    case 'sofa':
      return ['sofa', 'pouf'];
    case 'doze':
      return ['sofa'];
    case 'arcade':
      return ['arcade'];
    case 'watch':
      // The only seats that are ever turned to it: a sofa has its back to every wall.
      return ['rocker'];
    case 'game': {
      const { plays } = waysIn(ground.room.art);
      return plays === 'football' ? ['foosball'] : plays === 'keys' ? ['bench'] : plays === 'seats' ? ['rocker'] : ['rocker', 'sofa'];
    }
    default:
      return [];
  }
}

/** Whether the television is there to be watched: a room may have something without a screen in its place. */
export const hasTelevision = ({ room }: Pick<Ground, 'room'>): boolean => televisionsIn(room).length > 0;

/** What one reads, and then has understood, or not, or only after a while. */
function reads(vendor: Vendor, facing: Facing, long: readonly [number, number], chance: Chance): Leg[] {
  const reading = act('board', facing, spanAt(long, chance('reads')));
  const [puzzled, gotit] = [act('puzzled', facing, LASTS.puzzled), act('gotit', facing, LASTS.gotit)];
  if (chance('understands') < NATURES[vendor].understands) return [reading, gotit];
  return chance('after all') < 0.4 ? [reading, puzzled, gotit] : [reading, puzzled];
}
/** It sits down on this place. */
const sits = ({ kinds }: Ground, { seat, tile }: Sit): Leg => ({ is: 'sit', on: seatedOn(kinds, seat, tile), own: false });

/**
 * One goes and does `thing` alone, from where `member` is: the legs of it, or null when the room has nothing for it,
 * no place is free, or there is no way. (Dozing here is dozing on the sofa; in its own seat it takes no course.)
 */
export function aloneAt(ground: Ground, member: Member, thing: Alone, chance: Chance): Leg[] | null {
  const from = at(member);
  const { vendor } = member;
  if (thing === 'sofa' || thing === 'doze') {
    const seat = seatOn(ground, from, neededFor(ground, thing), chance);
    const way = seat === null ? null : going(ground, from, seat.tile);
    if (seat === null || way === null) return null;
    return [...way, sits(ground, seat), thing === 'sofa' ? act(null, null, spanAt(LASTS.sits, chance('sits'))) : act('sleep', null, spanAt(LASTS.dozes, chance('dozes')))];
  }
  if (thing === 'watch') {
    const seat = seatOn(ground, from, neededFor(ground, thing), chance, ({ seat: on, tile }) => televisionBefore(ground.room, seatedOn(ground.kinds, on, tile)) !== null);
    const way = seat === null ? null : going(ground, from, seat.tile);
    return seat === null || way === null ? null : [...way, sits(ground, seat), act(null, null, spanAt(LASTS.watches, chance('watches')))];
  }
  if (thing === 'stretch') {
    const place = roomyPlace(ground, from, chance);
    const way = place === null ? null : going(ground, from, place);
    return way && [...way, act('stretch', toRoom(chance), spanAt(LASTS.stretches, chance('stretches')))];
  }
  const stand = standBefore(ground, from, neededFor(ground, thing), chance);
  const way = stand === null ? null : going(ground, from, stand.tile);
  if (stand === null || way === null) return null;
  const { drinks, eats } = waysIn(ground.room.art);
  if (thing === 'cup') {
    const place = openPlace(ground, stand.tile, chance) ?? stand.tile;
    const onward = going(ground, stand.tile, place) ?? [];
    return [...way, act(null, stand.facing, LASTS.pours), ...onward, act(drinks, toRoom(chance), spanAt(LASTS.drinks, chance('drinks')))];
  }
  if (thing === 'arcade') {
    const wins = chance('wins') < NATURES[vendor].wins;
    // What it took off the shelf it eats turned to the room; nothing found, it is still at the shelf.
    if (eats) return [...way, act('arcade', stand.facing, LASTS.chooses), wins ? act('snack', toRoom(chance), LASTS.eats) : act('puzzled', stand.facing, LASTS.result)];
    return [...way, act('arcade', stand.facing, spanAt(LASTS.arcade, chance('plays'))), act(wins ? 'gotit' : 'puzzled', stand.facing, LASTS.result)];
  }
  return [...way, ...reads(vendor, stand.facing, thing === 'board' ? LASTS.reads : LASTS.leafs, chance)];
}

/** What two do together: the legs of each, when both are there and it begins, for a fight also when the smoke is over, and the two tiles they stand on side by side. */
export type Both = { readonly a: readonly Leg[]; readonly b: readonly Leg[]; readonly begins: number; readonly clears: number | null; readonly pair: Pair | null };

/** The ways of two to where each is to be, and the way each faces there (null: as its seat does). */
type Meeting = { readonly a: readonly Leg[]; readonly b: readonly Leg[]; readonly faces: readonly [Facing | null, Facing | null] };

/** What each of two does once both are there. */
type Parts = { readonly a: readonly Leg[]; readonly b: readonly Leg[] };

/** They talk and listen by turns, each as long as it likes to, a sign over the head of the one who talks. */
function chats(a: Vendor, b: Vendor, chance: Chance): Parts {
  const parts: { a: Leg[]; b: Leg[] } = { a: [], b: [] };
  let speaks: 'a' | 'b' = chance('first') < 0.5 ? 'a' : 'b';
  for (let had = 0, turn = 0; had < LASTS.chat; turn++) {
    const who = speaks === 'a' ? a : b;
    const long = NATURES[who].talks * (0.8 + chance(`turn ${turn}`) * 0.4);
    const { glyphs } = CHARACTERS[who];
    const glyph = glyphs[Math.floor(chance(`glyph ${turn}`) * glyphs.length)]!;
    parts[speaks].push({ is: 'act', act: 'talk', facing: null, seconds: seconds(long), shows: { is: 'glyph', glyph } });
    speaks = speaks === 'a' ? 'b' : 'a';
    parts[speaks].push(act('listen', null, long));
    had += long;
  }
  return parts;
}

/** They play, and then one is glad and the other is not. */
function plays(pose: string, atTable: boolean, chance: Chance): Parts {
  const long = spanAt(LASTS.game, chance('plays'));
  const legs = (wins: boolean): Leg[] => [
    { is: 'act', act: pose, facing: null, seconds: seconds(long), atTable },
    { is: 'act', act: wins ? 'yay' : 'oops', facing: null, seconds: seconds(LASTS.result), atTable },
  ];
  const aWins = chance('wins') < 0.5;
  return { a: legs(aWins), b: legs(!aWins) };
}

/** How each is after a fight, in its own way: GPT holds up a hand to make up, Grok begs to be forgiven, Gemini looks for the papers it lost, Claude listens. */
function after(vendor: Vendor, facing: Facing): Leg {
  const [pose, way]: [string, Facing | null] = vendor === 'gpt' ? ['wave', 'y+'] : vendor === 'grok' ? ['hug', null] : vendor === 'gemini' ? ['puzzled', facing === 'x+' ? 'y-' : 'x-'] : ['listen', null];
  return { is: 'act', act: pose, facing: way, seconds: seconds(LASTS.after), shows: { is: 'after', papers: vendor === 'gemini' } };
}
/** `a` is angry, then `b` is too; then there is only smoke; then each is sorry. No word is said. */
function fights(a: Vendor, b: Vendor, faces: readonly [Facing, Facing]): Parts {
  const angry = (ms: number): Leg => ({ is: 'act', act: 'angry', facing: null, seconds: seconds(ms), shows: { is: 'vein' } });
  const smoke: Leg = { is: 'act', act: 'listen', facing: null, seconds: seconds(LASTS.smoke), shows: { is: 'smoke' } };
  return { a: [angry(2 * LASTS.faces), smoke, after(a, faces[0])], b: [act(null, null, LASTS.faces), angry(LASTS.faces), smoke, after(b, faces[1])] };
}

/** Two on seats: the way of each there, and that they sit down. */
function toSeats(ground: Ground, a: Member, b: Member, seats: { readonly a: Sit; readonly b: Sit } | null): Meeting | null {
  if (seats === null) return null;
  const [wayA, wayB] = [going(ground, at(a), seats.a.tile), going(ground, at(b), seats.b.tile)];
  return wayA && wayB && { a: [...wayA, sits(ground, seats.a)], b: [...wayB, sits(ground, seats.b)], faces: [null, null] };
}
/** Two on their feet: the way of each there. */
function toStand(ground: Ground, a: Member, b: Member, [toA, facesA]: readonly [Tile, Facing], [toB, facesB]: readonly [Tile, Facing]): Meeting | null {
  const [wayA, wayB] = [going(ground, at(a), toA), going(ground, at(b), toB)];
  return wayA && wayB && { a: wayA, b: wayB, faces: [facesA, facesB] };
}

/**
 * `a` and `b` do `kind` together from `now` on, `a` having thought of it: what both do, from the way there to the end;
 * null when the room has no place for it, or one of them has no way there. Whoever is there first waits for the other;
 * with too long to wait neither goes.
 */
export function togetherAt(ground: Ground, a: Member, b: Member, kind: Together, now: number, chance: Chance): Both | null {
  let [meeting, parts, pair]: [Meeting | null, Parts | null, Pair | null] = [null, null, null];
  if (kind === 'game') {
    const { plays: way } = waysIn(ground.room.art);
    const [from, to] = [at(a), at(b)];
    if (way === 'football') {
      const table = atFootball(ground, from, to, chance);
      if (table === null) return null;
      const [far, near] = [[table.far.tile, table.far.facing], [table.near.tile, table.near.facing]] as const;
      [meeting, parts] = [toStand(ground, a, b, table.aIsFar ? far : near, table.aIsFar ? near : far), plays('foos', true, chance)];
    } else {
      const own = piecesOf(ground, ['tvset']).length > 0 ? playSeats(ground, from, to, way === 'keys', chance) : null;
      const seats = own ?? (way === 'anywhere' ? sofaForTwo(ground, from, to, chance) : null);
      [meeting, parts] = [toSeats(ground, a, b, seats), plays(way === 'keys' ? 'piano' : 'game', false, chance)];
    }
  } else {
    // After a fight GPT holds its hand out to its right: it stands on that side.
    const right = kind === 'fight' && a.vendor === 'gpt' ? 'a' : kind === 'fight' && b.vendor === 'gpt' ? 'b' : null;
    const place = pairPlace(ground, at(a), at(b), right);
    if (place === null) return null;
    pair = { left: place.left, right: place.right };
    const [left, other] = [[place.left, 'x+'], [place.right, 'y+']] as const;
    const [forA, forB] = place.aIsLeft ? [left, other] : [other, left];
    [meeting, parts] = [toStand(ground, a, b, forA, forB), kind === 'chat' ? chats(a.vendor, b.vendor, chance) : fights(a.vendor, b.vendor, [forA[1], forB[1]])];
  }
  if (meeting === null) return null;
  const { faces } = meeting;
  const there = [courseOf(a, meeting.a, now), courseOf(b, meeting.b, now)].map(({ ends }) => ends.at(-1) ?? now) as [number, number];
  if (Math.abs(there[0] - there[1]) > WAITS_MOST) return null;
  // Both are there, and have turned to each other.
  const begins = Math.max(...there) + TURN_SECONDS * 1000;
  const waits = (i: 0 | 1): Leg[] => [act(null, faces[i], 0), { is: 'wait', seconds: seconds(begins - there[i]) }];
  return {
    a: [...meeting.a, ...waits(0), ...parts.a],
    b: [...meeting.b, ...waits(1), ...parts.b],
    begins,
    clears: kind === 'fight' ? begins + 2 * LASTS.faces + LASTS.smoke : null,
    pair,
  };
}

/**
 * One comes running to two who fight, and listens to them until it is over; and how much longer than until `clears`
 * and `until` they go on for that, in milliseconds: it is the one who stops them. Null when there is no place beside
 * them, or it is too far off.
 */
export function calmsAt(ground: Ground, member: Member, pair: Pair, clears: number, until: number, now: number): { readonly legs: Leg[]; readonly longer: number } | null {
  const place = besidePair(ground, at(member), pair);
  if (place === null) return null;
  const way: Leg[] = place.path.length === 0 ? [] : [{ is: 'walk', path: place.path, pace: RUNS_AT }];
  const there = courseOf(member, way, now).ends.at(-1) ?? now;
  const longer = Math.max(0, Math.ceil(there + LASTS.stops - clears));
  return longer > LASTS.goesOn ? null : { legs: [...way, act('listen', place.facing, until + longer - there)], longer };
}
