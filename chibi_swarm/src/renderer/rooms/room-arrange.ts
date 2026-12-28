import type { Piece, RoomTemplate } from '../../contracts/office-data.ts';
import type { Point } from '../../domain/room-edit.ts';

/**
 * Arranging the room by hand, between the stage and the page around it. The stage knows where on the screen each piece
 * is and follows the hand; the page has the arrangement, its steps back and forth, and everything there is to press.
 * What the hand did is told to the page, which gives the stage the room as it is then.
 */
export type ArrangeTold = {
  /** The person pressed on this piece, or (null) on nothing. */
  picked(id: number | null): void;
  /** A piece of the room on show, of this style, was let go where it can be: that is where it is now. */
  put(piece: Piece, style: string): void;
  /** The same of a new one, that came out of the list. */
  brought(piece: Piece, style: string): void;
};
/** Where the piece that is picked is on the stage, in window points from the stage's corner: its middle, top and bottom. `held`: it is in the hand. */
export type ArrangeSeen = { readonly at: { readonly x: number; readonly top: number; readonly bottom: number } | null; readonly held: boolean };

/** What the stage does for it, once it has started. */
export type Arranger = {
  begin(told: ArrangeTold): void;
  end(): void;
  pick(id: number | null): void;
  cancel(): boolean;
  carry(kind: string, at: Point): boolean;
  letGo(drops: boolean): void;
  middle(): Point;
  photo(room: RoomTemplate): Promise<string | null>;
  card(room: RoomTemplate, kind: string): Promise<string | null>;
};

const NOTHING: ArrangeSeen = { at: null, held: false };
let seen = NOTHING;
let stage: Arranger | null = null;
const watchers = new Set<() => void>();

/** For the stage alone. */
export const arrangeStage = {
  is: (arranger: Arranger): void => void (stage = arranger),
  saw(next: ArrangeSeen): void {
    if (next.held === seen.held && next.at?.x === seen.at?.x && next.at?.top === seen.at?.top && next.at?.bottom === seen.at?.bottom) return;
    seen = next;
    for (const told of watchers) told();
  },
};

/** For the page. Before the stage has started nothing happens. */
export const roomArrange = {
  /** From now on a press in the room takes hold of its pieces, and not of the four, who stay at their places. */
  begin: (told: ArrangeTold): void => stage?.begin(told),
  end(): void {
    stage?.end();
    arrangeStage.saw(NOTHING);
  },
  pick: (id: number | null): void => stage?.pick(id),
  /** A piece in the hand goes back to where it was. False when there is none. */
  cancel: (): boolean => stage?.cancel() ?? false,
  /** A piece of this kind comes out of the list, with the pointer at this point of the window: over the room it is seen where it would be. Whether it is over the room. */
  carry: (kind: string, at: Point): boolean => stage?.carry(kind, at) ?? false,
  /** It is let go of: over the room, where it can be, it stays (`drops`); else nothing came of it. */
  letGo: (drops: boolean): void => stage?.letGo(drops),
  /** The middle of what is seen of the room, in points of the room. */
  middle: (): Point => stage?.middle() ?? [0, 0],
  /** A small picture of a room; null when one of its pictures cannot be read. */
  photo: (room: RoomTemplate): Promise<string | null> => stage?.photo(room) ?? Promise.resolve(null),
  /** The same of one piece of this kind, as it is in this room. */
  card: (room: RoomTemplate, kind: string): Promise<string | null> => stage?.card(room, kind) ?? Promise.resolve(null),
  seen: (): ArrangeSeen => seen,
  watch(told: () => void): () => void {
    watchers.add(told);
    return () => void watchers.delete(told);
  },
};
