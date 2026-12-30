import { useSyncExternalStore } from 'react';
import * as z from 'zod';
import { VENDORS, type Vendor } from '../../contracts/activity.ts';
import { DRESS_WISH_MOST } from '../../contracts/dressing.ts';
import { ROOM_PIECES_MOST, TemplateName, type Arrangement } from '../../contracts/rooms.ts';
import { saidLine, SAYS_MOST, missingLines } from '../../domain/model-answer.ts';
import { drawableIn, type Drawable } from '../../domain/room-wish.ts';
import { soundIn } from '../../domain/sound-room.ts';

/**
 * The rooms the person's own have arranged for them (「AI 幫我排」), as they are looked at before one is used: the last
 * few, kept on this computer's page. One that was used or saved is a room or a template of the person's, and is no
 * part of this any more.
 */
export type AskedRoom = {
  readonly id: string;
  readonly vendor: Vendor;
  readonly name: string;
  /** What the person wrote; empty: a picture alone. */
  readonly wish: string;
  readonly says: string;
  /** What was wished for and there is not. */
  readonly missing: readonly string[];
  /** Which of that can be drawn for the person, and how large it would be. */
  readonly drawable: readonly Drawable[];
  /** The kinds of what found no place, one for each. */
  readonly left: readonly string[];
  readonly style: string;
  readonly own: Arrangement;
};
export type AskedRooms = {
  /** The newest first. The same list for as long as nothing of it changes. */
  all(): readonly AskedRoom[];
  watch(told: () => void): () => void;
  /** Takes one more in, for which the oldest goes where there are as many as are kept. */
  add(room: Omit<AskedRoom, 'id'>): AskedRoom;
  drop(id: string): void;
  /** Some furniture is there no longer: it is out of all of them. */
  again(): void;
};

const ASKED = 'chibi.room.asked';
export const ASKED_MOST = 3;

const any = z.unknown().optional();
const Kept = z.object({
  id: z.string().min(1).max(64),
  vendor: z.enum(VENDORS),
  name: TemplateName,
  wish: any,
  says: any,
  missing: any,
  drawable: any,
  left: z.array(z.string().max(40)).max(400).catch([]),
  style: z.string(),
  own: z.object({ pieces: z.array(z.unknown()).max(2 * ROOM_PIECES_MOST), wall: any, floor: any, size: any }),
});
/** Those that read: one that does not is not there, and is no reason to lose the others. */
function readFrom(text: string | null): readonly AskedRoom[] {
  let kept: unknown;
  try {
    kept = JSON.parse(text ?? '[]');
  } catch {
    return [];
  }
  const read = (Array.isArray(kept) ? kept : []).flatMap((one: unknown): AskedRoom[] => {
    const { success, data } = Kept.safeParse(one);
    const own = success ? soundIn(data.style, data.own) : null;
    return !success || own === null || own.pieces.length === 0 ? [] : [{ ...data, wish: saidLine(data.wish, DRESS_WISH_MOST), says: saidLine(data.says, SAYS_MOST), missing: missingLines(data.missing), drawable: drawableIn(data.drawable), own }];
  });
  return read.filter(({ id }, i) => read.findIndex((one) => one.id === id) === i).slice(0, ASKED_MOST);
}

export function createAskedRooms({ storage, newId }: { storage(): Pick<Storage, 'getItem' | 'setItem'>; newId(): string }): AskedRooms {
  let rooms: readonly AskedRoom[] | null = null;
  const watchers = new Set<() => void>();
  const all = (): readonly AskedRoom[] => {
    if (rooms !== null) return rooms;
    try {
      rooms = readFrom(storage().getItem(ASKED));
    } catch {
      rooms = [];
    }
    return rooms;
  };
  const become = (next: readonly AskedRoom[]): void => {
    rooms = next;
    try {
      storage().setItem(ASKED, JSON.stringify(next));
    } catch {
      // No room to keep them: they are there until the page is gone.
    }
    for (const told of watchers) told();
  };
  return {
    all,
    watch(told) {
      watchers.add(told);
      return () => void watchers.delete(told);
    },
    add(room) {
      const one = { ...room, id: newId() };
      become([one, ...all()].slice(0, ASKED_MOST));
      return one;
    },
    drop: (id) => become(all().filter((one) => one.id !== id)),
    again: () => become(readFrom(JSON.stringify(all()))),
  };
}

export const askedRooms = createAskedRooms({ storage: () => localStorage, newId: () => crypto.randomUUID() });
export const useAskedRooms = (): readonly AskedRoom[] => useSyncExternalStore(askedRooms.watch, askedRooms.all);
