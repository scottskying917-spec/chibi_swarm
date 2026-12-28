import { VENDORS, type Vendor } from '../contracts/activity.ts';
import type { Look, LookSlot } from '../contracts/looks.ts';
import type { Piece, RoomTemplate } from '../contracts/office-data.ts';
import { seatedOn, type Member } from './cast.ts';
import type { Facing } from './figure-view.ts';
import { measureOf } from './head-size.ts';
import { POSE_NAMES } from './pose-names.ts';
import { feetGo, isHand, isSitting, LEVELS, setOf, viewOf, walksTo } from './pose-words.ts';
import { VIEW_FACING, type Doing, type View } from './poses.ts';
import { facingOf, kindsIn, onFloor, ROOMS, SEAT, type OnFloor } from './room.ts';
import { deskBefore, iso } from './room-view.ts';

/**
 * A look seen before it is taken as it is: all it does, one after the other, in a corner of the person's own room, on
 * the seats and at the desk it does it at there, with itself standing beside it. What the drawing of a pose has got
 * wrong is seen there, and not in the picture by itself: a head that is another size, a stride that slides, hands
 * beside the keys. Nothing here draws.
 */

/** One thing to look at: a picture by itself, or a set, which is drawn as one and so is right or wrong as one. */
export type Take = readonly LookSlot[];
/** All there is to look at of a look, one after the other as they stand on the page; not the picture the others are measured by, which stands beside them all. */
export function takesOf(look: Look): readonly Take[] {
  const by = measureOf(look);
  const takes = new Map<string, Take>();
  for (const slot of LEVELS.at(-1)!.slots) {
    const set = setOf(slot);
    const way = walksTo(slot);
    // Of a set with a part missing nothing is seen in the room either.
    if (slot === by || (set === null ? look.pictures[slot] === undefined : way !== null ? !feetGo(look, way) : !set.every((one) => look.pictures[one] !== undefined))) continue;
    takes.set((set ?? [slot]).join(), set?.filter((one) => look.pictures[one] !== undefined) ?? [slot]);
  }
  return kindsOf([...takes.values()]).flatMap((kind) => kind.takes);
}
/** So they stand on the page: those of one kind together, by the name of what it is, and first of all itself standing. */
export function kindsOf(takes: readonly Take[]): readonly { readonly name: string; readonly takes: readonly Take[] }[] {
  return (Object.keys(POSE_NAMES) as (keyof typeof POSE_NAMES)[]).map((pose) => ({ name: POSE_NAMES[pose], takes: takes.filter((take) => kindOf(take[0]!) === pose) })).filter((kind) => kind.takes.length > 0);
}
/** Whichever way it goes, and whatever part of it: the hands are of the typing. */
const kindOf = (slot: LookSlot): string => (isHand(slot) ? 'type0' : slot.replace(/@.*$/, '').replace(/^walk\d$/, 'walk'));
/** What is seen of a take, one after the other: the hands type to the left, and then to the right. */
export const seenOf = (take: Take): readonly LookSlot[] => (isHand(take[0]!) ? ['type0@dl', 'type0@dr'] : [take[0]!]);
/** So long each of these is seen before the next, in seconds. */
export const SEEN_FOR = 3.2;

const FACES = Object.fromEntries(Object.entries(VIEW_FACING).map(([facing, view]) => [view, facing])) as Readonly<Record<View, Facing>>;
/** The tile it all happens on, near the corner of the room, so that something of the walls is seen. */
const HERE = 3;
/** The one that stands beside it is so many tiles away along both walls: at the same height on the picture. */
const BESIDE = 1.9;
/** So many tiles a second goes one that walks: slower than in the room, for its feet are to be looked at. */
const PACE = 1.2;
/** And so many in all, once in the time it is seen for: when that begins again, it has just gone. */
const WALKS = PACE * SEEN_FOR;
/** At each end it comes and goes within so many seconds: it does not jump back. */
const FADES = 0.22;
/** How much of the room is seen, in points of the room. */
export const WINDOW = { w: 440, h: 480 } as const;
/** Where the corner of the window is: the one that does it is always at the left, and the one beside it at the right. */
export function windowAt(): readonly [number, number] {
  const [x, y] = iso(HERE + 0.5, HERE + 0.5);
  return [x + 62 - WINDOW.w / 2, y - WINDOW.h + 165];
}
/** Where on the floor a sign is, for the one that does it and for the one beside it: below what it sits on. */
export function signsAt(): readonly [readonly [number, number], readonly [number, number]] {
  const [[x, y], [otherX, otherY]] = [iso(HERE + 0.5, HERE + 0.5), iso(HERE + 0.5 + BESIDE, HERE + 0.5 - BESIDE)];
  return [[x, y + 74], [otherX, otherY + 74]];
}

