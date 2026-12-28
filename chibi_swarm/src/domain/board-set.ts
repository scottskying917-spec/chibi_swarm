import { BOARDS_MOST, BoardSet, DEFAULT_BOARD, type Board, type NamedBoard, type Purpose, type Seat } from '../contracts/board.ts';
import { plainLine } from '../contracts/plain-text.ts';
import type { VendorState } from '../contracts/vendor-state.ts';
import { FIRST_BOARD } from './board.ts';
import { connectedOf, fitted, madeOf } from './fit-board.ts';
import { withEase } from './board-ease.ts';
import { cutTo, freeAmong, NAME_MOST, talkAdded } from './board-edit.ts';
import { tr } from '../words/tr.ts';

/**
 * The person's boards (「範本」): the one that is always there, and the copies they made of it. One of them is in use:
 * it is the board the work goes by. Each change gives a new set, or the very same one where it would leave no proper
 * set: what comes out of here can always be saved.
 */

export const DEFAULT_NAME = tr`預設分工`;

const settled = (before: BoardSet, change: Partial<BoardSet>): BoardSet => {
  const after = BoardSet.safeParse({ ...before, ...change });
  return after.success ? after.data : before;
};

const withTalk = (board: NamedBoard): NamedBoard => ({ ...board, seats: talkAdded({ v: 1, seats: board.seats, confirmed: false }).seats });
/** Has every board that is from before there were discussions given its block for them, once: a set that is marked comes back as it is. */
export const withTalks = (set: BoardSet): BoardSet => (set.talks === true ? set : settled(set, { talks: true, boards: set.boards.map(withTalk) }));

/** Has every board that is from before small work was thought over less hard brought to that where the app itself had set it, once: whoever sets it back to hard keeps it so. Where that changes something, the person is to be told. */
function withEases(set: BoardSet): BoardSet {
  if (set.eased === true) return set;
  const boards = set.boards.map(withEase);
  const isOther = set.confirmed && JSON.stringify(boards) !== JSON.stringify(set.boards);
  return settled(set, { eased: true, boards, ...(isOther && { untold: true }) });
}
/** The person knows what was changed on their boards by itself. */
export function toldIn(set: BoardSet): BoardSet {
  const { untold, ...rest } = set;
  return untold === undefined ? set : rest;
}
/** A set as it was kept, brought to what this app knows. */
export const upToDate = (set: BoardSet): BoardSet => withEases(withTalks(set));

/** The one board that was kept before there were several: it is the one that is always there. */
export const setOf = (board: Board): BoardSet => upToDate({ v: 1, used: DEFAULT_BOARD, confirmed: board.confirmed, boards: [{ id: DEFAULT_BOARD, name: DEFAULT_NAME, seats: board.seats }] });
export const FIRST_SET: BoardSet = setOf(FIRST_BOARD);

/**
 * The one that is always there, made out for those who are connected, as long as the person has not said otherwise about
 * who does what on it; the very same set where nothing of that changes. Where a seat stands, and what they call it, is
 * theirs and stays.
 */
export function refitted(set: BoardSet, vendors: readonly VendorState[]): BoardSet {
  const [own, ...others] = set.boards as [NamedBoard, ...NamedBoard[]];
  const now = madeOf(own.seats);
  if (connectedOf(vendors) === null || now !== (set.made ?? madeOf(FIRST_BOARD.seats))) return set;
  const fits = new Map(fitted(FIRST_BOARD.seats, vendors).map((seat) => [seat.id, seat]));
  const seats = own.seats.map((seat) => ({ ...seat, ...(fits.has(seat.id) && { picks: fits.get(seat.id)!.picks, on: fits.get(seat.id)!.on }) }));
  const made = madeOf(seats);
  if (made === now) return set;
  return settled(set, { made, boards: [{ ...own, seats }, ...others] });
}

/** Whether the one that is always there is just as the app made it out for those who are connected, where that is another way than for all four. */
export const isMadeOut = ({ made }: BoardSet, seats: readonly Seat[]): boolean => made !== undefined && made !== madeOf(FIRST_BOARD.seats) && made === madeOf(seats);

export const usedIn = (set: BoardSet): NamedBoard => set.boards.find((board) => board.id === set.used)!;
/** The board the work goes by. */
export const boardIn = (set: BoardSet): Board => ({ v: 1, seats: usedIn(set).seats, confirmed: set.confirmed });
/** Whether the one in use is the one that is always there: it is not written over without asking. */
export const onDefault = (set: BoardSet): boolean => set.used === DEFAULT_BOARD;

/** The one in use has these seats from now on. */
export const keptIn = (set: BoardSet, { seats }: Pick<Board, 'seats'>): BoardSet => settled(set, { boards: set.boards.map((board) => (board.id === set.used ? { ...board, seats } : board)) });
export const confirmedSet = (set: BoardSet): BoardSet => (set.confirmed ? set : { ...set, confirmed: true });
export const using = (set: BoardSet, id: string): BoardSet => (id === set.used ? set : settled(set, { used: id }));

/** The name as it can be had: one plain line, not too long, and with a number behind it where another board has it already. Null: nothing to be seen is left of it. */
export function freeName(set: BoardSet, wanted: string, own: string | null = null): string | null {
  const name = cutTo(plainLine(wanted).trim(), NAME_MOST);
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name)) return null;
  return freeAmong(name, new Set(set.boards.filter((board) => board.id !== own).map((board) => board.name)));
}
export const isFull = (set: BoardSet): boolean => set.boards.length >= BOARDS_MOST;

/**
 * One more board with these seats, which is in use from now on. `of`: what it was made for, where that is one of the
 * purposes with a ready board. Its id is one no board ever had: a card in a conversation can still name one that was taken away.
 */
export function addedTo(set: BoardSet, wanted: string, { seats, of }: Pick<Board, 'seats'> & { readonly of?: Purpose | null | undefined }): BoardSet {
  const name = freeName(set, wanted);
  if (name === null || isFull(set)) return set;
  const id = `own-${crypto.randomUUID().slice(0, 13)}`;
  return settled(set, { used: id, boards: [...set.boards, { id, name, seats, ...(of != null && { of }) }] });
}

export function renamedIn(set: BoardSet, id: string, wanted: string): BoardSet {
  const name = freeName(set, wanted, id);
  if (id === DEFAULT_BOARD || name === null || !set.boards.some((board) => board.id === id && board.name !== name)) return set;
  return settled(set, { boards: set.boards.map((board) => (board.id === id ? { ...board, name } : board)) });
}

/** Without that one. Was it in use, the one that is always there is from now on. */
export const removedFrom = (set: BoardSet, id: string): BoardSet =>
  id === DEFAULT_BOARD ? set : settled(set, { used: set.used === id ? DEFAULT_BOARD : set.used, boards: set.boards.filter((board) => board.id !== id) });
