import type { RoomTemplate } from '../contracts/office-data.ts';
import { membersOver, type Course, type Tile } from './body-course.ts';
import type { Member } from './cast.ts';
import type { Facing } from './figure-view.ts';
import { tileOf } from './floor-path.ts';
import { groundOf, piecesOf, tilesUnder } from './leisure-places.ts';
import { LASTS } from './leisure-things.ts';
import { VIEW_FACING } from './poses.ts';
import { onFloor } from './room.ts';
import { iso, rectOf, type Box } from './room-view.ts';

/**
 * The small drawings that belong to what the four do in their free time, as numbers for a moment: the sign over the
 * head of one who talks, the vein of one who is angry, the cloud two who fight are in and what flies out of it, the
 * papers one of them lost, and the fridge that stands open. Everything is worked out from how long it has lasted, so
 * that any moment can be drawn by itself. Ported from the approved sample's `sign3`, `vein`, `cloud`, `papers` and
 * `openBox`. Lengths are in points of the room, times in seconds.
 */

/** Always the same share from 0 up to 1 for the same number: the sample's own. */
const share = (n: number): number => {
  const x = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Where the sign of one who talks to another is, from the top of its head: beside it, on the other's side. */
export const signAt = (toRight: boolean, seconds: number): { readonly x: number; readonly y: number } => ({ x: toRight ? 44 : -44, y: 8 + Math.sin(seconds * 3) * 2 });
/** Where the vein of one who is angry is, from the top of its head: behind it. It throbs. */
export const veinAt = (facing: Facing, seconds: number): { readonly x: number; readonly y: number; readonly size: number } => ({ x: VIEW_FACING[facing].endsWith('r') ? -40 : 40, y: 26, size: 1.25 + Math.max(0, Math.sin(seconds * 9)) * 0.2 });

/** How far over the floor the middle of the cloud is. */
export const CLOUD_HIGH = 58;
/** How long the cloud takes to go once the fight is over. */
const CLOUD_GOES = 0.35;
/** The cloud `seconds` into the fight, or, `over`, after it: how large it is and how far it is shaken aside; null once it is gone. */
export function cloudAt(seconds: number, over: boolean): { readonly size: number; readonly alpha: number; readonly x: number; readonly y: number } | null {
  const left = 1 - seconds / CLOUD_GOES;
  if (over && left <= 0) return null;
  const size = over ? left : seconds < 0.14 ? (seconds / 0.14) * 1.18 : seconds < 0.26 ? 1.18 - ((seconds - 0.14) / 0.12) * 0.18 : 1;
  return { size, alpha: over ? left : 1, x: Math.sin(seconds * 31) * 3, y: Math.cos(seconds * 27) * 2 };
}
/** The round puffs the cloud is made of, from its middle: they swell and shrink. */
export function puffsAt(seconds: number): { readonly x: number; readonly y: number; readonly r: number }[] {
  const rim = Array.from({ length: 11 }, (_, i) => {
    const turn = (i / 11) * 2 * Math.PI + 0.3;
    return { x: Math.cos(turn) * 76, y: Math.sin(turn) * 44, r: 30 + share(i) * 10 + Math.sin(seconds * 13 + i * 1.7) * 4 };
  });
  return [...rim, { x: -26, y: -6, r: 40 }, { x: 24, y: 4, r: 40 }, { x: 0, y: -18, r: 36 }];
}

const FLIES = ['paper', 'star', 'pencil', 'paper', 'hand', 'star', 'pencil', 'paper'] as const;
/** What flies out of the cloud: what it is, where from the cloud's middle, how far it has turned, how much of it still shows, and for an open hand whose of the two it is. */
export type Flying = { readonly what: (typeof FLIES)[number]; readonly x: number; readonly y: number; readonly turn: number; readonly alpha: number; readonly whose: 0 | 1 };
/** One thing about every so long, each for so long. */
const FLIES_EVERY = 0.12;
const FLIES_FOR = 0.8;
/** Everything in the air `seconds` into the fight. */
export function flyingAt(seconds: number): Flying[] {
  return Array.from({ length: Math.ceil((LASTS.smoke + LASTS.goesOn) / 1000 / FLIES_EVERY) }, (_, i) => i).flatMap((i): Flying[] => {
    const u = seconds - i * FLIES_EVERY - share(i + 50) * 0.05;
    if (u < 0 || u > FLIES_FOR) return [];
    const way = share(i + 9) * 2 * Math.PI;
    const what = FLIES[i % FLIES.length]!;
    return [{ what, x: Math.cos(way) * (78 + u * 150), y: Math.sin(way) * (40 + u * 60) - u * 120 + u * u * 220, turn: what === 'hand' ? way : (share(i + 3) - 0.5) * 9 * u, alpha: Math.min(1, (FLIES_FOR - u) * 6), whose: i % 16 < 8 ? 0 : 1 }];
  });
}
/** The marks that stand for what is said in there, those that show at this moment. */
export const cursesAt = (seconds: number): { readonly mark: string; readonly x: number; readonly y: number }[] =>
  ['#', '!', '@', '#'].flatMap((mark, i) => (Math.sin(seconds * 9 + i * 2) > 0.2 ? [{ mark, x: Math.cos(i * 1.9) * 36, y: Math.sin(i * 2.3) * 18 - 4 }] : []));

/** Where the sheets one lost in the fight lie, from the point of the floor it stands on, and how far each is turned. */
const SHEETS: readonly (readonly [number, number, number])[] = [[-0.2, 0.35, 0.4], [0.45, -0.3, -0.7], [-0.55, -0.15, 1.2], [-0.2, -0.1, 2]];
/** The sheets on the floor `seconds` after the fight, each as the four corners of it in the room, and how much of them shows. */
export function papersAt(x: number, y: number, seconds: number): { readonly alpha: number; readonly sheets: number[][] } {
  const corner = (cx: number, cy: number, turn: number, u: number, v: number): [number, number] => iso(cx + u * Math.cos(turn) - v * Math.sin(turn), cy + u * Math.sin(turn) + v * Math.cos(turn));
  const sheets = SHEETS.map(([dx, dy, turn]) => ([[-0.16, -0.12], [0.16, -0.12], [0.16, 0.12], [-0.16, 0.12]] as const).flatMap(([u, v]) => corner(x + dx, y + dy, turn, u, v)));
  return { alpha: Math.max(0, Math.min(1, seconds * 4, (LASTS.after / 1000 - seconds) * 2)), sheets };
}

/** How long the fridge stands open from when one stands before it: it is still open as that one leaves with what it took. */
const STANDS_OPEN = 2200;
/** The picture of the open fridge of a room, by the letter the room's pictures begin with. Only some rooms have one. */
export const openFridgeIn = (art: string): string => `${art}fridgeopen`;
/** The piece that stands open at `now` because of one on this course that gets itself a drink; null when none does. */
export function openedBy(room: RoomTemplate, course: Course, now: number): number | null {
  if (course.life?.thing !== 'cup') return null;
  const stands = membersOver(course).find(({ life, doing }) => life?.there === true && doing.is === 'standing');
  if (stands === undefined || now < stands.since || now >= stands.since + STANDS_OPEN) return null;
  const [x, y] = tileOf(stands.x, stands.y);
  const before: Tile = [x + (stands.facing === 'x+' ? 1 : stands.facing === 'x-' ? -1 : 0), y + (stands.facing === 'y+' ? 1 : stands.facing === 'y-' ? -1 : 0)];
  const ground = groundOf(room, []);
  const fridge = piecesOf(ground, ['fridge']).filter(onFloor).find((piece) => tilesUnder(rectOf(ground.kinds, piece)).some((tile) => tile[0] === before[0] && tile[1] === before[1]));
  return fridge?.id ?? null;
}
/** Where the picture of the open fridge goes, for the box of the closed one: its body lies over the closed one's, and the door reaches out beside it. */
export function openBox({ x, y, w, h }: Box, flipped: boolean): Box {
  const [left, wide] = [x + w * 0.0033, w * 1.5789];
  return { x: flipped ? 2 * x + w - left - wide : left, y: y + h * 0.0024, w: wide, h: h * 0.9954 };
}

/** Whether this one is not to be seen just now: it is in the cloud. */
export const inCloud = ({ life }: Member): boolean => life?.shows?.is === 'smoke';
/** The two of whom one is `member`, in a fight or right after it, itself first; null when it is in none. Asked of the one of them that comes first, so that each cloud is there once. */
export function fightOf(member: Member, cast: readonly Member[]): readonly [Member, Member] | null {
  const { shows, with: other } = member.life ?? { shows: null, with: null };
  if (other === null || (shows?.is !== 'smoke' && shows?.is !== 'after')) return null;
  const [mine, its] = [cast.indexOf(member), cast.findIndex(({ vendor }) => vendor === other)];
  return its > mine ? [member, cast[its]!] : null;
}