/** A desk with a keyboard and a seat before it, as there is one in the rooms the app came with. */
function atDesk(room: RoomTemplate, facing: 'x' | 'y'): { readonly pieces: Piece[]; readonly seat: OnFloor } | null {
  const kinds = kindsIn(room);
  for (const from of Object.values(ROOMS)) {
    const theirs = kindsIn(from);
    for (const chair of from.pieces.filter(onFloor)) {
      if (chair.kind !== SEAT || facingOf(theirs[chair.kind]!, chair.turned) !== facing) continue;
      const before = deskBefore(theirs, from.pieces, chair);
      if (before?.ok !== true) continue;
      const pieces = from.pieces
        .filter((piece) => kinds[piece.kind] !== undefined && (piece === chair || piece.id === before.desk.id || ('on' in piece && piece.on === before.desk.id)))
        .map((piece) => (onFloor(piece) ? { ...piece, x: piece.x - chair.x + HERE, y: piece.y - chair.y + HERE } : piece));
      const seat = pieces.filter(onFloor).find(({ id }) => id === chair.id);
      if (seat !== undefined && deskBefore(kinds, pieces, seat)?.ok === true) return { pieces, seat };
    }
  }
  return null;
}
const ON_SOFA = /^(sofa|sleep|game)@/;
/** The corner of the room with what this pose is done at, and the seat of it. */
export function stageFor(room: RoomTemplate, slot: LookSlot): { readonly room: RoomTemplate; readonly seat: OnFloor | null } {
  const bare = { ...room, pieces: [] };
  if (!isSitting(slot)) return { room: bare, seat: null };
  const facing = viewOf(slot).endsWith('l') ? 'y' : 'x';
  if (!ON_SOFA.test(slot)) {
    const desk = atDesk(room, facing);
    if (desk !== null) return { room: { ...bare, pieces: desk.pieces }, seat: desk.seat };
  }
  const seat: OnFloor = { id: 1, kind: 'sofa', turned: facingOf(kindsIn(room)['sofa']!, false) !== facing, x: HERE, y: HERE };
  return { room: { ...bare, pieces: [seat] }, seat };
}

/** What its body does there. At its own place it does it with nothing to work at, but for the typing. */
function doingOf(slot: LookSlot, onSofa: boolean): Doing {
  const pose = slot.slice(0, slot.indexOf('@'));
  if (pose === 'stand') return { is: 'standing', posed: false };
  if (walksTo(slot) !== null) return { is: 'walking' };
  if (pose === 'held') return { is: 'held', dizzy: false };
  if (pose === 'dizzy') return { is: 'dizzy', on: null };
  if (pose === 'wavepose') return { is: 'acting', act: 'wave', frame: 0 };
  if (!isSitting(slot)) return { is: 'acting', act: pose, frame: 0 };
  if (pose === 'type0') return { is: 'seated', on: 'own', act: null, work: { mood: 'type', settled: true, keys: !onSofa } };
  return { is: 'seated', on: onSofa ? 'other' : 'own', act: pose === 'sofa' ? null : pose, work: null };
}

const STILL = { turning: null, swing: 0, landing: false, atTable: false, since: 0 } as const;
/** The two on it so many seconds in: the one that does it, moving as `who` does, and beside it, by another one's name, itself standing. `shows`: how much of the first is to be seen, 1 being all. */
export function castFor(look: Look, { room, seat }: ReturnType<typeof stageFor>, who: Vendor, slot: LookSlot, seconds: number): { readonly cast: readonly [Member, Member]; readonly shows: number } {
  const facing = FACES[viewOf(slot)];
  const doing = doingOf(slot, seat?.kind === 'sofa');
  const middle = HERE + 0.5;
  let one: Member = { vendor: who, x: middle, y: middle, z: 0, seat: null, facing, doing, ...STILL };
  let shows = 1;
  if (seat !== null) one = { ...one, ...seatedOn(kindsIn(room), seat) };
  else if (doing.is === 'walking') {
    const goes = (seconds * PACE) % WALKS;
    // One that goes to the right begins at the edge of the window, and is gone before it is where the other stands.
    const [way, on] = [facing[1] === '+' ? 1 : -1, goes - WALKS / 2 + (viewOf(slot).endsWith('r') ? 0.2 : 0)];
    one = { ...one, pace: PACE, [facing[0]!]: middle + way * on };
    shows = Math.min(1, goes / PACE / FADES, (WALKS - goes) / PACE / FADES);
  } else if (doing.is === 'held') one = { ...one, z: 44, swing: Math.sin(seconds * 2.6) * 0.12 };
  // One that stands is held against the picture all are measured by; any other against itself standing the same way.
  const beside = slot.startsWith('stand') ? viewOf(measureOf(look)) : viewOf(slot);
  return { cast: [one, { vendor: VENDORS.find((vendor) => vendor !== who)!, x: middle + BESIDE, y: middle - BESIDE, z: 0, seat: null, facing: FACES[beside], doing: { is: 'standing', posed: false }, ...STILL }], shows };
}
