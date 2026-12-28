import type { FurnitureKind, RoomTemplate } from '../contracts/office-data.ts';
import type { Member } from './cast.ts';
import type { Facing } from './figure-view.ts';
import { tileOf } from './floor-path.ts';
import { facingOf, kindsIn, onFloor, ROOMS, type Kinds, type OnFloor } from './room.ts';
import type { Light } from './room-lights.ts';
import { iso, rectOf } from './room-view.ts';

/**
 * What is on the screens of a room at a moment: the television, the arcade, the sonar, and the two that always show the
 * same, a clock and a scroll. It goes by who is at them. Nobody there: a picture that stands nearly still, so that
 * nothing moves for no one. How each looks is drawn in `screen-games.ts`.
 */
export type Show =
  /** The television with nobody before it, one who watches, and two who play. */
  | 'menu'
  | 'films'
  | 'race'
  /** The arcade with nobody at it, and with one who plays. */
  | 'attract'
  | 'shoot'
  /** The sonar with nobody before it, and with somebody. */
  | 'deep'
  | 'sonar'
  | 'clock'
  | 'scroll';
/** `ended`: the game is over, won or lost, and since when, by the room's clock. */

export type Showing = { readonly show: Show; readonly ended: { readonly won: boolean; readonly since: number } | null };

/** How far from a television one may sit and still be before it, in tiles, and how far beside it. */
const SEES = 5;
const BESIDE = 1;

const FRONT: Readonly<Record<'x' | 'y', Facing>> = { x: 'x-', y: 'y-' };
/** Whether somebody at this point who faces that way has this piece before them, and it its front to them. */
export function isBeforeIt(kinds: Kinds, piece: OnFloor, { x, y, facing }: Pick<Member, 'x' | 'y' | 'facing'>, far: number, beside: number): boolean {
  const front = facingOf(kinds[piece.kind]!, piece.turned);
  if (front === null || facing !== FRONT[front]) return false;
  const r = rectOf(kinds, piece);
  const [away, along, from, to] = front === 'x' ? [x - r.x1, y, r.y0, r.y1] : [y - r.y1, x, r.x0, r.x1];
  return away > 0 && away < far && along > from - beside && along < to + beside;
}

const isTelevision = (room: RoomTemplate, kind: string): boolean => ['race', 'sonar'].includes(kindsIn(room)[kind]?.screen ?? '');
/** The televisions of a room, or what it has in their place, where that has a screen. */
export const televisionsIn = (room: RoomTemplate): OnFloor[] => room.pieces.filter(onFloor).filter(({ kind }) => isTelevision(room, kind));
/** Whether a room whose pictures begin with this letter can have one at all: in some, something else stands in its place. */
export const mayHaveTelevision = (art: string): boolean => Object.values(ROOMS).some((room) => room.art === art && !room.without.includes('tvset') && isTelevision(room, 'tvset'));
/** The one that is before somebody who sits like this; null: none is. */
export const televisionBefore = (room: RoomTemplate, sitter: Pick<Member, 'x' | 'y' | 'facing'>): OnFloor | null => televisionsIn(room).find((piece) => isBeforeIt(kindsIn(room), piece, sitter, SEES, BESIDE)) ?? null;

const actOf = ({ doing }: Member): string | null => (doing.is === 'acting' || doing.is === 'seated' ? doing.act : null);
/** Those in their free time on a seat before this one: at work, or carried about, nobody looks at a television. */
const before = (kinds: Kinds, piece: OnFloor, cast: readonly Member[]): Member[] => cast.filter((one) => one.doing.is === 'seated' && one.doing.on === 'other' && one.life?.there === true && isBeforeIt(kinds, piece, one, SEES, BESIDE));

function onTelevision(kinds: Kinds, piece: OnFloor, cast: readonly Member[], shows: { readonly alone: Show; readonly watched: Show; readonly played: Show }): Showing {
  const there = before(kinds, piece, cast);
  const over = there.filter((one) => ['yay', 'oops'].includes(actOf(one) ?? ''));
  if (over.length > 0) return { show: shows.played, ended: { won: true, since: Math.min(...over.map(({ since }) => since)) } };
  if (there.some((one) => actOf(one) === 'game')) return { show: shows.played, ended: null };
  // One who has nodded off before it sees nothing of it, but it is still on.
  return { show: there.length > 0 ? shows.watched : shows.alone, ended: null };
}

