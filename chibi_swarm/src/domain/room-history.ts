import type { Arrangement } from '../contracts/rooms.ts';

/** A project's rooms: the style of the one it has now, and its own arrangement of each style it arranged by hand. A style with none is as it came. */
export type OwnRooms = { readonly style: string; readonly kept: Readonly<Record<string, Arrangement>> };

/** What was done to a project's rooms since the person began: how they are now, and the steps back and forth from there, the nearest last. */
export type History = { readonly now: OwnRooms; readonly before: readonly OwnRooms[]; readonly after: readonly OwnRooms[] };
/** As many steps can be taken back. */
export const STEPS_MOST = 60;

export const begunWith = (now: OwnRooms): History => ({ now, before: [], after: [] });
/** One step on from there. What had been taken back is gone. */
export const stepped = ({ now, before }: History, next: OwnRooms): History => ({ now: next, before: [...before, now].slice(-STEPS_MOST), after: [] });
/** One step back, or the same when there is none. */
export function takenBack(history: History): History {
  const last = history.before.at(-1);
  return last === undefined ? history : { now: last, before: history.before.slice(0, -1), after: [...history.after, history.now] };
}
/** The step taken back last, again; or the same when there is none. */
export function doneAgain(history: History): History {
  const next = history.after.at(-1);
  return next === undefined ? history : { now: next, before: [...history.before, history.now], after: history.after.slice(0, -1) };
}

/** The rooms with this arrangement of the style they have now; null: as that style came. */
export function arrangedAs({ style, kept }: OwnRooms, room: Arrangement | null, as: string = style): OwnRooms {
  const { [as]: _, ...others } = kept;
  return { style: as, kept: room === null ? others : { ...others, [as]: room } };
}
/** The step that was just made goes on: it is one step back from there all the same. */
export const amended = ({ before }: History, next: OwnRooms): History => ({ now: next, before, after: [] });
