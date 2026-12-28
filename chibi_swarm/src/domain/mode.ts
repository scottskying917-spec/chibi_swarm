import type { Vendor } from '../contracts/activity.ts';
import type { Mode } from '../contracts/chat.ts';

/** How much is left to the models in a conversation (`MODES`), and what the app answers for the person by it. */

/** `plan` leaves the least to them, `auto` the most. */
const LEFT: Readonly<Record<Mode, number>> = { plan: 0, ask: 1, edits: 2, auto: 3 };
/** Whether this leaves more to the models than that. */
export const isMore = (mode: Mode, than: Mode): boolean => LEFT[mode] > LEFT[than];
/** Of two, the one that leaves less to them. */
export const lessOf = (one: Mode, other: Mode): Mode => (isMore(one, other) ? other : one);

/** The vendors whose own safety check looks at each step in `auto`. Of the others the app allows everything then: nothing else stands between them and the computer. */
export const HAS_CHECK: ReadonlySet<Vendor> = new Set<Vendor>(['claude', 'gpt']);

/** Whether what `auto` meant with the one who led is more with the one who leads next: no check of its own looks there, and the person has not chosen that for it. */
export const losesCheck = (from: Vendor, to: Vendor): boolean => HAS_CHECK.has(from) && !HAS_CHECK.has(to);

/** What the app allows by itself of what this vendor's program asks: all of it, changes of the project's files, or nothing. */
export type Leave = 'all' | 'edits' | null;
export function leaveOf(mode: Mode, vendor: Vendor): Leave {
  if (mode === 'edits') return 'edits';
  if (mode !== 'auto') return null;
  if (!HAS_CHECK.has(vendor)) return 'all';
  // What Claude still asks, its own check would not let pass: that is the person's. GPT asks in `auto` only in a turn that was begun before it, where nothing looks yet.
  return vendor === 'gpt' ? 'edits' : null;
}
/** By what the app allows something by itself: what the person left to the models, or that the person handed that file over to be read. */
export type Grant = Exclude<Leave, null> | 'handed';
/** Whether what was allowed by that leave still is by this one. */
export const stillLeft = (now: Leave, then: Leave): boolean => now === 'all' || (now !== null && now === then);

/** The mode after the vendor's own program changed it: it agreed to end the planning (`planned`) into the way it was before, as far as it says so itself. */
export const modeAfter = (said: Mode, why: 'refused' | 'planned' | 'planning' | 'new-lead' | 'moved', before: Mode): Mode => (why === 'planned' && said === 'ask' && before === 'edits' ? 'edits' : said);