function onArcade(kinds: Kinds, piece: OnFloor, cast: readonly Member[]): Showing {
  const at = cast.find((one) => {
    if (one.life?.thing !== 'arcade' || !one.life.there || one.doing.is === 'walking') return false;
    // It stands on the tile right before the machine.
    const [x, y] = tileOf(one.x, one.y);
    return isBeforeIt(kinds, piece, { x: x + 0.5, y: y + 0.5, facing: one.facing }, 1, 0);
  });
  const act = at === undefined ? null : actOf(at);
  if (at !== undefined && act === 'arcade') return { show: 'shoot', ended: null };
  if (at !== undefined && (act === 'gotit' || act === 'puzzled')) return { show: 'shoot', ended: { won: act === 'gotit', since: at.since } };
  return { show: 'attract', ended: null };
}

/** What the screens of this room show, by the number of the piece each is on. */
export function screensAt(room: RoomTemplate, cast: readonly Member[]): Map<number, Showing> {
  const kinds = kindsIn(room);
  const all = new Map<number, Showing>();
  for (const piece of room.pieces) {
    const screen = kinds[piece.kind]!.screen;
    if (screen === 'clock' || screen === 'scroll') all.set(piece.id, { show: screen, ended: null });
    if (!onFloor(piece)) continue;
    if (screen === 'race') all.set(piece.id, onTelevision(kinds, piece, cast, { alone: 'menu', watched: 'films', played: 'race' }));
    else if (screen === 'sonar') all.set(piece.id, onTelevision(kinds, piece, cast, { alone: 'deep', watched: 'sonar', played: 'sonar' }));
    else if (screen === 'shoot') all.set(piece.id, onArcade(kinds, piece, cast));
  }
  return all;
}

/** What the screen of a kind shows with nobody there. */
export const ALONE: Readonly<Record<NonNullable<FurnitureKind['screen']>, Show>> = { race: 'menu', shoot: 'attract', sonar: 'deep', clock: 'clock', scroll: 'scroll' };

/** The colour a screen throws on the floor before it while somebody is at it; null: it is too dim, or hangs on the wall. */
export const THROWS: Readonly<Record<Show, string | null>> = { menu: null, films: '#ffe3a8', race: '#3cf2ff', attract: null, shoot: '#ff6ce8', deep: null, sonar: '#66f0b0', clock: null, scroll: null };

/** How long the light of a screen takes to come and to go, in milliseconds. */
const COMES = 500;
/** How much light the screens throw at a moment, from 0 to 1, by the numbers of their pieces. One that goes out is still there while its light goes. */
export type Thrown = ReadonlyMap<number, { readonly colour: string; readonly much: number }>;
/** The same `ms` later, with these screens showing this. */
export function thrownAfter(before: Thrown, showing: ReadonlyMap<number, Showing>, ms: number): Thrown {
  const next = new Map<number, { colour: string; much: number }>();
  for (const id of new Set([...before.keys(), ...showing.keys()])) {
    const show = showing.get(id)?.show;
    const now = show === undefined ? null : THROWS[show];
    const was = before.get(id);
    const much = Math.max(0, Math.min(1, (was?.much ?? 0) + (now === null ? -ms : ms) / COMES));
    if (much > 0) next.set(id, { colour: now ?? was!.colour, much });
  }
  return next;
}
/** That light as it lies on the floor right before the screens: it lives a little, as the pictures change, and never jumps. */
export function screenLights(room: RoomTemplate, thrown: Thrown, seconds: number): Light[] {
  const kinds = kindsIn(room);
  return room.pieces.flatMap((piece): Light[] => {
    const its = thrown.get(piece.id);
    if (its === undefined || !onFloor(piece)) return [];
    const r = rectOf(kinds, piece);
    const [x, y] = facingOf(kinds[piece.kind]!, piece.turned) === 'y' ? iso((r.x0 + r.x1) / 2, r.y1 + 0.7) : iso(r.x1 + 0.7, (r.y0 + r.y1) / 2);
    const alpha = its.much * (0.13 + 0.015 * Math.sin(seconds * 4.1 + piece.id) + 0.01 * Math.sin(seconds * 6.7 + piece.id * 2));
    return [{ key: `screen:${piece.id}`, is: 'glow', floor: true, x, y, rx: 120, ry: 60, colour: its.colour, alpha }];
  });
}
