import { type ActivityEvent, VENDORS, type Vendor } from '../contracts/activity.ts';
import { eventOf, type Step } from './tryout.ts';

/**
 * Playing the try-out's scripts by a clock that is passed in. Each vendor has at most one play at a time; the panel
 * starts, pauses, goes on and steps on, and the loop carries the whole try-out to the moment it is now, which gives
 * the events that came due. Nothing here reads a clock or keeps anything outside the value it is given.
 */

/**
 * One play of a script: its steps, its number (`run` of its events), the place of the last step done (-1 before the
 * first), when its next step is due, and the moment it was paused at, or null while it plays. While paused, what is
 * left of the wait is `due - pausedAt`.
 */
export type Play = { readonly steps: readonly Step[]; readonly run: number; readonly done: number; readonly due: number; readonly pausedAt: number | null };

/** The whole try-out: each vendor's play, how many plays were ever started, and how many events were ever made. */
export type Tryout = { readonly plays: Readonly<Partial<Record<Vendor, Play>>>; readonly started: number; readonly made: number };

/** What came of a move: the events made, in the order they happen, and the try-out as it is after them. */
export type Carried = { readonly tryout: Tryout; readonly events: readonly ActivityEvent[] };

/** Where a play is, for the panel to light up its step: the place of the last step done (-1 before the first). */
export type PlayPlace = { readonly done: number; readonly over: boolean; readonly paused: boolean };

/** A try-out with nothing played yet. */
export const emptyTryout = (): Tryout => ({ plays: {}, started: 0, made: 0 });

const isOver = (play: Play): boolean => play.done >= play.steps.length - 1;

const withPlay = (tryout: Tryout, vendor: Vendor, play: Play): Tryout => ({ ...tryout, plays: { ...tryout.plays, [vendor]: play } });

/**
 * A new play of `steps` for `vendor`, begun at `at`: its first step is due its own wait after that. It takes the place
 * of the vendor's play before it, whose steps not yet done are never done.
 */
export function startPlay(tryout: Tryout, vendor: Vendor, steps: readonly Step[], at: number): Tryout {
  const run = tryout.started + 1;
  return withPlay({ ...tryout, started: run }, vendor, { steps, run, done: -1, due: at + (steps[0]?.afterMs ?? 0), pausedAt: null });
}

/**
 * The next step of `vendor`'s play happens at `at`: its event, if it makes one, and the play after it, whose next step
 * is due its own wait after `at`. A paused play stays paused, with that whole wait left; one that this step ends
 * is paused no longer: nothing of it is left to stand still, and what its last step set off (a walk to the front) goes on.
 */
function take(tryout: Tryout, vendor: Vendor, at: number): Carried {
  const play = tryout.plays[vendor]!;
  const index = play.done + 1;
  const event = eventOf(play.steps[index]!, { vendor, at, run: play.run, index, seq: tryout.made + 1 });
  const made = event === null ? tryout.made : tryout.made + 1;
  const due = at + (play.steps[index + 1]?.afterMs ?? 0);
  const next: Play = { ...play, done: index, due, pausedAt: play.pausedAt === null || index >= play.steps.length - 1 ? null : at };
  return { tryout: withPlay({ ...tryout, made }, vendor, next), events: event === null ? [] : [event] };
}

/**
 * `steps` all happen at `at` for `vendor`, apart from its play, which goes on as it was: they count as a play of their
 * own, done as soon as begun. So a helper can come or go while a script plays. No steps change nothing.
 */
export function happen(tryout: Tryout, vendor: Vendor, steps: readonly Step[], at: number): Carried {
  if (steps.length === 0) return { tryout, events: [] };
  const run = tryout.started + 1;
  const events: ActivityEvent[] = [];
  steps.forEach((step, index) => {
    const event = eventOf(step, { vendor, at, run, index, seq: tryout.made + events.length + 1 });
    if (event !== null) events.push(event);
  });
  return { tryout: { ...tryout, started: run, made: tryout.made + events.length }, events };
}

/** The vendor whose play has the earliest step due, the first listed of those due at one instant; null when none is. */
function firstDue(tryout: Tryout): Vendor | null {
  let first: Vendor | null = null;
  for (const vendor of VENDORS) {
    const play = tryout.plays[vendor];
    if (play === undefined || isOver(play) || play.pausedAt !== null) continue;
    if (first === null || play.due < tryout.plays[first]!.due) first = vendor;
  }
  return first;
}

/** The earliest moment a step of any play is due; null when every play is over or paused. */
export function nextDue(tryout: Tryout): number | null {
  const vendor = firstDue(tryout);
  return vendor === null ? null : tryout.plays[vendor]!.due;
}

/**
 * Every step of every play that has come due by `at`, each happening at its own moment however late it is looked at.
 * Before anything is due, the try-out is given back as it is.
 */
export function carryTo(tryout: Tryout, at: number): Carried {
  let now = tryout;
  const events: ActivityEvent[] = [];
  for (let vendor = firstDue(now); vendor !== null && now.plays[vendor]!.due <= at; vendor = firstDue(now)) {
    const taken = take(now, vendor, now.plays[vendor]!.due);
    now = taken.tryout;
    events.push(...taken.events);
  }
  return { tryout: now, events };
}

/**
 * `vendor`'s play paused at `at`: nothing of it comes due until it goes on. Carry to `at` first, so that a step already
 * due happens before the pause and not after it.
 */
export function pausePlay(tryout: Tryout, vendor: Vendor, at: number): Tryout {
  const play = tryout.plays[vendor];
  if (play === undefined || play.pausedAt !== null) return tryout;
  return withPlay(tryout, vendor, { ...play, pausedAt: at });
}

/** `vendor`'s paused play goes on at `at`, with as much of the wait left as when it was paused. */
export function goOn(tryout: Tryout, vendor: Vendor, at: number): Tryout {
  const play = tryout.plays[vendor];
  if (play === undefined || play.pausedAt === null) return tryout;
  return withPlay(tryout, vendor, { ...play, due: play.due + (at - play.pausedAt), pausedAt: null });
}

/** The next step of `vendor`'s play happens at `at`, whatever its wait, also while paused. A play that is over stays as it is. */
export function stepOn(tryout: Tryout, vendor: Vendor, at: number): Carried {
  const play = tryout.plays[vendor];
  if (play === undefined || isOver(play)) return { tryout, events: [] };
  return take(tryout, vendor, at);
}

/** Where `vendor`'s play is; null when the vendor has none. */
export function whereIs(tryout: Tryout, vendor: Vendor): PlayPlace | null {
  const play = tryout.plays[vendor];
  return play === undefined ? null : { done: play.done, over: isOver(play), paused: play.pausedAt !== null };
}
