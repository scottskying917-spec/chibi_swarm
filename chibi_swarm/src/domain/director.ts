import type { Vendor } from '../contracts/activity.ts';
import type { RoomTemplate } from '../contracts/office-data.ts';
import { atTheirPlaces, showing, type Member } from './cast.ts';
import type { DeskView } from './office.ts';
import type { Doing } from './poses.ts';

/**
 * The step from what the desks show to what the four do: given the members as they are and what each desk shows now,
 * the members as they should be. One with nothing to do sits at rest, and after a while of its own falls asleep; work
 * or a call wakes it. One with a question part-way raises its hand in its seat, and one whose allowance is gone cries
 * there; once the person has seen that, it sleeps at once, where it sits, for as long as nothing else comes. Only one
 * seated at its own place is moved here: anyone else is left as it is. When it has a free time of its own (`leisure.ts`),
 * that says when it dozes off in its seat, and this only shows it.
 */

/** How long each of the four sits with nothing to do before it falls asleep: Gemini first, GPT last. */
export const NAP_AFTER: Readonly<Record<Vendor, number>> = { gemini: 90_000, grok: 120_000, claude: 150_000, gpt: 180_000 };
/** The moment one that has been free since `free` falls asleep in its seat: `Infinity` when it does not. */
export type Naps = (vendor: Vendor, free: number) => number;
const AFTER_A_WHILE: Naps = (vendor, free) => free + NAP_AFTER[vendor];

/** The four as they are, and for each since when it has had nothing to do (null: it has work, or a call). */
export type Directed = { cast: readonly Member[]; freeSince: Readonly<Record<Vendor, number | null>> };

const RESTING: Doing = { is: 'seated', on: 'own', act: null, work: null };
const ASLEEP: Doing = { is: 'seated', on: 'own', act: 'sleep', work: null };
const RAISING: Doing = { is: 'seated', on: 'own', act: 'raise', work: null };
const CRYING: Doing = { is: 'seated', on: 'own', act: 'cry', work: null };

/** The four at their places with nothing to do, free since `now`. */
export function begin(room: RoomTemplate, lead: Vendor, now: number): Directed {
  return { cast: atTheirPlaces(room, lead, now), freeSince: { claude: now, gpt: now, gemini: now, grok: now } };
}

/** Whether it is asleep. */
export const napping = (member: Member): boolean => member.doing.is === 'seated' && member.doing.act === 'sleep';

/** Whether what the desks show moves it: only one seated at its own place. */
const directed = (member: Member): boolean => member.doing.is === 'seated' && member.doing.on === 'own' && member.seat !== null;

/** Whether two who sit do the very same: the same act, and the same work or none. */
function sameDoing(a: Doing, b: Doing): boolean {
  if (a.is !== 'seated' || b.is !== 'seated') return false;
  const [x, y] = [a.work, b.work];
  return a.on === b.on && a.act === b.act && (x === null || y === null ? x === y : x.mood === y.mood && x.settled === y.settled && x.keys === y.keys);
}

/** One of the four given what its desk shows now (none: it is free), and since when it is free after that. */
function directOne(room: RoomTemplate, member: Member, view: DeskView | undefined, was: number | null, now: number, naps: Naps): { member: Member; free: number | null } {
  const mood = view?.mood ?? null;
  const calling = mood === null && (view?.call ?? null) !== null;
  const free = mood === null && !calling ? (was ?? now) : null;
  if (!directed(member)) return { member, free };
  const awake = { ...member, doing: RESTING };
  let next: Member;
  if (mood !== null) next = showing(room, awake, mood, now - view!.moodFor);
  else if (calling) {
    // An allowance gone is cried over and a question part-way asked with a hand up; for something done it goes to the
    // front, and sits until it gets up.
    const doing = view!.allowanceGone ? CRYING : view!.call === 'need' ? RAISING : RESTING;
    // Already sitting so for the call it was seen with before: it goes on so since then.
    next = { ...member, doing, since: was === null && sameDoing(member.doing, doing) ? member.since : now };
  } else if (view?.allowanceGone === true) next = { ...member, doing: ASLEEP, since: free! };
  else {
    const from = naps(member.vendor, free!);
    next = now < from ? { ...awake, since: free! } : { ...member, doing: ASLEEP, since: from };
  }
  return { member: next.since === member.since && sameDoing(next.doing, member.doing) ? member : next, free };
}

/**
 * The four as they should be now, given what each desk shows (a vendor with no view is free). The views must be what
 * the desks show at this very `now` (`officeAt(office, now)`): a mood's beginning is worked back from how long the
 * view says it has been on. Nothing changed is made again: a member that shows what it showed is the same object,
 * and when nothing changes the answer is `before`. `naps` says when one with nothing to do falls asleep.
 */
export function direct(room: RoomTemplate, before: Directed, views: Readonly<Partial<Record<Vendor, DeskView>>>, now: number, naps: Naps = AFTER_A_WHILE): Directed {
  const steps = before.cast.map((member) => directOne(room, member, views[member.vendor], before.freeSince[member.vendor], now, naps));
  const same = steps.every((step, i) => step.member === before.cast[i] && step.free === before.freeSince[step.member.vendor]);
  if (same) return before;
  const freeSince = { ...before.freeSince, ...Object.fromEntries(steps.map((step) => [step.member.vendor, step.free])) };
  return { cast: steps.map((step) => step.member), freeSince };
}

/** The earliest moment one of the four falls asleep by itself, or null when none will until something changes. */
export function nextNap({ cast, freeSince }: Directed, naps: Naps = AFTER_A_WHILE): number | null {
  const times = cast.flatMap((member) => {
    const free = freeSince[member.vendor];
    return free !== null && directed(member) && !napping(member) ? [naps(member.vendor, free)] : [];
  }).filter(Number.isFinite);
  return times.length === 0 ? null : Math.min(...times);
}
