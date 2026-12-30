import type { Vendor } from '../../contracts/activity.ts';
import type { Hand } from '../../contracts/drawing.ts';

/**
 * How long each of them took the last time, by what was asked of them: measured here, on this computer, with the person's
 * own accounts. Before the first time nothing is known, and the page says what is usual.
 */

/** A character put together or a room arranged out of what the app has; a picture drawn, one that was changed, one drawing of poses, and a piece of furniture. */
export type Task = 'look' | 'room' | 'picture' | 'change' | 'poses' | 'piece';
export type Took = {
  /** In milliseconds; null: they have not done it here yet. */
  last(task: Task, vendor: Vendor): number | null;
  /** They are done with it, and something came of it. */
  tell(task: Task, vendor: Vendor, ms: number): void;
};
/** The same by who draws. Of Gemini's page on the web nothing is known: there it is the person who presses, and takes the time they like. */
export const lastBy = (task: Task, hand: Hand | null): number | null => (hand === null || hand === 'gemini-web' ? null : took.last(task, hand));
/** Longer than anything is waited for: the computer was asleep meanwhile. */
const TOO_LONG = 60 * 60_000;
const isLength = (ms: unknown): ms is number => typeof ms === 'number' && ms > 0 && ms <= TOO_LONG;

export function createTook(kept: { read(): string | null; write(text: string): void }): Took {
  let all: Record<string, unknown> = {};
  try {
    const read: unknown = JSON.parse(kept.read() ?? '{}');
    if (typeof read === 'object' && read !== null) all = { ...read };
  } catch {
    // Not to be read: it is measured anew.
  }
  return {
    last(task, vendor) {
      const ms = all[`${task} ${vendor}`];
      return isLength(ms) ? ms : null;
    },
    tell(task, vendor, ms) {
      if (!isLength(ms)) return;
      all = { ...all, [`${task} ${vendor}`]: Math.round(ms) };
      kept.write(JSON.stringify(all));
    },
  };
}

const KEY = 'chibi.took';
export const took = createTook({
  read() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  write(text) {
    try {
      localStorage.setItem(KEY, text);
    } catch {
      // Not kept: it is measured again the next time.
    }
  },
});
