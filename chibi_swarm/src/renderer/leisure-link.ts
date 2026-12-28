import type { Vendor } from '../contracts/activity.ts';
import type { Alone, Together } from '../domain/leisure-things.ts';

/**
 * Between the 「試玩」 panel and the room: the panel asks for something one of the four does in its free time, and the
 * room says whether it does it, or why not. Neither has to know the other: the room says what it can be asked here
 * once it has started.
 */

/** What the panel knows of the room: the letter its pictures begin with (each room has names of its own for things), and why what was asked for last could not be done, null when it was. */
export type LeisureSeen = { readonly room: string; readonly refused: { readonly vendor: Vendor; readonly why: string } | null };
/** Has one of the four do something at once: null when it does, else why not, in words for the person. */
type Does = (vendor: Vendor, thing: Alone | Together) => string | null;

let seen: LeisureSeen | null = null;
let does: Does | null = null;
const watchers = new Set<() => void>();
const tell = (next: LeisureSeen): void => {
  seen = next;
  for (const told of watchers) told();
};
export const leisureLink = {
  /** Null until the room has started. The same object until something of it changes. */
  seen: (): LeisureSeen | null => seen,
  watch(told: () => void): () => void {
    watchers.add(told);
    return () => void watchers.delete(told);
  },
  /** The person asks for it. Before the room has started nothing happens. */
  ask(vendor: Vendor, thing: Alone | Together): void {
    if (seen === null || does === null) return;
    const why = does(vendor, thing);
    tell({ ...seen, refused: why === null ? null : { vendor, why } });
  },
  /** The room says which one it is, and what has one of the four do something in it. */
  room(room: string, by: Does): void {
    does = by;
    if (seen?.room !== room) tell({ room, refused: null });
  },
};
